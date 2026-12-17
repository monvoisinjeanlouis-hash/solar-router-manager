"""Changing the actions: validation, conversion back to parametres.json, MQTT orders."""

from __future__ import annotations

import copy
import importlib
import json
import sys
from pathlib import Path

import pytest

# Load the backend package without Home Assistant (same trick as test_f1atb).
_PKG = Path(__file__).parents[1] / "custom_components/solar_router_manager/routers"
_spec = importlib.util.spec_from_file_location("srm_routers", _PKG / "__init__.py", submodule_search_locations=[str(_PKG)])
_pkg = importlib.util.module_from_spec(_spec)
sys.modules["srm_routers"] = _pkg
_spec.loader.exec_module(_pkg)
f1atb = importlib.import_module("srm_routers.f1atb")
w = importlib.import_module("srm_routers.f1atb_write")

from .payloads import parametres


@pytest.fixture
def raw() -> dict:
    return json.loads(parametres())


def edits(raw: dict) -> list[dict]:
    return copy.deepcopy(f1atb.normalize_config(raw)["actions"])


def test_unchanged_round_trip(raw):
    """Displayed actions sent back unchanged give the same parametres.json actions."""
    out = w.actions_to_raw(edits(raw), raw)
    assert w.same_actions(out, raw["Actions"])
    for new, old in zip(out, raw["Actions"], strict=True):
        assert {k: v for k, v in new.items() if k != "Periodes"} == {k: v for k, v in old.items() if k != "Periodes"}
        for pn, po in zip(new["Periodes"], old["Periodes"], strict=True):
            assert pn == po, (new["Titre"], pn, po)


def test_change_period_and_add_relay(raw):
    e = edits(raw)
    e[0]["periods"][1]["max_opening"] = 70
    e[0]["periods"][0]["end"] = "07:15"
    e.append({"index": None, "title": "Spa", "mode": "on_off", "output": {"type": "gpio", "gpio": 17, "on_level": 0},
              "periods": [{"type": "off", "end": "10:00"}, {"type": "route", "on_below_w": -1500, "off_above_w": 0},
                          ]})
    out = w.actions_to_raw(e, raw)
    assert out[0]["Periodes"][1]["Vmax"] == 70
    assert out[0]["Periodes"][0]["Hfin"] == 725
    spa = out[4]
    assert spa["Action"] == 4 and spa["Actif"] == 1 and spa["OrdreOn"] == "17|0"
    assert [(p["Type"], p["Hfin"], p["Vmin"], p["Vmax"]) for p in spa["Periodes"]] == [(1, 1000, 0, 100), (3, 2400, -1500, 0)]
    assert spa["Repet"] == 240 and spa["Kp"] == 10  # defaults of a new action (CreerAction)


def test_remove_action_renumbers_conditions(raw):
    e = edits(raw)
    # The pool pump (n°1) watches the triac (n°0): remove the garage heater (n°2), the pool stays n°1.
    del e[2]
    out = w.actions_to_raw(e, raw)
    assert [a["Titre"] for a in out] == ["Chauffe-eau", "Pompe piscine", "Libre"]
    assert [a["Action"] for a in out] == [0, 1, 2]
    assert out[1]["Periodes"][1]["SelAct"] == 0


def test_condition_on_removed_action_is_dropped(raw):
    e = edits(raw)
    e[2]["periods"][0]["conditions"] = {"action": {"action": 1, "off_below": 10}}
    del e[1]  # the action it watched
    out = w.actions_to_raw(e, raw)
    assert out[1]["Titre"] == "Radiateur garage"
    assert out[1]["Periodes"][0]["SelAct"] == 255


def test_standard_mode_drops_expert_conditions(raw):
    raw["ModePara"] = 0
    e = edits({**raw, "ModePara": 1})
    e[0]["periods"][1]["conditions"] = {"temperature": {"channel": 0, "max": 60}}
    out = w.actions_to_raw(e, raw)
    assert out[0]["Periodes"][1]["CanalTemp"] == -1 and out[0]["Periodes"][1]["SelAct"] == 255


