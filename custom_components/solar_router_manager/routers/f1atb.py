"""F1ATB solar router (RMS, firmware 17.x): HTTP client and parsers.

Pure module: no Home Assistant import, so the parsers can be tested on their own.

The firmware serves a handful of plain-text endpoints whose fields are separated by
ASCII control characters (see ``Server.ino`` of the F1ATB sources):

* ``/ParaFixe``          the whole ``parametres.json`` (configuration, JSON)
* ``/ajax_data``         home page measures (powers, energies, temperatures, tariff)
* ``/ajax_etatActions``  state of every active action (opening, forcing)
* ``/ajax_dataESP32``    board info (uptime, Wi-Fi, MAC, heap, messages)

``/ParaFixe`` is served without any authentication and holds the Wi-Fi, MQTT and
Enphase passwords: :func:`normalize_config` never copies them.
"""

from __future__ import annotations

import asyncio
import json
import math
from dataclasses import dataclass, field
from typing import Any

import aiohttp

ES = "\x1b"  # escape separator
GS = "\x1d"  # group separator
RS = "\x1e"  # record separator
US = "\x1f"  # unit separator

#: Temperatures at or below this value mean "no sensor" (the firmware uses -127).
NO_TEMPERATURE = -100.0

#: Keys of ``parametres.json`` that must never leave the integration.
SECRET_KEYS: frozenset[str] = frozenset(
    {"password", "MQTTPwd", "EnphasePwd", "CleAccesRef", "MQTTUser", "EnphaseUser"}
)

SUPPORTED_MAJOR = 17

ESP32_BOARDS: dict[int, str] = {
    0: "Non défini",
    1: "ESP32 Wroom seul",
    2: "Carte 1 relais",
    3: "Carte 4 relais",
    4: "Écran ESP32-2432S028R (ILI9341)",
    5: "Écran ESP32-2432S028 (ST7789)",
    6: "Écran ESP32-2432S024 (ILI9341)",
    7: "Écran ESP32-024 (ST7789)",
    8: "Écran ESP32-2432S024C (ILI9341)",
    9: "Écran JC2432W328 (ST7789)",
    10: "WT32-ETH01 (Ethernet)",
    101: "Écran ESP32-2432S032C (ST7789)",
}

SOURCES: dict[str, str] = {
    "NotDef": "Non définie",
    "UxI": "UxI",
    "UxIx2": "UxIx2 (JSY-MK-194)",
    "UxIx3": "UxIx3 (JSY-MK-333)",
    "Linky": "Linky",
    "Enphase": "Enphase Envoy",
    "SmartG": "SmartGateways",
    "HomeW": "HomeWizard",
    "ShellyEm": "Shelly EM",
    "ShellyPro": "Shelly Pro EM",
    "Ext": "ESP externe",
    "Pmqtt": "MQTT",
}

TRIAC_PINS = {0: None, 1: "Pulse gpio 4, Zc gpio 5", 2: "Pulse gpio 22, Zc gpio 23",
              3: "Pulse gpio 21, Zc gpio 22", 4: "Pulse gpio 12, Zc gpio 14"}
UXI_PINS = {0: None, 1: "Commun 35, U 32, I 33", 2: "Commun 35, U 32, I 34",
            3: "Commun 34, U 32, I 33", 4: "Commun 35, U 36, I 39"}
SERIAL_PINS = {0: None, 1: "RX gpio 16, TX gpio 17", 2: "RX gpio 26, TX gpio 27",
               3: "RX gpio 18, TX gpio 19", 4: "RX gpio 5, TX gpio 17", 5: "RX gpio 21, TX gpio 22"}
LED_DISPLAYS = {0: None, 1: "LEDs gpio 18, 19", 2: "LEDs gpio 4, 16", 3: "LEDs gpio 2, 4",
                4: "LEDs gpio 4, 17", 10: "OLED SSD1306/1309 sda 18, scl 19",
                11: "OLED SSD1306/1309 sda 4, scl 32", 12: "OLED SH1106 sda 18, scl 19",
                13: "OLED SH1106 sda 4, scl 32"}
DS18B20_PINS = {0: None, 10: "gpio 4", 5: "gpio 5", 1: "gpio 13"}

