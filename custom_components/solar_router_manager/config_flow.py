"""Config flow: the router's address and where its live data comes from (HTTP or MQTT)."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigEntryState,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_SCAN_INTERVAL
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.device_registry import format_mac
from homeassistant.helpers.selector import (
    BooleanSelector,
    ConditionSelector,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
)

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
from .routers.f1atb import RELAY_MODES, TRIAC_MODES, F1atbClient, F1atbError, F1atbUnsupported
from .routers.f1atb_write import F1atbInvalid, change_action
from .rules import (
    CONF_ACTION,
    CONF_ACTION_MODE,
    CONF_CONDITIONS,
    CONF_END_CONDITIONS,
    CONF_NAME,
    CONF_PERIOD,
    CONF_RESTORE,
    SUBENTRY_RULE,
    VALUE_KEYS,
    async_validate_conditions,
    find_action,
    rule_change,
)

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

    @classmethod
    @callback
    def async_get_supported_subentry_types(cls, config_entry: ConfigEntry) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_RULE: RuleSubentryFlow}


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


_ACTION_MODES = sorted(set(TRIAC_MODES.values()) | set(RELAY_MODES.values()))
_WATTS = NumberSelector(NumberSelectorConfig(min=-32000, max=32000, step=1, unit_of_measurement="W",
                                             mode=NumberSelectorMode.BOX))


class RuleSubentryFlow(ConfigSubentryFlow):
    """A rule: while conditions hold, change an action's mode or the thresholds of one of its periods."""

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        return await self._async_form("user", user_input)

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        return await self._async_form("reconfigure", user_input)

    async def _async_form(self, step_id: str, user_input: dict[str, Any] | None) -> SubentryFlowResult:
        entry = self._get_entry()
        if entry.state is not ConfigEntryState.LOADED:
            return self.async_abort(reason="router_not_loaded")
        raw_actions = entry.runtime_data.raw_config.get("Actions") or []
        titles = [str(a.get("Titre") or f"Action {i}") for i, a in enumerate(raw_actions)]
        errors: dict[str, str] = {}
        if user_input is not None:
            data = {k: v for k, v in user_input.items() if v not in (None, "", [])}
            errors = await self._async_validate(data, raw_actions)
            if not errors:
                title = data.pop(CONF_NAME)
                if step_id == "user":
                    return self.async_create_entry(title=title, data=data)
                return self.async_update_and_abort(entry, self._get_reconfigure_subentry(), title=title, data=data)
        elif step_id == "reconfigure":
            sub = self._get_reconfigure_subentry()
            user_input = {CONF_NAME: sub.title, **sub.data}
        schema = vol.Schema({
            vol.Required(CONF_NAME): TextSelector(),
            vol.Required(CONF_ACTION): SelectSelector(SelectSelectorConfig(options=titles,
                                                                           mode=SelectSelectorMode.DROPDOWN)),
            vol.Required(CONF_CONDITIONS): ConditionSelector(),
            vol.Optional(CONF_END_CONDITIONS): ConditionSelector(),
            vol.Optional(CONF_ACTION_MODE): SelectSelector(SelectSelectorConfig(
                options=_ACTION_MODES, translation_key="action_mode", mode=SelectSelectorMode.DROPDOWN)),
            vol.Optional(CONF_PERIOD): NumberSelector(NumberSelectorConfig(min=1, max=8, step=1,
                                                                           mode=NumberSelectorMode.BOX)),
            vol.Optional("threshold_w"): _WATTS,
            vol.Optional("max_opening"): NumberSelector(NumberSelectorConfig(
                min=0, max=100, step=1, unit_of_measurement="%", mode=NumberSelectorMode.SLIDER)),
            vol.Optional("off_above_w"): _WATTS,
            vol.Optional(CONF_RESTORE, default=True): BooleanSelector(),
        })
        return self.async_show_form(step_id=step_id, errors=errors,
                                    data_schema=self.add_suggested_values_to_schema(schema, user_input or {}))

    async def _async_validate(self, data: dict[str, Any], raw_actions: list[dict[str, Any]]) -> dict[str, str]:
        index = find_action(raw_actions, data.get(CONF_ACTION, ""))
        if index is None:
            return {CONF_ACTION: "action_unknown"}
        for key in (CONF_CONDITIONS, CONF_END_CONDITIONS):
            if key in data:
                try:
                    await async_validate_conditions(self.hass, data[key])
                except (HomeAssistantError, vol.Invalid):
                    return {key: "invalid_conditions"}
        change = rule_change(data)
        if not change:
            return {"base": "nothing_to_change"}
        if "period" in change and not change["values"]:
            return {"base": "no_threshold"}
        if "period" not in change and any(k in data for k in VALUE_KEYS):
            return {CONF_PERIOD: "period_missing"}
        try:
            change_action(raw_actions, index, **change)
        except F1atbInvalid as err:
            return {"base": err.code}
        return {}
