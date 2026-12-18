"""The integration inside Home Assistant: config flow, setup, sensors, websocket, unload."""

from __future__ import annotations

from homeassistant import config_entries
from homeassistant.config_entries import ConfigEntryDisabler
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.solar_router_manager.const import DOMAIN, PANEL_URL_PATH

from .payloads import ajax_data, esp32, etat_actions, parametres

HOST = "192.168.1.50"


def mock_router(aioclient_mock: AiohttpClientMocker, second: bool = False) -> None:
    aioclient_mock.get(f"http://{HOST}/ParaFixe", text=parametres())
    aioclient_mock.get(f"http://{HOST}/ajax_data", text=ajax_data(second))
    aioclient_mock.get(f"http://{HOST}/ajax_etatActions", text=etat_actions())
    aioclient_mock.get(f"http://{HOST}/ajax_dataESP32", text=esp32())


async def test_config_flow(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    mock_router(aioclient_mock)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_HOST: f"http://{HOST}/", CONF_PORT: 80})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Routeur Maison"
    assert result["data"][CONF_HOST] == HOST
    assert result["result"].unique_id == "24:6f:28:11:22:33"


async def test_config_flow_not_f1atb(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(f"http://{HOST}/ParaFixe", text="<html>not a router</html>")
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_HOST: HOST, CONF_PORT: 80})
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "unsupported"}


async def test_config_flow_unreachable(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(f"http://{HOST}/ParaFixe", exc=TimeoutError())
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_HOST: HOST, CONF_PORT: 80})
    assert result["errors"] == {"base": "cannot_connect"}


async def _setup(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, second: bool = False) -> MockConfigEntry:
    mock_router(aioclient_mock, second)
    await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, unique_id="24:6f:28:11:22:33", title="Routeur Maison",
                            data={CONF_HOST: HOST, CONF_PORT: 80, "router_type": "f1atb"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_setup_sensors_and_panel(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    entry = await _setup(hass, aioclient_mock, second=True)
    states = {s.entity_id: s for s in hass.states.async_all("sensor")}
    by_name = {s.attributes.get("friendly_name"): s for s in states.values()}
    assert by_name["Routeur Maison Grid power"].state == "-1450.0"
    assert by_name["Routeur Maison Grid power"].attributes["unit_of_measurement"] == "W"
    assert by_name["Routeur Maison Second probe power"].state == "1300.0"
    assert by_name["Routeur Maison Ballon"].state == "54.2"
    assert by_name["Routeur Maison Chauffe-eau"].state == "63"
    assert by_name["Routeur Maison Pompe piscine"].attributes["forced"] == "on"
    assert by_name["Routeur Maison Tariff"].state == "TEMPO_BLEU"
    # The unused 4th action has no entity; the garage MQTT temperature has one but no reading.
    assert "Routeur Maison Libre" not in by_name
    assert by_name["Routeur Maison Garage"].state == "unknown"
    assert PANEL_URL_PATH in hass.data["frontend_panels"]

    # A reload (e.g. after a new rule) keeps the panel, so that whoever has it open stays on it.
    removed: list[str] = []
    hass.bus.async_listen("panels_updated", lambda _e: removed.append(
        "gone" if PANEL_URL_PATH not in hass.data["frontend_panels"] else "here"))
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data["frontend_panels"]
    assert "gone" not in removed

    # Disabled: gone; enabled again: back; removed: gone.
    await hass.config_entries.async_set_disabled_by(entry.entry_id, ConfigEntryDisabler.USER)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH not in hass.data["frontend_panels"]
    await hass.config_entries.async_set_disabled_by(entry.entry_id, None)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data["frontend_panels"]
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH not in hass.data["frontend_panels"]


async def test_websocket(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_ws_client) -> None:
    entry = await _setup(hass, aioclient_mock)
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": f"{DOMAIN}/routers"})
    msg = await client.receive_json()
    assert msg["result"] == [{"entry_id": entry.entry_id, "title": "Routeur Maison", "host": HOST}]

    await client.send_json({"id": 2, "type": f"{DOMAIN}/subscribe"})
    first = await client.receive_json()
    assert first.get("success"), first
    event = (await client.receive_json())["event"]
    assert event["config"]["router"]["version"] == "17.16"
    assert event["actions"]["actions"]["0"]["opening"] == 63
    assert "entities" in event and "grid_power" in event["entities"]
    raw = str(event)
    for secret in ("wifi-secret-123", "mqtt-secret-000", "enphase-secret-789", "cle-secrete-456"):
        assert secret not in raw

    await client.send_json({"id": 3, "type": f"{DOMAIN}/refresh"})
    # The refresh polls the router again: the subscription gets the new snapshot too.
    seen = []
    while not seen or seen[-1]["id"] != 3:
        seen.append(await client.receive_json())
    assert seen[-1]["success"]
    assert any(m["id"] == 2 and m["type"] == "event" for m in seen)


async def test_diagnostics_redacted(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> None:
    from custom_components.solar_router_manager.diagnostics import async_get_config_entry_diagnostics

    entry = await _setup(hass, aioclient_mock)
    diag = str(await async_get_config_entry_diagnostics(hass, entry))
    for secret in ("wifi-secret-123", "mqtt-secret-000", "enphase-secret-789", "cle-secrete-456", HOST):
        assert secret not in diag
