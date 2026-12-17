"""Changing the router from Home Assistant: actions saved over HTTP, orders over HTTP or MQTT."""

from __future__ import annotations

import copy
import json
from typing import Any

import pytest
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker, AiohttpClientMockResponse

from custom_components.solar_router_manager.const import DOMAIN
from custom_components.solar_router_manager.routers.f1atb import normalize_config

from .payloads import ajax_data, esp32, etat_actions, parametres

HOST = "192.168.1.50"
BASE = f"http://{HOST}"


class FakeRouter:
    """The router's web server: /ParaNew replaces parametres.json, as handleParaNew does."""

    def __init__(self, aioclient_mock: AiohttpClientMocker, saves: bool = True, **changes: Any) -> None:
        self.raw = {**json.loads(parametres()), **changes}
        self.saves = saves  # False: answers "ok" but keeps its file
        self.posted: list[dict] = []
        self.forced: list[str] = []
        aioclient_mock.get(f"{BASE}/ParaFixe", side_effect=self._parafixe)
        aioclient_mock.post(f"{BASE}/ParaNew", side_effect=self._paranew)
        aioclient_mock.get(f"{BASE}/ForceAction", side_effect=self._force)
        aioclient_mock.get(f"{BASE}/ajax_data", text=ajax_data())
        aioclient_mock.get(f"{BASE}/ajax_etatActions", text=etat_actions())
        aioclient_mock.get(f"{BASE}/ajax_dataESP32", text=esp32())

    async def _parafixe(self, method, url, data):
        return AiohttpClientMockResponse(method, url, text=json.dumps(self.raw, ensure_ascii=False))

    async def _paranew(self, method, url, data):
        body = json.loads(data.decode() if isinstance(data, bytes) else data)
        self.posted.append(body)
        if self.saves:
            self.raw = body
        return AiohttpClientMockResponse(method, url, text='{"new_config":"ok"}')

    async def _force(self, method, url, data):
        self.forced.append(str(url))
        return AiohttpClientMockResponse(method, url, text="Force")


@pytest.fixture
def expected_lingering_timers() -> bool:
    """The mocked MQTT client and the delayed configuration refresh leave timers behind."""
    return True


async def _setup(hass: HomeAssistant, options: dict | None = None) -> MockConfigEntry:
    await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, unique_id="24:6f:28:11:22:33", title="Routeur Maison",
                            data={CONF_HOST: HOST, CONF_PORT: 80, "router_type": "f1atb"}, options=options or {})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _ws(client, msg: dict) -> dict:
    client.id = getattr(client, "id", 100) + 1
    await client.send_json({"id": client.id, **msg})
    while True:
        answer = await client.receive_json()
        if answer["id"] == client.id and answer["type"] == "result":
            return answer


async def test_save_actions_keeps_everything_else(hass: HomeAssistant, aioclient_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock)
    before = copy.deepcopy(router.raw)
    await _setup(hass)
    client = await hass_ws_client(hass)

    actions = normalize_config(router.raw)["actions"]
    actions[0]["periods"][1]["max_opening"] = 70
    actions[1]["title"] = "Piscine"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_actions", "actions": actions})
    assert answer["success"], answer

    sent = router.posted[-1]
    # Every parameter but the actions goes back untouched, passwords included (or the router would lose its Wi-Fi).
    assert {k: v for k, v in sent.items() if k not in ("Actions", "NbActions")} == \
           {k: v for k, v in before.items() if k not in ("Actions", "NbActions")}
    assert sent["password"] == "wifi-secret-123"
    assert sent["Actions"][0]["Periodes"][1]["Vmax"] == 70
    assert sent["Actions"][1]["Titre"] == "Piscine"
    # The panel sees the new configuration; the old one is kept for undo.
    await hass.async_block_till_done()
    snap = await _ws(client, {"type": f"{DOMAIN}/routers"})
    assert snap["success"]
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert entry.runtime_data.data["config"]["actions"][1]["title"] == "Piscine"
    assert entry.runtime_data.backup["actions"][1]["Titre"] == "Pompe piscine"
    assert "password" not in json.dumps(entry.runtime_data.backup)

    answer = await _ws(client, {"type": f"{DOMAIN}/undo_actions"})
    assert answer["success"], answer
    assert router.raw["Actions"] == before["Actions"]