NETWORK_MODES = {0: "internet", 1: "local", 2: "access_point"}
CLOCK_MODES = {0: "internet", 1: "linky", 2: "internal", 3: "mains_100hz", 4: "mains_50hz", 5: "external"}
TEMP_SOURCES = {"tempNo": None, "tempInt": "internal", "tempExt": "external", "tempMqtt": "mqtt"}

# Action 0 is the triac, the others are relays / SSRs / remote orders.
TRIAC_MODES = {0: "inactive", 1: "phase", 2: "multi", 3: "burst", 5: "half"}
RELAY_MODES = {0: "inactive", 1: "on_off", 2: "multi", 3: "burst", 4: "pwm", 5: "half"}
PERIOD_TYPES = {0: "none", 1: "off", 2: "on", 3: "route", 4: "route"}
TARIFFS = ((1, "hp"), (2, "hc"), (4, "tempo_blue"), (8, "tempo_white"), (16, "tempo_red"))


class F1atbError(Exception):
    """The router could not be reached or answered something unexpected."""


class F1atbUnsupported(F1atbError):
    """The device is not an F1ATB router of a supported version."""


# ── Helpers ──────────────────────────────────────────────────────────────────


def _num(value: Any, default: float | None = None) -> float | None:
    try:
        f = float(value)
    except (TypeError, ValueError):
        return default
    return f if math.isfinite(f) else default


def _int(value: Any, default: int = 0) -> int:
    f = _num(value)
    return default if f is None else int(f)


def ip_to_str(value: Any) -> str | None:
    """IPs are stored as an ``unsigned long``, first byte in the high bits (``IP2String``/``String2IP``)."""
    n = _int(value)
    if n <= 0:
        return None
    return ".".join(str((n >> shift) & 0xFF) for shift in (24, 16, 8, 0))


def hdeci_to_hhmm(value: Any) -> str:
    """Times are stored in hundredths of an hour: 1250 → ``12:30`` (``Hdeci2Hmn``)."""
    h = _int(value)
    hours = h // 100
    minutes = math.floor(0.6 * (h + 0.4 - 100 * hours))
    return f"{hours:02d}:{minutes:02d}"


def parse_temperatures(text: str) -> list[float | None]:
    """``"21.5|-127.0|..."`` → four channels, ``None`` where no sensor answers."""
    out: list[float | None] = []
    for raw in text.split("|")[:4]:
        t = _num(raw)
        out.append(None if t is None or t <= NO_TEMPERATURE else round(t, 1))
    while len(out) < 4:
        out.append(None)
    return out


def format_version(stored: Any) -> str | None:
    """``VersionStocke`` is ``round(100 * version)``: 1716 → ``"17.16"``."""
    v = _int(stored)
    return f"{v // 100}.{v % 100:02d}" if v > 0 else None


# ── Live data parsers ────────────────────────────────────────────────────────


def _probe(fields: list[str]) -> dict[str, float | None]:
    f = [_num(x) for x in fields] + [None] * 8
    return {
        "power_import": f[0],
        "power_export": f[1],
        "power": None if f[0] is None or f[1] is None else f[0] - f[1],
        "apparent_import": f[2],
        "apparent_export": f[3],
        "energy_import_today": f[4],
        "energy_export_today": f[5],
        "energy_import_total": f[6],
        "energy_export_total": f[7],
    }


def parse_ajax_data(text: str) -> dict[str, Any]:
    """Parse ``/ajax_data`` (``handleAjaxData``)."""
    groups = text.strip().split(GS)
    head = groups[0].split(RS)
    if len(head) < 6 or head[0] != "Deb":
        raise F1atbError("unexpected /ajax_data answer")
    data: dict[str, Any] = {
        "date": head[1] if not head[1].startswith("Attente") and "<" not in head[1] else None,
        "source": head[2],
        "tariff": head[3] or None,
        "tempo_tomorrow": head[4] or None,
        "temperatures": parse_temperatures(head[5]),
        "home": _probe(groups[1].split(RS)) if len(groups) > 1 else _probe([]),
        "second": None,
    }
    # A second probe (UxIx2, or Shelly with two clamps) adds a group before "Fin".
    if len(groups) > 3 and groups[2] and not groups[2].startswith("Fin"):
        data["second"] = _probe(groups[2].split(RS))
    return data


