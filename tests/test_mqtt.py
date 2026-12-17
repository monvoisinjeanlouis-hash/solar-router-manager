"""MQTT mode: live data from the router's MQTT state, no polling of the ESP32."""

from __future__ import annotations

import pytest
from homeassistant import config_entries
from homeassistant.const import CONF_HOST, CONF_PORT, STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_mqtt_message
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.solar_router_manager.const import DOMAIN

from .payloads import mqtt_state
from .test_init import HOST, mock_router

STATE_TOPIC = "routeur_rms_state"
AVAILABLE_TOPIC = "routeur_rms/Available"


@pytest.fixture
def expected_lingering_timers() -> bool:
    """The mocked MQTT client of Home Assistant leaves its periodic timer behind."""
    return True


def _calls(aioclient_mock: AiohttpClientMocker, path: str) -> int:
    return sum(1 for call in aioclient_mock.mock_calls if str(call[1]).endswith(path))


async def _setup(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, create_sensors: bool) -> MockConfigEntry:
    mock_router(aioclient_mock)
    await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, unique_id="24:6f:28:11:22:33", title="Routeur Maison",
                            data={CONF_HOST: HOST, CONF_PORT: 80, "router_type": "f1atb"},
                            options={"mode": "mqtt", "create_sensors": create_sensors})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_flow_mqtt_needs_the_mqtt_integration(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    mock_router(aioclient_mock)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_HOST: HOST, CONF_PORT: 80, "mode": "mqtt"})
    assert result["errors"] == {"base": "mqtt_not_configured"}


async def test_flow_mqtt(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mqtt_mock) -> None:
    mock_router(aioclient_mock)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_HOST: HOST, CONF_PORT: 80, "mode": "mqtt"})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["options"] == {"mode": "mqtt", "create_sensors": False}


async def test_mqtt_mode_no_polling(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mqtt_mock,
                                    hass_ws_client) -> None:
    entry = await _setup(hass, aioclient_mock, create_sensors=False)
    # Only the configuration was read over HTTP.
    assert _calls(aioclient_mock, "/ParaFixe") == 1
    assert _calls(aioclient_mock, "/ajax_data") == 0
    assert _calls(aioclient_mock, "/ajax_etatActions") == 0
    assert _calls(aioclient_mock, "/ajax_dataESP32") == 0
    # No duplicate of the router's own MQTT auto-discovery sensors, but the device exists.
    assert not hass.states.async_all("sensor")
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    assert [d.name for d in devices] == ["Routeur Maison"]

    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": f"{DOMAIN}/subscribe"})
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    assert first["mode"] == "mqtt" and first["live"]["home"]["power"] is None

    async_fire_mqtt_message(hass, STATE_TOPIC, mqtt_state())
    await hass.async_block_till_done()
    event = (await client.receive_json())["event"]
    assert event["live"]["home"]["power"] == -1450
    assert event["actions"]["actions"]["0"]["opening"] == 63
    assert event["esp32"]["uptime_hours"] == 49.25
    assert _calls(aioclient_mock, "/ajax_data") == 0


async def test_mqtt_mode_with_sensors(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mqtt_mock) -> None:
    await _setup(hass, aioclient_mock, create_sensors=True)
    grid = "sensor.routeur_maison_grid_power"
    assert hass.states.get(grid).state == "unknown"
    assert hass.states.get("sensor.routeur_maison_second_probe_power") is not None  # UxIx2: from the config
    assert hass.states.get("sensor.routeur_maison_wi_fi_signal") is None  # not in the MQTT state

    async_fire_mqtt_message(hass, STATE_TOPIC, mqtt_state())
    await hass.async_block_till_done()
    assert hass.states.get(grid).state == "-1450.0"
    assert hass.states.get("sensor.routeur_maison_chauffe_eau").state == "63"

    async_fire_mqtt_message(hass, AVAILABLE_TOPIC, "offline")
    await hass.async_block_till_done()
    assert hass.states.get(grid).state == STATE_UNAVAILABLE
    async_fire_mqtt_message(hass, AVAILABLE_TOPIC, "online")
    await hass.async_block_till_done()
    assert hass.states.get(grid).state == "-1450.0"


async def test_switch_mode_in_options(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mqtt_mock) -> None:
    entry = await _setup(hass, aioclient_mock, create_sensors=False)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"mode": "http", "scan_interval": 30, "create_sensors": True, "show_panel": True})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.runtime_data.mode == "http"
    assert _calls(aioclient_mock, "/ajax_data") >= 1
    assert hass.states.get("sensor.routeur_maison_grid_power").state == "-1450.0"
