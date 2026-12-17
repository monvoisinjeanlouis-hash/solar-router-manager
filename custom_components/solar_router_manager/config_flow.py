"""Config flow: the router's address and where its live data comes from (HTTP or MQTT)."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_SCAN_INTERVAL
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.device_registry import format_mac
from homeassistant.helpers.selector import SelectSelector, SelectSelectorConfig, SelectSelectorMode

from .const import (
    CONF_CREATE_SENSORS,
    CONF_MODE,
    CONF_ROUTER_TYPE,
    CONF_SHOW_PANEL,
    DEFAULT_PORT,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    MIN_SCAN_INTERVAL,
    MODE_HTTP,
    MODE_MQTT,
    MODES,
    ROUTER_F1ATB,
)
from .routers.f1atb import F1atbClient, F1atbError, F1atbUnsupported

MODE_SELECTOR = SelectSelector(
    SelectSelectorConfig(options=MODES, translation_key=CONF_MODE, mode=SelectSelectorMode.LIST)
)


def _clean_host(host: str) -> str:
    host = host.strip().removeprefix("http://").removeprefix("https://")
    return host.split("/", 1)[0]


def _mqtt_error(hass: HomeAssistant, router_mqtt_enabled: bool) -> str | None:
    """Why MQTT mode cannot work, if it cannot."""
    if not hass.config_entries.async_entries("mqtt"):
        return "mqtt_not_configured"
    if not router_mqtt_enabled:
        return "mqtt_disabled"
    return None


class SolarRouterConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add an F1ATB router."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        placeholders: dict[str, str] = {"detail": ""}
        if user_input is not None:
            host = _clean_host(user_input[CONF_HOST])
            port = user_input.get(CONF_PORT, DEFAULT_PORT)
            mode = user_input.get(CONF_MODE, MODE_HTTP)
            client = F1atbClient(async_get_clientsession(self.hass), host, port)
            try:
                info = await client.identify()
            except F1atbUnsupported as err:
                errors["base"] = "unsupported"
                placeholders["detail"] = str(err)
            except F1atbError:
                errors["base"] = "cannot_connect"
            else:
                if mode == MODE_MQTT and (err := _mqtt_error(self.hass, info["mqtt_enabled"])):
                    errors["base"] = err
                else:
                    await self.async_set_unique_id(format_mac(info["mac"]) if info.get("mac") else f"{host}:{port}")
                    self._abort_if_unique_id_configured(updates={CONF_HOST: host, CONF_PORT: port})
                    return self.async_create_entry(
                        title=info["name"],
                        data={CONF_HOST: host, CONF_PORT: port, CONF_ROUTER_TYPE: ROUTER_F1ATB},
                        # Over MQTT the router's own auto-discovery already creates the sensors.
                        options={CONF_MODE: mode, CONF_CREATE_SENSORS: mode == MODE_HTTP},
                    )
        last = user_input or {}
        schema = vol.Schema({
            vol.Required(CONF_HOST, default=last.get(CONF_HOST, "")): str,
            vol.Optional(CONF_PORT, default=last.get(CONF_PORT, DEFAULT_PORT)): vol.All(int, vol.Range(min=1, max=65535)),
            vol.Required(CONF_MODE, default=last.get(CONF_MODE, MODE_HTTP)): MODE_SELECTOR,
        })
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors,
                                    description_placeholders=placeholders)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return SolarRouterOptionsFlow()


class SolarRouterOptionsFlow(OptionsFlow):
    """Data source, polling interval, sensors and sidebar panel."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        opts = {**self.config_entry.options, **(user_input or {})}
        mode = opts.get(CONF_MODE, MODE_HTTP)
        if user_input is not None:
            coordinator = getattr(self.config_entry, "runtime_data", None)
            router_mqtt = bool(coordinator and coordinator.data and coordinator.data["config"]["mqtt"]["enabled"])
            if mode == MODE_MQTT and (err := _mqtt_error(self.hass, router_mqtt)):
                errors["base"] = err
            else:
                return self.async_create_entry(data=user_input)
        return self.async_show_form(step_id="init", errors=errors, data_schema=vol.Schema({
            vol.Required(CONF_MODE, default=mode): MODE_SELECTOR,
            vol.Optional(CONF_SCAN_INTERVAL, default=opts.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)):
                vol.All(int, vol.Range(min=MIN_SCAN_INTERVAL, max=300)),
            vol.Optional(CONF_CREATE_SENSORS, default=opts.get(CONF_CREATE_SENSORS, mode == MODE_HTTP)): bool,
            vol.Optional(CONF_SHOW_PANEL, default=opts.get(CONF_SHOW_PANEL, True)): bool,
        }))