@pytest.mark.parametrize(("change", "code"), [
    (lambda e: e.clear(), "actions_count"),
    (lambda e: e.pop(0), "triac_first"),
    (lambda e: e[1].update(title=" "), "title_required"),
    (lambda e: e[2].update(title="pompe PISCINE"), "title_duplicate"),
    (lambda e: e[1].update(mode="phase"), "mode_invalid"),
    (lambda e: e[0].update(mode="pwm"), "mode_invalid"),
    (lambda e: e[1].update(output=None), "output_required"),
    (lambda e: e[3].update(mode="multi"), "output_required"),  # "Libre" has no output: fine while inactive
    (lambda e: e[1]["output"].update(gpio=2), "gpio_invalid"),
    (lambda e: e[3].update(output={"type": "gpio", "gpio": 16, "on_level": 1}), "gpio_duplicate"),
    (lambda e: e[2]["output"].update(host=""), "host_required"),
    (lambda e: e[0]["periods"][1].update(end="05:00"), "period_order"),
    (lambda e: e[0]["periods"][0].update(end="25:00"), "time_invalid"),
    (lambda e: e[0]["periods"][1].update(max_opening=150), "value_range"),
    (lambda e: e[1]["periods"][1].update(on_below_w=200, off_above_w=100), "thresholds_order"),
    (lambda e: e[0]["periods"][2].update(conditions={"tariffs": []}), "tariffs_empty"),
    (lambda e: e[0]["periods"][1].update(conditions={"temperature": {"channel": 3, "max": 50}}), "condition_temperature"),
    (lambda e: e[1]["periods"][1].update(conditions={"action": {"action": 1}}), "condition_action"),
    (lambda e: e[0].update(periods=[{"type": "off", "end": f"{h:02d}:00"} for h in range(1, 10)]), "periods_count"),
])
def test_validation(raw, change, code):
    e = edits(raw)
    change(e)
    with pytest.raises(w.F1atbInvalid) as err:
        w.actions_to_raw(e, raw)
    assert err.value.code == code


def test_change_action_for_orders(raw):
    out = w.change_action(raw["Actions"], 1, mode="multi")
    assert out[1]["Actif"] == 2 and raw["Actions"][1]["Actif"] == 1  # a copy
    out = w.change_action(raw["Actions"], 1, period=1, values={"on_below_w": -900, "off_above_w": 50})
    assert (out[1]["Periodes"][1]["Vmin"], out[1]["Periodes"][1]["Vmax"]) == (-900, 50)
    with pytest.raises(w.F1atbInvalid):
        w.change_action(raw["Actions"], 0, mode="on_off")
    with pytest.raises(w.F1atbInvalid):
        w.change_action(raw["Actions"], 1, period=9, values={"threshold_w": 1})


def test_mqtt_orders(raw):
    config = f1atb.normalize_config(raw)
    assert w.mqtt_command_topic(config, 1) is None  # "subMQTT" off on the router
    raw["subMQTT"] = 1
    config = f1atb.normalize_config(raw)
    assert w.mqtt_command_topic(config, 1) == "routeur_rms/Pompe piscine"
    config["actions"][1]["title"] = "a/b"
    assert w.mqtt_command_topic(config, 1) is None
    # Compact JSON: the firmware looks for '"tOnOff":' with no space.
    assert w.mqtt_payload(minutes=-30) == '{"tOnOff":-30}'
    assert w.mqtt_payload(mode="burst") == '{"Mode":"Train"}'
    assert w.mqtt_payload(period=1, values={"on_below_w": -900, "off_above_w": 50}) == '{"Periode":1,"SeuilOn":-900,"SeuilOff":50}'
    assert w.mqtt_payload(period=0, values={"threshold_w": 0, "max_opening": 80}) == '{"Periode":0,"SeuilOn":0,"OuvreMax":80}'


@pytest.mark.parametrize(("hhmm", "hdeci"), [("00:00", 0), ("06:30", 650), ("07:20", 733), ("18:15", 1825), ("24:00", 2400)])
def test_hhmm_round_trip(hhmm, hdeci):
    assert w.hhmm_to_hdeci(hhmm) == hdeci
    assert f1atb.hdeci_to_hhmm(hdeci) == hhmm


def test_mqtt_changes(raw):
    e = edits(raw)
    assert w.mqtt_changes(raw["Actions"], w.actions_to_raw(e, raw)) == []
    e[1]["mode"] = "multi"
    e[0]["periods"][1]["max_opening"] = 80
    orders = w.mqtt_changes(raw["Actions"], w.actions_to_raw(e, raw))
    assert orders == [(0, {"period": 1, "values": {"threshold_w": 0, "max_opening": 80}}), (1, {"mode": "multi"}),
                      # On/Off → Multi: "on below / off above" give way to threshold and max opening (defaults).
                      (1, {"period": 1, "values": {"threshold_w": 0, "max_opening": 100}})]
    e[0]["periods"][0]["end"] = "07:00"  # a time: MQTT cannot carry it
    assert w.mqtt_changes(raw["Actions"], w.actions_to_raw(e, raw)) is None