def parse_etat_actions(text: str) -> dict[str, Any]:
    """Parse ``/ajax_etatActions`` (``handleAjax_etatActions``).

    The state of each action is ``On``/``Off`` for an on/off relay, the opening in %
    otherwise. ``forced`` is ``tOnOff``: > 0 forced on, < 0 forced off (minutes).
    """
    groups = text.split(GS)
    if len(groups) < 4:
        raise F1atbError("unexpected /ajax_etatActions answer")
    actions: dict[int, dict[str, Any]] = {}
    for grp in groups[4:]:
        f = grp.split(RS)
        if len(f) < 5 or not f[0].strip().lstrip("-").isdigit():
            continue
        state = f[2]
        if state in ("On", "Off"):
            on, opening = state == "On", (100 if state == "On" else 0)
        else:
            opening = _int(state)
            on = opening > 0
        actions[int(f[0])] = {
            "title": f[1],
            "on": on,
            "opening": opening,
            "forced": _int(f[3]),
            "hours_equivalent": round(_int(f[4]) / 100, 2),
        }
    return {"temperatures": parse_temperatures(groups[0]), "source": groups[1], "actions": actions}


def parse_esp32(text: str) -> dict[str, Any]:
    """Parse ``/ajax_dataESP32`` (``handleAjaxESP32``)."""
    groups = text.split(GS)
    f = groups[0].split(RS) + [""] * 20
    adr = f[7].split(US) + ["", "", ""]
    messages = [m for m in (groups[1].split(RS) if len(groups) > 1 else []) if m.strip()]
    return {
        "uptime_hours": _num(f[0]),
        "board": _int(f[1]),
        "rssi": _num(f[2]),
        "bssid": f[3].strip() or None,
        "channel": _num(f[4]),
        "mac": f[5].strip() or None,
        "ssid": f[6].strip() or None,
        "ip": adr[0] or None,
        "hostname": adr[1] or None,
        "free_heap": _num(f[13]),
        "min_free_heap": _num(f[14]),
        "triac_interrupts": f[15] or None,
        "sync": f[16] or None,
        "ds18b20_count": _num(f[17]),
        "messages": messages,
    }


# ── MQTT ─────────────────────────────────────────────────────────────────────
#
# With "MQTTRepet" > 0 the router publishes one JSON on ``<state prefix>/<device>_state``
# every MQTTRepet seconds, and keeps ``<state prefix>/<device>/Available`` at
# ``online`` / ``offline`` (retained, plus a last will). See ``EnvoiMQTT.ino``.

#: Sources whose JSON carries a second probe (``*_T`` keys).
SECOND_PROBE_SOURCES = frozenset({"UxIx2", "ShellyEm", "ShellyPro"})


def mqtt_topics(config: dict[str, Any]) -> tuple[str, str] | None:
    """``(state topic, availability topic)`` from a normalized configuration."""
    mqtt = config.get("mqtt") or {}
    device = mqtt.get("device_name")
    if not device:
        return None
    prefix = f"{mqtt['prefix_state']}/" if mqtt.get("prefix_state") else ""
    return f"{prefix}{device}_state", f"{prefix}{device}/Available"


def empty_live() -> dict[str, Any]:
    """Live data before the first measure arrives."""
    return {"date": None, "source": None, "tariff": None, "tempo_tomorrow": None,
            "temperatures": [None] * 4, "home": _probe([]), "second": None}


def _mqtt_probe(p: dict[str, Any], suffix: str) -> dict[str, float | None]:
    return _probe([p.get(f"PuissanceS_{suffix}"), p.get(f"PuissanceI_{suffix}"), None, None,
                   p.get(f"EnergieJour_{suffix}_Soutiree"), p.get(f"EnergieJour_{suffix}_Injectee"),
                   p.get(f"Energie_{suffix}_Soutiree"), p.get(f"Energie_{suffix}_Injectee")])


