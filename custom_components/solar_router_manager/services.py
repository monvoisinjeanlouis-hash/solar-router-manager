"""Home Assistant actions (services) to give orders to the router's actions, e.g. from automations."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN
from .coordinator import SolarRouterCoordinator
from .routers.f1atb import RELAY_MODES, TRIAC_MODES, F1atbError
from .routers.f1atb_write import MAX_FORCE_MINUTES, F1atbInvalid

ATTR_ROUTER = "config_entry_id"
ATTR_ACTION = "action"

BASE = {vol.Required(ATTR_ROUTER): cv.string, vol.Required(ATTR_ACTION): cv.string}
FORCE_SCHEMA = vol.Schema({
    **BASE,
    vol.Required("state"): vol.In(["on", "off", "auto"]),
    vol.Optional("duration", default=60): vol.All(vol.Coerce(int), vol.Range(min=1, max=MAX_FORCE_MINUTES)),
})
MODE_SCHEMA = vol.Schema({**BASE, vol.Required("mode"): vol.In(sorted(set(TRIAC_MODES.values()) | set(RELAY_MODES.values())))})
THRESHOLD_SCHEMA = vol.Schema({
    **BASE,
    vol.Required("period"): vol.All(vol.Coerce(int), vol.Range(min=1, max=8)),
    vol.Optional("threshold_w"): vol.Coerce(int),
    vol.Optional("max_opening"): vol.All(vol.Coerce(int), vol.Range(min=0, max=100)),
    vol.Optional("on_below_w"): vol.Coerce(int),
    vol.Optional("off_above_w"): vol.Coerce(int),
})


def _target(hass: HomeAssistant, call: ServiceCall) -> tuple[SolarRouterCoordinator, int]:
    entry = hass.config_entries.async_get_entry(call.data[ATTR_ROUTER])
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="router_unknown")
    coordinator: SolarRouterCoordinator = entry.runtime_data
    wanted = str(call.data[ATTR_ACTION]).strip()
    for a in (coordinator.data.get("config") or {}).get("actions") or []:
        if wanted == str(a["index"]) or wanted.casefold() == a["title"].casefold():
            return coordinator, a["index"]
    raise ServiceValidationError(translation_domain=DOMAIN, translation_key="action_unknown",
                                 translation_placeholders={"action": wanted})


async def _guard(job: Any) -> ServiceResponse:
    try:
        transport = await job
    except F1atbInvalid as err:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="invalid",
                                     translation_placeholders={"code": err.code}) from err
    except F1atbError as err:
        raise HomeAssistantError(translation_domain=DOMAIN, translation_key="router_error",
                                 translation_placeholders={"error": str(err)}) from err
    return {"transport": transport}


@callback
def async_register_services(hass: HomeAssistant) -> None:
    async def force(call: ServiceCall) -> ServiceResponse:
        coordinator, index = _target(hass, call)
        minutes = {"on": 1, "off": -1, "auto": 0}[call.data["state"]] * call.data["duration"]
        return await _guard(coordinator.async_force(index, minutes))

    async def set_mode(call: ServiceCall) -> ServiceResponse:
        coordinator, index = _target(hass, call)
        return await _guard(coordinator.async_set_mode(index, call.data["mode"]))

    async def set_threshold(call: ServiceCall) -> ServiceResponse:
        coordinator, index = _target(hass, call)
        values = {k: call.data[k] for k in ("threshold_w", "max_opening", "on_below_w", "off_above_w") if k in call.data}
        return await _guard(coordinator.async_set_thresholds(index, call.data["period"] - 1, values))

    optional = SupportsResponse.OPTIONAL
    hass.services.async_register(DOMAIN, "force_action", force, FORCE_SCHEMA, supports_response=optional)
    hass.services.async_register(DOMAIN, "set_action_mode", set_mode, MODE_SCHEMA, supports_response=optional)
    hass.services.async_register(DOMAIN, "set_action_threshold", set_threshold, THRESHOLD_SCHEMA,
                                 supports_response=optional)
