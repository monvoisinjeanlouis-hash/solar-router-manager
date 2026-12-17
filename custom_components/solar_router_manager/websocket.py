"""Websocket API read by the panel and the card."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import CONF_HOST
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er

from .const import DOMAIN
from .coordinator import SolarRouterConfigEntry, SolarRouterCoordinator


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_routers)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_refresh)


def _entries(hass: HomeAssistant) -> list[SolarRouterConfigEntry]:
    return [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]


def _coordinator(hass: HomeAssistant, entry_id: str | None) -> SolarRouterCoordinator | None:
    entries = _entries(hass)
    for e in entries:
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
    return {
        "entry_id": entry.entry_id,
        "title": entry.title,
        "url": coordinator.client.base_url,
        "available": coordinator.last_update_success and coordinator.online,
        "entities": entities,
        **(coordinator.data or {}),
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
    """The router's snapshot now, then after every poll."""
    coordinator = _coordinator(hass, msg.get("entry_id"))
    if coordinator is None:
        connection.send_error(msg["id"], "not_found", "No solar router configured")
        return

    @callback
    def _push() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], _payload(hass, coordinator)))

    connection.subscriptions[msg["id"]] = coordinator.async_add_listener(_push)
    connection.send_result(msg["id"])
    _push()


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/refresh", vol.Optional("entry_id"): str})
@websocket_api.async_response
async def ws_refresh(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Read the router's configuration again now."""
    coordinator = _coordinator(hass, msg.get("entry_id"))
    if coordinator is None:
        connection.send_error(msg["id"], "not_found", "No solar router configured")
        return
    await coordinator.async_refresh_config()
    connection.send_result(msg["id"])
