"""Rules: an action's mode and thresholds changed while Home Assistant conditions hold, then put back."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.config_entries import ConfigSubentryData
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.solar_router_manager.const import DOMAIN

from .test_write import HOST, FakeRouter, _ws

SOC = "sensor.battery_soc"
START = [{"condition": "numeric_state", "entity_id": SOC, "above": 94}]
END = [{"condition": "numeric_state", "entity_id": SOC, "below": 90}]
# The automation it replaces: {"Mode": "Demi", "Periode": 0, "SeuilOn": 0, "OuvreMax": 50} on Chauffe-eau.
RULE = {"action": "Chauffe-eau", "conditions": START, "action_mode": "half", "period": 2,
        "threshold_w": -100, "max_opening": 50, "restore": True}


@pytest.fixture
def expected_lingering_timers() -> bool:
    return True


def _rule(title: str = "Batterie pleine", **data: Any) -> ConfigSubentryData:
    return ConfigSubentryData(data={**RULE, **data}, subentry_type="rule", title=title, unique_id=None)


async def _setup(hass: HomeAssistant, rules: list[ConfigSubentryData], options: dict | None = None) -> MockConfigEntry:
    await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, unique_id="24:6f:28:11:22:33", title="Routeur Maison",
                            data={CONF_HOST: HOST, CONF_PORT: 80, "router_type": "f1atb"}, options=options or {},
                            subentries_data=rules)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _soc(hass: HomeAssistant, value: float) -> None:
    hass.states.async_set(SOC, str(value))
    await hass.async_block_till_done()


def _heater(router: FakeRouter) -> tuple[int, int, int]:
    a = router.raw["Actions"][0]
    return a["Actif"], a["Periodes"][1]["Vmin"], a["Periodes"][1]["Vmax"]


async def test_rule_over_http_with_hysteresis(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock)
    await _soc(hass, 80)
    entry = await _setup(hass, [_rule(end_conditions=END)])
    assert router.posted == [] and _heater(router) == (1, 0, 100)

    await _soc(hass, 95)
    assert _heater(router) == (5, -100, 50)
    assert len(router.posted) == 1
    # The rest of the router is untouched.
    assert router.posted[0]["Actions"][1:] == router.raw["Actions"][1:]

    await _soc(hass, 92)  # below the start, above the end: still on
    assert len(router.posted) == 1

    await _soc(hass, 89)
    assert _heater(router) == (1, 0, 100)
    assert len(router.posted) == 2
    # The undo button still undoes the user's own last change, not the rule's.
    assert entry.runtime_data.backup is None


async def test_rule_over_mqtt(hass: HomeAssistant, aioclient_mock, mqtt_mock) -> None:
    router = FakeRouter(aioclient_mock, subMQTT=1)
    await _soc(hass, 50)
    await _setup(hass, [_rule()], {"mode": "mqtt", "create_sensors": False})
    mqtt_mock.async_publish.reset_mock()

    await _soc(hass, 96)
    sent = [c.args[:2] for c in mqtt_mock.async_publish.call_args_list]
    assert sent == [("routeur_rms/Chauffe-eau", '{"Mode":"Demi"}'),
                    ("routeur_rms/Chauffe-eau", '{"Periode":1,"SeuilOn":-100,"OuvreMax":50}')]
    mqtt_mock.async_publish.reset_mock()

    # No end conditions: ends as soon as the conditions are no longer met, even before the router was read again.
    await _soc(hass, 94)
    sent = [c.args[:2] for c in mqtt_mock.async_publish.call_args_list]
    assert sent == [("routeur_rms/Chauffe-eau", '{"Mode":"Decoupe"}'),
                    ("routeur_rms/Chauffe-eau", '{"Periode":1,"SeuilOn":0,"OuvreMax":100}')]
    assert router.posted == []


async def test_rule_that_keeps_its_change(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock)
    await _soc(hass, 99)
    await _setup(hass, [_rule(restore=False)])
    assert _heater(router) == (5, -100, 50)
    await _soc(hass, 10)
    assert _heater(router) == (5, -100, 50)
    assert len(router.posted) == 1


async def test_two_rules_on_one_action(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock)
    hass.states.async_set("input_boolean.away", "off")
    await _soc(hass, 50)
    away = [{"condition": "state", "entity_id": "input_boolean.away", "state": "on"}]
    await _setup(hass, [_rule(), _rule("Absence", conditions=away, action_mode="inactive", period=None,
                                       threshold_w=None, max_opening=None)])
    await _soc(hass, 97)
    hass.states.async_set("input_boolean.away", "on")
    await hass.async_block_till_done()
    assert _heater(router) == (0, -100, 50)
    # The first rule ends: the second one still holds.
    await _soc(hass, 50)
    assert _heater(router) == (0, 0, 100)
    hass.states.async_set("input_boolean.away", "off")
    await hass.async_block_till_done()
    assert _heater(router) == (1, 0, 100)


async def test_removed_rule_puts_settings_back(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock)
    await _soc(hass, 99)
    entry = await _setup(hass, [_rule()])
    assert _heater(router) == (5, -100, 50)
    subentry_id = next(iter(entry.subentries))
    hass.config_entries.async_remove_subentry(entry, subentry_id)
    await hass.async_block_till_done()
    assert _heater(router) == (1, 0, 100)


async def test_failed_write_is_retried(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock, saves=False)
    await _soc(hass, 50)
    entry = await _setup(hass, [_rule()])
    await _soc(hass, 99)
    assert entry.runtime_data.rules.pending
    assert entry.runtime_data.rules.last_error
    router.saves = True
    await entry.runtime_data.rules.async_check()
    assert not entry.runtime_data.rules.pending
    assert _heater(router) == (5, -100, 50)


async def test_rule_subentry_flow(hass: HomeAssistant, aioclient_mock) -> None:
    router = FakeRouter(aioclient_mock)
    await _soc(hass, 99)
    entry = await _setup(hass, [])
    flow = await hass.config_entries.subentries.async_init((entry.entry_id, "rule"), context={"source": "user"})
    assert flow["type"] is FlowResultType.FORM

    base = {"name": "Batterie pleine", "action": "Chauffe-eau", "conditions": START}
    result = await hass.config_entries.subentries.async_configure(flow["flow_id"], base)
    assert result["errors"] == {"base": "nothing_to_change"}
    result = await hass.config_entries.subentries.async_configure(flow["flow_id"], {**base, "action_mode": "on_off"})
    assert result["errors"] == {"base": "mode_invalid"}
    result = await hass.config_entries.subentries.async_configure(flow["flow_id"], {**base, "period": 2})
    assert result["errors"] == {"base": "no_threshold"}
    result = await hass.config_entries.subentries.async_configure(
        flow["flow_id"], {**base, "conditions": [{"condition": "nope"}], "action_mode": "half"})
    assert result["errors"] == {"conditions": "invalid_conditions"}

    result = await hass.config_entries.subentries.async_configure(
        flow["flow_id"], {**base, "action_mode": "half", "period": 2, "threshold_w": -100, "max_opening": 50})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    # The entry reloads with its new rule, whose conditions already hold.
    assert _heater(router) == (5, -100, 50)
    rules = hass.config_entries.async_get_entry(entry.entry_id).runtime_data.rules.summary()
    assert [(r["name"], r["active"]) for r in rules] == [("Batterie pleine", True)]


async def test_rules_from_the_panel(hass: HomeAssistant, aioclient_mock, hass_ws_client) -> None:
    router = FakeRouter(aioclient_mock)
    await _soc(hass, 50)
    entry = await _setup(hass, [])
    client = await hass_ws_client(hass)

    rule = {"name": "Batterie pleine", "action": "Chauffe-eau", "conditions": START, "end_conditions": END,
            "action_mode": "half", "period": 2, "threshold_w": -100, "max_opening": 50, "off_above_w": None,
            "restore": True}
    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": {**rule, "name": " "}})
    assert answer["error"]["code"] == "name_required"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": {**rule, "action_mode": "on_off"}})
    assert answer["error"]["code"] == "mode_invalid"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": {**rule, "max_opening": 150}})
    assert answer["error"]["code"] == "value_range"
    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": {**rule, "conditions": [{"condition": "x"}]}})
    assert answer["error"]["code"] == "invalid_conditions"

    # The panel, open while the rules change (its subscription follows the entry's reloads).
    viewer = await hass_ws_client(hass)
    await viewer.send_json({"id": 1, "type": f"{DOMAIN}/subscribe"})
    assert (await _snapshot(viewer))["rules"] == []

    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": rule})
    assert answer["success"]
    rule_id = answer["result"]["rule_id"]
    await hass.async_block_till_done()
    assert [r["id"] for r in (await _snapshot(viewer))["rules"]] == [rule_id]
    sub = entry.subentries[rule_id]
    assert sub.title == "Batterie pleine" and "off_above_w" not in sub.data and "name" not in sub.data

    # The snapshot carries the rule, with what the editor needs.
    await _soc(hass, 97)
    assert _heater(router) == (5, -100, 50)
    [shown] = (await _snapshot(viewer))["rules"]
    assert shown["id"] == rule_id and shown["active"] and shown["data"]["max_opening"] == 50

    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule_id": rule_id,
                                "rule": {**rule, "name": "Batterie à fond", "max_opening": 30}})
    assert answer["success"]
    await hass.async_block_till_done()
    assert entry.subentries[rule_id].title == "Batterie à fond"
    assert len(entry.subentries) == 1

    answer = await _ws(client, {"type": f"{DOMAIN}/delete_rule", "rule_id": rule_id})
    assert answer["success"]
    await hass.async_block_till_done()
    assert entry.subentries == {}
    assert (await _snapshot(viewer))["rules"] == []
    assert _heater(router) == (1, 0, 100)
    answer = await _ws(client, {"type": f"{DOMAIN}/delete_rule", "rule_id": rule_id})
    assert answer["error"]["code"] == "rule_unknown"


async def _snapshot(client) -> dict:
    """The latest snapshot the panel received (it may receive several in a row)."""
    event = None
    while True:
        try:
            msg = await asyncio.wait_for(client.receive_json(), 0.5 if event is None else 0.2)
        except TimeoutError:
            assert event is not None, "no snapshot received"
            return event
        assert msg.get("success", True), msg
        if msg["type"] == "event":
            event = msg["event"]


async def test_rules_need_admin(hass: HomeAssistant, aioclient_mock, hass_ws_client,
                                hass_read_only_access_token) -> None:
    FakeRouter(aioclient_mock)
    await _setup(hass, [])
    client = await hass_ws_client(hass, hass_read_only_access_token)
    answer = await _ws(client, {"type": f"{DOMAIN}/save_rule", "rule": {"name": "x"}})
    assert answer["error"]["code"] == "unauthorized"
