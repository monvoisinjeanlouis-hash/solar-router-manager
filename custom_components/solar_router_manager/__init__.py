"""Solar Router Manager: F1ATB solar routers in Home Assistant, with a sidebar panel and a Lovelace card."""

from __future__ import annotations

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_SCAN_INTERVAL, Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_CREATE_SENSORS,
    CONF_MODE,
    CONF_SHOW_PANEL,
    DEFAULT_PORT,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    FRONTEND_DIR,
    FRONTEND_JS,
    FRONTEND_URL,
    MODE_HTTP,
    MODE_MQTT,
    PANEL_ELEMENT,
    PANEL_URL_PATH,
)
from .coordinator import SolarRouterConfigEntry, SolarRouterCoordinator
from .routers.f1atb import F1atbClient
from .rules import RuleManager
from .services import async_register_services
from .websocket import SIGNAL_READY, async_register_websocket

PLATFORMS: list[Platform] = [Platform.SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the frontend (panel + card) and register the websocket API."""
    await hass.http.async_register_static_paths([StaticPathConfig(FRONTEND_URL, str(FRONTEND_DIR), True)])
    # Loaded on every dashboard so the Lovelace card works without adding a resource by hand.
    frontend.add_extra_js_url(hass, FRONTEND_JS)
    async_register_websocket(hass)
    async_register_services(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: SolarRouterConfigEntry) -> bool:
    client = F1atbClient(async_get_clientsession(hass), entry.data[CONF_HOST], entry.data.get(CONF_PORT, DEFAULT_PORT))
    mode = entry.options.get(CONF_MODE, MODE_HTTP)
    coordinator = SolarRouterCoordinator(
        hass, entry, client, mode, entry.options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)
    )
    entry.async_on_unload(coordinator.async_stop_mqtt)
    await coordinator.async_load_backup()
    await coordinator.async_config_entry_first_refresh()
    if mode == MODE_MQTT:
        await coordinator.async_start_mqtt()
    entry.runtime_data = coordinator
    _async_register_device(hass, entry, coordinator)
    coordinator.sensors_loaded = entry.options.get(CONF_CREATE_SENSORS, mode == MODE_HTTP)
    if coordinator.sensors_loaded:
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    # Rules (subentries): a change of rule reloads the entry through the update listener.
    coordinator.rules = RuleManager(hass, coordinator)
    entry.async_on_unload(coordinator.rules.async_stop)
    await coordinator.rules.async_start()
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    await _async_update_panel(hass)
    # An open panel follows the entry across reloads (new rule, actions changed): tell it once the
    # entry is LOADED, since the websocket only looks for loaded entries (it is still being set up here).
    told = False

    @callback
    def _tell_panel() -> None:
        nonlocal told
        if not told and entry.state is ConfigEntryState.LOADED:
            told = True
            async_dispatcher_send(hass, SIGNAL_READY.format(entry.entry_id))

    entry.async_on_unload(entry.async_on_state_change(_tell_panel))
    return True


def _async_register_device(hass: HomeAssistant, entry: SolarRouterConfigEntry, coordinator: SolarRouterCoordinator) -> None:
    """The router as a device, even without sensors of its own (MQTT mode)."""
    router = coordinator.data["config"]["router"]
    dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, entry.unique_id or entry.entry_id)},
        name=router["name"],
        manufacturer="F1ATB",
        model=f"Routeur solaire RMS · {router['board']}",
        sw_version=router["version"],
        configuration_url=coordinator.client.base_url,
    )


async def async_unload_entry(hass: HomeAssistant, entry: SolarRouterConfigEntry) -> bool:
    # The options may have changed since the setup: unload what the setup loaded.
    ok = True
    if entry.runtime_data.sensors_loaded:
        ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    # A reload (new rule, new list of actions, options) keeps the panel: removing it, even for a
    # moment, sends whoever has it open back to their dashboard. It goes when the entry is disabled
    # or removed (async_remove_entry).
    if ok and entry.disabled_by:
        await _async_update_panel(hass, leaving=entry.entry_id)
    return ok


async def async_remove_entry(hass: HomeAssistant, entry: SolarRouterConfigEntry) -> None:
    await _async_update_panel(hass, leaving=entry.entry_id)


async def _async_reload(hass: HomeAssistant, entry: SolarRouterConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def _async_update_panel(hass: HomeAssistant, leaving: str | None = None) -> None:
    """One sidebar panel for every router; shown while at least one entry asks for it."""
    wanted = any(
        e.options.get(CONF_SHOW_PANEL, True)
        for e in hass.config_entries.async_entries(DOMAIN)
        if e.entry_id != leaving and not e.disabled_by
    )
    registered = PANEL_URL_PATH in hass.data.get(frontend.DATA_PANELS, {})
    if wanted and not registered:
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL_URL_PATH,
            webcomponent_name=PANEL_ELEMENT,
            module_url=FRONTEND_JS,
            sidebar_title="Routeur solaire",
            sidebar_icon="mdi:solar-power-variant",
            require_admin=False,
        )
    elif not wanted and registered:
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