async def test_invalid_actions_are_not_sent(hass: HomeAssistant, aioclient_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock)
    await _setup(hass)
    client = await hass_ws_client(hass)
    actions = normalize_config(router.raw)["actions"]
    actions[2]["title"] = "Pompe piscine"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_actions", "actions": actions})
    assert not answer["success"]
    assert answer["error"]["code"] == "title_duplicate"
    assert json.loads(answer["error"]["message"])["action"] == 2
    assert router.posted == []


async def test_router_that_does_not_save(hass: HomeAssistant, aioclient_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock, saves=False)
    await _setup(hass)
    client = await hass_ws_client(hass)
    actions = normalize_config(router.raw)["actions"]
    actions[1]["title"] = "Autre"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_actions", "actions": actions})
    assert answer["error"]["code"] == "router_error"


async def test_orders_over_http(hass: HomeAssistant, aioclient_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock)
    await _setup(hass)
    client = await hass_ws_client(hass)
    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 1, "minutes": 30})
    assert answer["result"] == {"transport": "http"}
    assert router.forced[-1].endswith("/ForceAction?NumAction=1&Force=30")

    # No MQTT: the mode goes through a configuration write.
    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 1, "mode": "multi"})
    assert answer["result"] == {"transport": "http"}
    assert router.raw["Actions"][1]["Actif"] == 2

    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 0, "mode": "on_off"})
    assert answer["error"]["code"] == "mode_invalid"

    # Home Assistant action, by title.
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    result = await hass.services.async_call(DOMAIN, "force_action", {
        "config_entry_id": entry.entry_id, "action": "chauffe-eau", "state": "off", "duration": 45,
    }, blocking=True, return_response=True)
    assert result == {"transport": "http"}
    assert router.forced[-1].endswith("/ForceAction?NumAction=0&Force=-45")
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "force_action", {
            "config_entry_id": entry.entry_id, "action": "inconnue", "state": "on"}, blocking=True)


async def test_orders_over_mqtt(hass: HomeAssistant, aioclient_mock, mqtt_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock, subMQTT=1)
    await _setup(hass, {"mode": "mqtt", "create_sensors": False})
    client = await hass_ws_client(hass)

    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 1, "minutes": -60})
    assert answer["result"] == {"transport": "mqtt"}
    assert mqtt_mock.async_publish.call_args.args[:4] == ("routeur_rms/Pompe piscine", '{"tOnOff":-60}', 1, False)

    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 0, "period": 1,
                                "values": {"threshold_w": -50, "max_opening": 80}})
    assert answer["result"] == {"transport": "mqtt"}
    assert mqtt_mock.async_publish.call_args.args[:4] == ("routeur_rms/Chauffe-eau", '{"Periode":1,"SeuilOn":-50,"OuvreMax":80}', 1, False)
    assert router.forced == [] and router.posted == []

    # The editor's save: only a threshold changed, so MQTT orders and no HTTP write.
    actions = normalize_config(router.raw)["actions"]
    actions[1]["periods"][1]["on_below_w"] = -1000
    answer = await _ws(client, {"type": f"{DOMAIN}/save_actions", "actions": actions})
    assert answer["result"] == {"transport": "mqtt"}
    assert mqtt_mock.async_publish.call_args.args[:2] == ("routeur_rms/Pompe piscine", '{"Periode":1,"SeuilOn":-1000,"SeuilOff":100}')
    assert router.posted == []
    # A new title needs the HTTP write.
    actions[1]["title"] = "Piscine"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_actions", "actions": actions})
    assert answer["result"] == {"transport": "http"}
    assert router.posted[-1]["Actions"][1]["Titre"] == "Piscine"

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    result = await hass.services.async_call(DOMAIN, "set_action_mode", {
        "config_entry_id": entry.entry_id, "action": "2", "mode": "burst"}, blocking=True, return_response=True)
    assert result == {"transport": "mqtt"}
    assert mqtt_mock.async_publish.call_args.args[:4] == ("routeur_rms/Radiateur garage", '{"Mode":"Train"}', 1, False)


async def test_orders_need_admin(hass: HomeAssistant, aioclient_mock, hass_ws_client, hass_read_only_access_token) -> None:
    router = FakeRouter(aioclient_mock)
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    answer = await _ws(client, {"type": f"{DOMAIN}/command", "action": 1, "minutes": 30})
    assert answer["error"]["code"] == "unauthorized"
    assert router.forced == []