def parse_mqtt_state(payload: str | bytes, config: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    """Parse the state JSON into ``(live, actions, esp32)``, the shapes the HTTP parsers return."""
    try:
        p = json.loads(payload)
    except ValueError as err:  # e.g. a float printed as "nan" by the firmware
        raise F1atbError("unreadable MQTT state") from err
    if not isinstance(p, dict) or "PuissanceS_M" not in p:
        raise F1atbError("unexpected MQTT state")
    source = (config.get("measure") or {}).get("source")
    live = empty_live()
    live["source"] = source
    live["tariff"] = p.get("LTARF") or None
    live["tempo_tomorrow"] = p.get("RTE_Demain") or None
    live["temperatures"] = [
        None if (t := _num(p.get(f"Temperature_{c}"))) is None or t <= NO_TEMPERATURE else round(t, 1) for c in range(4)
    ]
    live["home"] = _mqtt_probe(p, "M")
    if "PuissanceS_T" in p:
        live["second"] = _mqtt_probe(p, "T")

    actions: dict[int, dict[str, Any]] = {}
    for a in config.get("actions") or []:
        i = a["index"]
        if not a["active"]:
            continue
        keys = (("Ouverture_Triac", "Actif_Triac", "Duree_Triac", "Force_Triac_OnOff") if i == 0 else
                (f"Ouverture_Relais_{i}", f"Actif_Relais_{i}", f"Duree_Relais_{i}", f"Force_OnOff_Relais_{i}"))
        if keys[0] not in p:
            continue
        opening = _int(p.get(keys[0]))
        actions[i] = {
            "title": a["title"],
            "on": bool(_int(p.get(keys[1]))) or opening > 0,
            "opening": opening,
            "forced": _int(p.get(keys[3])),
            "hours_equivalent": round(_num(p.get(keys[2]), 0), 2),
        }
    esp32 = {"uptime_hours": _num(p.get("ESP32_On"))}
    return live, {"temperatures": live["temperatures"], "source": source, "actions": actions}, esp32


# ── Configuration ────────────────────────────────────────────────────────────


def _period(p: dict[str, Any], start: int, mode: str, is_triac: bool, expert: bool) -> dict[str, Any]:
    ptype = PERIOD_TYPES.get(_int(p.get("Type")), "none")
    end = _int(p.get("Hfin"), 2400)
    out: dict[str, Any] = {
        "start": hdeci_to_hhmm(start),
        "end": hdeci_to_hhmm(end),
        "start_h": round(start / 100, 3),
        "end_h": round(end / 100, 3),
        "type": ptype,
    }
    vmin, vmax = _int(p.get("Vmin")), _int(p.get("Vmax"))
    if ptype == "on":
        out["on_opening"] = _int(p.get("ONouvre"), 100)
    elif ptype == "route":
        if mode == "on_off" and not is_triac:
            out["on_below_w"] = vmin
            out["off_above_w"] = max(vmin, vmax)
        else:
            out["threshold_w"] = vmin
            out["max_opening"] = min(100, max(0, vmax))

    conditions: dict[str, Any] = {}
    if expert:
        channel = _int(p.get("CanalTemp"), -1)
        if channel >= 0:
            temp: dict[str, Any] = {"channel": channel}
            tsup, tinf = _int(p.get("Tsup"), 1600), _int(p.get("Tinf"), 1600)
            if -500 <= tsup <= 1500:
                temp["min"] = tsup / 10
            if -500 <= tinf <= 1500:
                temp["max"] = tinf / 10
            if len(temp) > 1:
                conditions["temperature"] = temp
        sel = _int(p.get("SelAct"), 255)
        if sel != 255:
            act: dict[str, Any] = {"action": sel}
            if _int(p.get("Hmin")) > 0:
                act["hours_min"] = hdeci_to_hhmm(p["Hmin"])
            if _int(p.get("Hmax")) > 0:
                act["hours_max"] = hdeci_to_hhmm(p["Hmax"])
            if _int(p.get("Ooff")) > 0:
                act["off_below"] = _int(p["Ooff"])
            if _int(p.get("O_on")) > 0:
                act["on_above"] = _int(p["O_on"])
            if len(act) > 1:
                conditions["action"] = act
    tariff = _int(p.get("Tarif"), 31)
    if tariff != 31:
        conditions["tariffs"] = [name for bit, name in TARIFFS if tariff & bit]
    if conditions:
        out["conditions"] = conditions
    return out


def _action(a: dict[str, Any], index: int, expert: bool) -> dict[str, Any]:
    is_triac = index == 0
    code = _int(a.get("Actif"))
    mode = (TRIAC_MODES if is_triac else RELAY_MODES).get(code, "inactive")
    host = (a.get("Host") or "").strip()
    order_on = (a.get("OrdreOn") or "").strip()
    out: dict[str, Any] = {
        "index": index,
        "title": a.get("Titre") or f"Action {index}",
        "active": code > 0,
        "mode": mode,
        "kind": "triac" if is_triac else "relay",
        # The triac action only exists with a triac wired (pTriac); the router's own pages hide it otherwise.
        "present": True,
        "output": None,
        "repeat_s": _int(a.get("Repet")),
        "delay_s": _int(a.get("Tempo")),
        "pid": {"kp": _int(a.get("Kp")), "ki": _int(a.get("Ki")), "kd": _int(a.get("Kd")),
                "enabled": bool(_int(a.get("PID")))},
        "force_opening": _int(a.get("ForceOuvre"), 100),
    }
    if not is_triac:
        if "|" in order_on:  # local GPIO: "pin|level when on"
            pin, level = order_on.split("|", 1)
            out["output"] = {"type": "gpio", "gpio": _int(pin), "on_level": _int(level)}
        elif host:
            out["output"] = {"type": "remote", "host": host, "port": _int(a.get("Port"), 80),
                             "order_on": order_on, "order_off": (a.get("OrdreOff") or "").strip()}
        out["kind"] = "pwm" if mode == "pwm" else ("remote" if out["output"] and out["output"]["type"] == "remote" else "relay")

    periods, start = [], 0
    raw_periods = a.get("Periodes") or a.get("Périodes") or []
    for p in raw_periods[: _int(a.get("NbPeriode"), len(raw_periods))]:
        item = _period(p, start, mode, is_triac, expert)
        periods.append(item)
        start = _int(p.get("Hfin"), 2400)
    out["periods"] = periods
    return out


def normalize_config(raw: dict[str, Any]) -> dict[str, Any]:
    """Turn ``parametres.json`` into a display-ready, secret-free configuration."""
    expert = _int(raw.get("ModePara")) == 1
    board = _int(raw.get("ESP32_Type"))
    source = str(raw.get("Source") or "NotDef")
    temperatures = []
    for c in range(4):
        src = TEMP_SOURCES.get(str(raw.get(f"Source_Temp{c}") or "tempNo"))
        if src is None:
            continue
        temperatures.append({
            "channel": c,
            "name": raw.get(f"nomTemperature{c}") or f"Température {c}",
            "source": src,
            "offset": _num(raw.get(f"offsetTemp{c}"), 0),
            "mqtt_topic": (raw.get(f"TopicT{c}") or None) if src == "mqtt" else None,
            # refTempIP is the index of a partner router in RMS_IP1..7, not an address.
            "external_ip": ip_to_str(raw.get(f"RMS_IP{_int(raw.get(f'refTempIP{c}'))}")) if src == "external" else None,
        })
    mqtt_on = _int(raw.get("MQTTRepet")) > 0
    dhcp = bool(_int(raw.get("dhcpOn")))
    actions = [_action(a, i, expert) for i, a in enumerate(raw.get("Actions") or [])]
    if actions and not _int(raw.get("pTriac")):
        actions[0]["present"] = False
    return {
        "router": {
            "type": "F1ATB",
            "name": raw.get("nomRouteur") or "Routeur F1ATB",
            "version": format_version(raw.get("VersionStocke")),
            "hostname": raw.get("hostname") or None,
            "board": ESP32_BOARDS.get(board, f"Type {board}"),
            "board_id": board,
            "expert_mode": expert,
        },
        "measure": {
            "source": source,
            "source_label": SOURCES.get(source, source),
            "external_ip": ip_to_str(raw.get("RMSextIP")) if source == "Ext" else None,
            # Names given in the router (Paramètres): "nomSondeMobile" is the home's input,
            # "nomSondeFixe" the second probe (UxIx2, Shelly with two clamps).
            "house_name": raw.get("nomSondeMobile") or None,
            "second_name": raw.get("nomSondeFixe") or None,
            "reactivity": _int(raw.get("ReacCACSI"), 1),
            "mqtt_topic": (raw.get("TopicP") or None) if source == "Pmqtt" else None,
            "enphase_serial": (raw.get("EnphaseSerial") or None) if source == "Enphase" else None,
            "tempo_rte": bool(_int(raw.get("TempoRTEon"))),
        },
        "network": {
            "mode": NETWORK_MODES.get(_int(raw.get("ModeReseau")), "internet"),
            "ssid": raw.get("ssid") or None,
            "dhcp": dhcp,
            "ip": None if dhcp else ip_to_str(raw.get("IP_Fixe")),
            "gateway": None if dhcp else ip_to_str(raw.get("Gateway")),
            "mask": None if dhcp else ip_to_str(raw.get("masque")),
            "dns": None if dhcp else ip_to_str(raw.get("dns")),
            "wifi_sleep": bool(_int(raw.get("WifiSleep"))),
            "partners": [ip for i in range(1, 8) if (ip := ip_to_str(raw.get(f"RMS_IP{i}")))],
        },
        "clock": {
            "mode": CLOCK_MODES.get(_int(raw.get("Horloge")), "internet"),
            "ntp_server": raw.get("ntpServer") or None,
        },
        "mqtt": {
            "enabled": mqtt_on,
            "broker": ip_to_str(raw.get("MQTTIP")) if mqtt_on else None,
            "port": _int(raw.get("MQTTPort"), 1883) if mqtt_on else None,
            "interval_s": _int(raw.get("MQTTRepet")),
            "prefix": raw.get("MQTTPrefix") or None,
            "prefix_state": raw.get("MQTTPrefixEtat") or None,
            "device_name": raw.get("MQTTdeviceName") or None,
            "subscribe": bool(_int(raw.get("subMQTT"))),
        },
        "hardware": {
            "triac": TRIAC_PINS.get(_int(raw.get("pTriac"))),
            "uxi": UXI_PINS.get(_int(raw.get("pUxI"))),
            "serial": SERIAL_PINS.get(_int(raw.get("pSerial"))),
            "display": LED_DISPLAYS.get(_int(raw.get("LEDgroupe"))),
            "ds18b20": DS18B20_PINS.get(_int(raw.get("pTemp"))),
            "pwm_hz": _int(raw.get("Fpwm"), 500),
        },
        "temperatures": temperatures,
        "actions": actions,
    }


def redact(raw: dict[str, Any]) -> dict[str, Any]:
    """A copy of ``parametres.json`` without the secrets (for diagnostics)."""
    return {k: ("**REDACTED**" if k in SECRET_KEYS else v) for k, v in raw.items()}


# ── Client ───────────────────────────────────────────────────────────────────


@dataclass
class F1atbSnapshot:
    """One poll of the router."""

    live: dict[str, Any]
    actions: dict[str, Any]
    esp32: dict[str, Any] = field(default_factory=dict)


class F1atbClient:
    """Async client for the local HTTP API of an F1ATB router."""

    def __init__(self, session: aiohttp.ClientSession, host: str, port: int = 80, timeout: float = 10) -> None:
        self._session = session
        self._base = f"http://{host}:{port}" if port != 80 else f"http://{host}"
        self._timeout = aiohttp.ClientTimeout(total=timeout)
        # The ESP32 web server handles one request at a time: never send two at once.
        self._lock = asyncio.Lock()
        # One configuration change at a time (read, write, check back).
        self._write_lock = asyncio.Lock()

    @property
    def base_url(self) -> str:
        return self._base

    async def _get(self, path: str) -> str:
        async with self._lock:
            try:
                async with self._session.get(f"{self._base}{path}", timeout=self._timeout) as resp:
                    if resp.status != 200:
                        raise F1atbError(f"{path}: HTTP {resp.status}")
                    raw = await resp.read()
            except (aiohttp.ClientError, TimeoutError) as err:
                raise F1atbError(f"{path}: {err}") from err
        return raw.decode("utf-8", errors="replace")

    async def _post_json(self, path: str, body: str) -> str:
        async with self._lock:
            try:
                async with self._session.post(f"{self._base}{path}", data=body.encode("utf-8"),
                                              headers={"Content-Type": "application/json"},
                                              timeout=self._timeout) as resp:
                    if resp.status != 200:
                        raise F1atbError(f"{path}: HTTP {resp.status}")
                    raw = await resp.read()
            except (aiohttp.ClientError, TimeoutError) as err:
                # Never put the body in the message: it holds the router's passwords.
                raise F1atbError(f"{path}: {type(err).__name__}") from err
        return raw.decode("utf-8", errors="replace")

    async def force_action(self, index: int, minutes: int) -> None:
        """Force an action on (> 0) or off (< 0) for ``minutes``, 0 = back to automatic (``/ForceAction``)."""
        await self._get(f"/ForceAction?NumAction={int(index)}&Force={int(minutes)}")

    async def write_actions(self, build: Any) -> list[dict[str, Any]]:
        """Replace the router's actions, keeping every other parameter as it is now.

        ``build(raw)`` returns the new ``Actions`` array from the current ``parametres.json``.
        As the router's Actions page does, the whole configuration is POSTed to ``/ParaNew``
        (the router rewrites all its parameters from it, Wi-Fi included): it is read again
        right before, so nothing but the actions changes, and read back after to check.
        The passwords it holds stay in this function. Returns the previous ``Actions``.
        """
        from .f1atb_write import same_actions  # f1atb_write imports this module: import here

        async with self._write_lock:
            raw = await self.raw_config()
            for key in ("ssid", "password", "Source", "VersionStocke"):
                if key not in raw:  # never write back a truncated configuration
                    raise F1atbError(f"/ParaFixe: '{key}' missing, nothing written")
            previous = raw.get("Actions") or []
            actions = build(raw)
            new = {**raw, "Actions": actions, "NbActions": len(actions)}
            answer = await self._post_json("/ParaNew", json.dumps(new, ensure_ascii=False, separators=(",", ":")))
            if "ok" not in answer:
                raise F1atbError("/ParaNew: unexpected answer")
            stored = (await self.raw_config()).get("Actions") or []
            if not same_actions(actions, stored):
                raise F1atbError("the router did not save the actions as sent")
            return previous

    async def raw_config(self) -> dict[str, Any]:
        text = await self._get("/ParaFixe")
        try:
            conf = json.loads(text)
        except ValueError as err:
            raise F1atbUnsupported("/ParaFixe is not JSON") from err
        if not isinstance(conf, dict) or conf.get("Routeur") != "F1ATB":
            raise F1atbUnsupported("not an F1ATB router")
        return conf

    async def config(self) -> tuple[dict[str, Any], dict[str, Any]]:
        """``(normalized, redacted raw)`` configuration."""
        raw = await self.raw_config()
        return normalize_config(raw), redact(raw)

    async def poll(self, with_esp32: bool = False) -> F1atbSnapshot:
        live = parse_ajax_data(await self._get("/ajax_data"))
        actions = parse_etat_actions(await self._get("/ajax_etatActions"))
        esp32 = parse_esp32(await self._get("/ajax_dataESP32")) if with_esp32 else {}
        return F1atbSnapshot(live=live, actions=actions, esp32=esp32)

    async def identify(self) -> dict[str, Any]:
        """Check the device and return what the config flow needs."""
        raw = await self.raw_config()
        version = format_version(raw.get("VersionStocke"))
        major = _int((version or "0").split(".")[0])
        if major < SUPPORTED_MAJOR:
            raise F1atbUnsupported(f"firmware {version} not supported (17.x or later needed)")
        esp = parse_esp32(await self._get("/ajax_dataESP32"))
        return {
            "name": raw.get("nomRouteur") or "Routeur F1ATB",
            "version": version,
            "mac": esp.get("mac"),
            "hostname": raw.get("hostname") or esp.get("hostname"),
            "mqtt_enabled": _int(raw.get("MQTTRepet")) > 0,
        }
