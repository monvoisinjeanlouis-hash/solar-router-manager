"""Websocket API read by the panel and the card; changes and orders for administrators."""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from types import MappingProxyType
from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState, ConfigSubentry
from homeassistant.const import CONF_HOST
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import DOMAIN
from .coordinator import SolarRouterConfigEntry, SolarRouterCoordinator
from .routers.f1atb import F1atbError
from .routers.f1atb_write import F1atbInvalid, gpio_pins
from .rules import CONF_NAME, SUBENTRY_RULE, async_validate_rule, clean_rule

#: Sent once an entry is set up (again): live subscriptions move to the new coordinator.
SIGNAL_READY = f"{DOMAIN}_ready_{{}}"


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    for command in (ws_routers, ws_subscribe, ws_refresh, ws_command, ws_save_actions, ws_undo_actions,
                    ws_save_rule, ws_delete_rule):
        websocket_api.async_register_command(hass, command)


def _entries(hass: HomeAssistant) -> list[SolarRouterConfigEntry]:
    return [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]


def _coordinator(hass: HomeAssistant, entry_id: str | None) -> SolarRouterCoordinator | None:
    for e in _entries(hass):
        if entry_id in (None, "", e.entry_id):
            return e.runtime_data
    return None


def _payload(hass: HomeAssistant, coordinator: SolarRouterCoordinator) -> dict[str, Any]:
    entry = coordinator.config_entry
    registry = er.async_get(hass)
    prefix = f"{entry.unique_id or entry.entry_id}_"
    entities = {
        ent.unique_id.removeprefix(prefix): ent.entity_id
        for ent in er.async_entries_for_config_entry(registry, entry.entry_id)
    }
    data = coordinator.data or {}
    config = data.get("config") or {}
    actions = config.get("actions") or []
    return {
        "entry_id": entry.entry_id,
        "title": entry.title,
        "url": coordinator.client.base_url,
        "available": coordinator.last_update_success and coordinator.online,
        "entities": entities,
        "edit": {
            "gpio_pins": gpio_pins((config.get("router") or {}).get("board_id") or 0),
            "can_undo": bool(coordinator.backup),
            "backup_at": (coordinator.backup or {}).get("saved_at"),
            "order_transport": {a["index"]: coordinator.order_transport(a["index"]) for a in actions},
        },
        "rules": coordinator.rules.summary() if coordinator.rules else [],
        "rules_error": coordinator.rules.last_error if coordinator.rules else None,
        **data,
    }


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/routers"})
@callback
def ws_routers(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The configured routers."""
    connection.send_result(msg["id"], [
        {"entry_id": e.entry_id, "title": e.title, "host": e.data.get(CONF_HOST)} for e in _entries(hass)
    ])


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe", vol.Optional("entry_id"): str})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The router's snapshot now, then after every update (and across reloads of the entry)."""
    coordinator = _coordinator(hass, msg.get("entry_id"))
    if coordinator is None:
        connection.send_error(msg["id"], "not_found", "No solar router configured")
        return
    entry_id = coordinator.config_entry.entry_id
    listener: dict[str, Callable[[], None] | None] = {"unsub": None}

    @callback
    def _push() -> None:
        current = _coordinator(hass, entry_id)
        if current is not None:
            connection.send_message(websocket_api.event_message(msg["id"], _payload(hass, current)))

    @callback
    def _attach() -> None:
        # The coordinator only polls while someone listens: the panel is a listener while it is open.
        if listener["unsub"]:
            listener["unsub"]()
        current = _coordinator(hass, entry_id)
        listener["unsub"] = current.async_add_listener(_push) if current else None
        _push()

    unsub_ready = async_dispatcher_connect(hass, SIGNAL_READY.format(entry_id), _attach)

    @callback
    def _unsubscribe() -> None:
        unsub_ready()
        if listener["unsub"]:
            listener["unsub"]()

    connection.subscriptions[msg["id"]] = _unsubscribe
    connection.send_result(msg["id"])
    _attach()


async def _run(connection: websocket_api.ActiveConnection, msg: dict[str, Any],
               job: Callable[[SolarRouterCoordinator], Awaitable[Any]], hass: HomeAssistant) -> None:
    """Run a change and turn its errors into websocket errors the panel can translate."""
    coordinator = _coordinator(hass, msg.get("entry_id"))
    if coordinator is None:
        connection.send_error(msg["id"], "not_found", "No solar router configured")
        return
    try:
        result = await job(coordinator)
    except F1atbInvalid as err:
        connection.send_error(msg["id"], err.code, json.dumps(err.context))
    except F1atbError as err:
        connection.send_error(msg["id"], "router_error", str(err))
    else:
        connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/refresh", vol.Optional("entry_id"): str})
@websocket_api.async_response
async def ws_refresh(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Read the router's configuration again now."""
    await _run(connection, msg, lambda c: c.async_refresh_config(), hass)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/command",
    vol.Optional("entry_id"): str,
    vol.Required("action"): vol.Coerce(int),
    vol.Exclusive("minutes", "order"): vol.Coerce(int),
    vol.Exclusive("mode", "order"): str,
    vol.Exclusive("period", "order"): vol.Coerce(int),
    vol.Optional("values"): {str: vol.Coerce(int)},
})
@websocket_api.async_response
async def ws_command(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """An order to one action: forcing, mode or the thresholds of a period. Answers the transport used."""
    index = msg["action"]

    async def job(c: SolarRouterCoordinator) -> dict[str, str]:
        if "minutes" in msg:
            transport = await c.async_force(index, msg["minutes"])
        elif "mode" in msg:
            transport = await c.async_set_mode(index, msg["mode"])
        elif "period" in msg:
            transport = await c.async_set_thresholds(index, msg["period"], msg.get("values") or {})
        else:
            raise F1atbInvalid("order_missing", index)
        return {"transport": transport}

    await _run(connection, msg, job, hass)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/save_actions",
    vol.Optional("entry_id"): str,
    vol.Required("actions"): [dict],
})
@websocket_api.async_response
async def ws_save_actions(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Replace the router's actions (validated, written over HTTP, read back)."""
    async def job(c: SolarRouterCoordinator) -> dict[str, str]:
        return {"transport": await c.async_save_actions(msg["actions"])}

    await _run(connection, msg, job, hass)


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/undo_actions", vol.Optional("entry_id"): str})
@websocket_api.async_response
async def ws_undo_actions(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Put back the actions as they were before the last change."""
    await _run(connection, msg, lambda c: c.async_undo(), hass)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/save_rule",
    vol.Optional("entry_id"): str,
    vol.Optional("rule_id"): str,
    vol.Required("rule"): dict,
})
@websocket_api.async_response
async def ws_save_rule(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Create a rule, or change one (``rule_id``): the same subentry as "Add a rule" on the integration's page."""
    async def job(c: SolarRouterCoordinator) -> dict[str, str]:
        entry = c.config_entry
        data = clean_rule(msg["rule"])
        if problem := await async_validate_rule(hass, data, c.raw_config.get("Actions") or []):
            raise F1atbInvalid(problem[1], input=problem[0])
        title = str(data.pop(CONF_NAME)).strip()
        if rule_id := msg.get("rule_id"):
            sub = entry.subentries.get(rule_id)
            if sub is None or sub.subentry_type != SUBENTRY_RULE:
                raise F1atbInvalid("rule_unknown")
            hass.config_entries.async_update_subentry(entry, sub, title=title, data=data)
            return {"rule_id": rule_id}
        sub = ConfigSubentry(data=MappingProxyType(data), subentry_type=SUBENTRY_RULE, title=title, unique_id=None)
        hass.config_entries.async_add_subentry(entry, sub)
        return {"rule_id": sub.subentry_id}

    await _run(connection, msg, job, hass)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/delete_rule",
    vol.Optional("entry_id"): str,
    vol.Required("rule_id"): str,
})
@websocket_api.async_response
async def ws_delete_rule(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Remove a rule; if it was active, the action's own settings are put back."""
    async def job(c: SolarRouterCoordinator) -> None:
        entry = c.config_entry
        sub = entry.subentries.get(msg["rule_id"])
        if sub is None or sub.subentry_type != SUBENTRY_RULE:
            raise F1atbInvalid("rule_unknown")
        hass.config_entries.async_remove_subentry(entry, sub.subentry_id)

    await _run(connection, msg, job, hass)
