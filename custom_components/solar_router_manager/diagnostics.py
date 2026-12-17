"""Diagnostics: the snapshot and the router's parameters, passwords removed."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.const import CONF_HOST
from homeassistant.core import HomeAssistant

from .coordinator import SolarRouterConfigEntry

TO_REDACT = {CONF_HOST, "ssid", "bssid", "mac", "ip", "hostname", "localIP"}


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: SolarRouterConfigEntry) -> dict[str, Any]:
    coordinator = entry.runtime_data
    return {
        "entry": async_redact_data(dict(entry.data), TO_REDACT),
        "options": dict(entry.options),
        "snapshot": async_redact_data(coordinator.data or {}, TO_REDACT),
        # Already stripped of every password and key by routers.f1atb.redact().
        "parametres": async_redact_data(coordinator.raw_config, TO_REDACT),
    }
