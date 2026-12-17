"""Parsers of the F1ATB backend, on answers built the way firmware 17.16 builds them (Server.ino)."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

# Load the backend without importing the Home Assistant package around it.
_PATH = Path(__file__).parents[1] / "custom_components/solar_router_manager/routers/f1atb.py"
_spec = importlib.util.spec_from_file_location("f1atb", _PATH)
f1atb = importlib.util.module_from_spec(_spec)
sys.modules["f1atb"] = f1atb
_spec.loader.exec_module(f1atb)

from .payloads import FIXTURES, ajax_data, esp32, etat_actions, mqtt_state


def test_ajax_data_one_probe():
    d = f1atb.parse_ajax_data(ajax_data())
    assert d["source"] == "UxIx2"
    assert d["tariff"] == "TEMPO_BLEU"
    assert d["temperatures"] == [54.2, None, 21.0, None]
    assert d["home"]["power"] == -1450
    assert d["home"]["energy_export_today"] == 6800
    assert d["second"] is None


def test_ajax_data_two_probes():
    d = f1atb.parse_ajax_data(ajax_data(second=True))
    assert d["second"]["power"] == 1300
    assert d["second"]["energy_import_today"] == 4100


def test_ajax_data_waiting_for_time():
    text = ajax_data().replace("17/12/2026 14:03:12", "Sélectionnez un réseau <a href='/Wifi'>Wifi</a>")
    assert f1atb.parse_ajax_data(text)["date"] is None


def test_ajax_data_garbage():
    with pytest.raises(f1atb.F1atbError):
        f1atb.parse_ajax_data("<html>oops</html>")


def test_etat_actions():
    d = f1atb.parse_etat_actions(etat_actions())
    a = d["actions"]
    assert set(a) == {0, 1, 2}
    assert a[0] == {"title": "Chauffe-eau", "on": True, "opening": 63, "forced": 0, "hours_equivalent": 2.12}
    assert a[1]["on"] is True and a[1]["opening"] == 100 and a[1]["forced"] == 30
    assert a[2]["on"] is False and a[2]["forced"] == -60


def test_esp32():
    d = f1atb.parse_esp32(esp32())
    assert d["mac"] == "24:6F:28:11:22:33"
    assert d["rssi"] == -61
    assert d["ip"] == "192.168.1.50"
    assert d["hostname"] == "routeur"
    assert d["uptime_hours"] == 49.25
    assert d["messages"] == ["08:00 Démarrage", "09:12 Wifi OK"]


@pytest.mark.parametrize(("hdeci", "hhmm"), [(0, "00:00"), (2400, "24:00"), (650, "06:30"), (1250, "12:30"), (1825, "18:15")])
def test_hdeci(hdeci, hhmm):
    assert f1atb.hdeci_to_hhmm(hdeci) == hhmm


def test_ip_byte_order():
    # String2IP("192.168.1.37") = ((192*256 + 168)*256 + 1)*256 + 37; IP2String reads it back high byte first.
    assert f1atb.ip_to_str(((192 * 256 + 168) * 256 + 1) * 256 + 37) == "192.168.1.37"
    assert f1atb.ip_to_str(3232235813) == "192.168.1.37"
    assert f1atb.ip_to_str(0) is None


def _config() -> dict:
    return json.loads((FIXTURES / "parametres_17_16.json").read_text(encoding="utf-8"))


def test_normalize_never_leaks_secrets():
    raw = _config()
    norm = json.dumps(f1atb.normalize_config(raw), ensure_ascii=False)
    for key in f1atb.SECRET_KEYS:
        value = raw.get(key)
        if value:
            assert str(value) not in norm, key
    red = f1atb.redact(raw)
    assert all(red[k] == "**REDACTED**" for k in f1atb.SECRET_KEYS if k in raw)


def test_normalize_router_and_network():
    n = f1atb.normalize_config(_config())
    assert n["router"]["version"] == "17.16"
    assert n["router"]["board"] == "Carte 4 relais"
    assert n["router"]["expert_mode"] is True
    assert n["measure"]["source_label"] == "UxIx2 (JSY-MK-194)"
    assert n["network"]["dhcp"] is False
    assert n["network"]["ip"] == "192.168.1.50"
    assert n["network"]["partners"] == ["192.168.1.60"]
    assert n["mqtt"]["enabled"] is True and n["mqtt"]["broker"] == "192.168.1.10"
    assert [t["name"] for t in n["temperatures"]] == ["Ballon", "Garage", "Cave"]
    assert n["temperatures"][2]["external_ip"] == "192.168.1.60"  # partner router n°1
    # nomSondeMobile names the home's input, nomSondeFixe the second probe.
    assert n["measure"]["house_name"] == "Maison" and n["measure"]["second_name"] == "Triac"


def test_normalize_actions():
    acts = f1atb.normalize_config(_config())["actions"]
    triac, pool, remote, unused = acts
    assert triac["kind"] == "triac" and triac["mode"] == "phase"
    assert [p["type"] for p in triac["periods"]] == ["off", "route", "on", "none"]
    assert triac["periods"][1] == {
        "start": "06:30", "end": "18:00", "start_h": 6.5, "end_h": 18.0, "type": "route",
        "threshold_w": 0, "max_opening": 100,
        "conditions": {"temperature": {"channel": 0, "max": 60.0}},
    }
    assert triac["periods"][2]["on_opening"] == 80
    assert triac["periods"][2]["conditions"] == {"tariffs": ["hc"]}
    assert pool["output"] == {"type": "gpio", "gpio": 16, "on_level": 1}
    assert pool["mode"] == "on_off"
    route = pool["periods"][1]
    assert route["on_below_w"] == -800 and route["off_above_w"] == 100
    assert route["conditions"]["action"] == {"action": 0, "hours_min": "02:00"}
    assert remote["kind"] == "remote" and remote["output"]["host"] == "192.168.1.70"
    assert unused["active"] is False
    assert triac["present"] is True
    # Periods cover the whole day.
    for a in acts:
        if a["periods"]:
            assert a["periods"][0]["start"] == "00:00" and a["periods"][-1]["end"] == "24:00"


def test_triac_absent_without_wiring():
    raw = _config()
    raw["pTriac"] = 0
    raw["Actions"][0]["Actif"] = 0
    raw["Actions"][0]["Titre"] = "Titre Triac"
    triac = f1atb.normalize_config(raw)["actions"][0]
    assert triac["present"] is False and triac["active"] is False


def test_mqtt_topics():
    n = f1atb.normalize_config(_config())
    assert f1atb.mqtt_topics(n) == ("routeur_rms_state", "routeur_rms/Available")
    n["mqtt"]["prefix_state"] = "f1atb"
    assert f1atb.mqtt_topics(n) == ("f1atb/routeur_rms_state", "f1atb/routeur_rms/Available")
    n["mqtt"]["device_name"] = None
    assert f1atb.mqtt_topics(n) is None


def test_mqtt_state_matches_http_shapes():
    n = f1atb.normalize_config(_config())
    live, actions, esp = f1atb.parse_mqtt_state(mqtt_state(), n)
    http_live = f1atb.parse_ajax_data(ajax_data(second=True))
    for key in ("power", "power_import", "power_export", "energy_import_today", "energy_export_total"):
        assert live["home"][key] == http_live["home"][key], key
        assert live["second"][key] == http_live["second"][key], key
    assert live["temperatures"] == [54.2, None, None, None]
    assert live["tariff"] == "TEMPO_BLEU"
    http_actions = f1atb.parse_etat_actions(etat_actions())["actions"]
    # The 4th action is inactive in the configuration: not reported.
    assert set(actions["actions"]) == {0, 1, 2}
    for i in (0, 1, 2):
        for key in ("opening", "forced", "hours_equivalent", "on"):
            assert actions["actions"][i][key] == http_actions[i][key], (i, key)
    assert esp == {"uptime_hours": 49.25}


def test_mqtt_state_single_probe_and_garbage():
    n = f1atb.normalize_config(_config())
    live, _, _ = f1atb.parse_mqtt_state(mqtt_state(second=False), n)
    assert live["second"] is None
    for bad in ('{"Duree_Triac": nan}', "online", '{"foo": 1}'):
        with pytest.raises(f1atb.F1atbError):
            f1atb.parse_mqtt_state(bad, n)
