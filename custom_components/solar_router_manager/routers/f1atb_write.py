"""F1ATB: changing the actions — validation, conversion to ``parametres.json``, MQTT orders.

Pure module (no Home Assistant import). The editable model of an action is the shape
:func:`f1atb.normalize_config` returns (``title``, ``mode``, ``output``, ``periods``…): the
panel edits what it displays and sends it back; :func:`actions_to_raw` turns it into the
firmware's ``Actions`` array, keeping the fields the model does not cover.

Two ways to change a router, as in its own web pages:

* the whole configuration, POSTed to ``/ParaNew`` (``handleParaNew``): the only way to
  add, remove or reshape actions;
* orders: forcing (``/ForceAction`` over HTTP, ``tOnOff`` over MQTT), and over MQTT the
  mode and the thresholds of a period (``callback`` of ``EnvoiMQTT.ino``, enabled by
  "subMQTT" on the router, topic ``<device name>/<action title>``).
"""

from __future__ import annotations

import copy
import json
import math
import re
from typing import Any

from .f1atb import RELAY_MODES, TARIFFS, TRIAC_MODES

MAX_ACTIONS = 10  # LES_ACTIONS_LENGTH
MAX_PERIODS = 8  # Action::Type[8]
NO_TEMP = 1600  # Tinf/Tsup outside -500..1500: condition not used
NO_ACTION = 255  # SelAct: condition not used
ALL_TARIFFS = 31
MAX_FORCE_MINUTES = 24 * 60

# GPIOs offered for relays, per board (handlePinsActionsJS); 0 and -1 are the UI's "none"/"remote".
GPIO_PINS: dict[int, list[int]] = {
    1: [4, 5, 13, 14, 16, 17, 21, 22, 23, 25, 26, 27],
    2: [4, 5, 13, 14, 16, 17, 18, 19, 21, 22, 25, 26, 27, 32, 33],
    3: [4, 5, 13, 14, 16, 17, 18, 19, 21, 22, 25, 26, 27, 32, 33],
    4: [5, 18, 19, 22, 23, 27],
    5: [5, 18, 19, 22, 23, 27],
    6: [5, 18, 19, 21, 22, 23],
    7: [5, 18, 19, 21, 22, 23],
    8: [5, 18, 19, 21, 22, 23],
    9: [4, 5, 16, 17, 18, 19, 21, 22, 23],
    101: [4, 5, 16, 17, 18, 19, 21, 22, 23],
    10: [5, 12, 14, 17, 32, 33],
}

_MODE_CODES = {
    True: {v: k for k, v in TRIAC_MODES.items()},
    False: {v: k for k, v in RELAY_MODES.items()},
}
# "Mode" values understood by the MQTT callback.
MQTT_MODE_NAMES = {"inactive": "Inactif", "phase": "Decoupe", "on_off": "OnOff", "multi": "Multi",
                   "burst": "Train", "pwm": "PWM", "half": "Demi"}
_PERIOD_CODES = {"none": 0, "off": 1, "on": 2}
_TARIFF_BITS = {name: bit for bit, name in TARIFFS}
_HHMM = re.compile(r"^(\d{1,2}):(\d{2})$")


class F1atbInvalid(ValueError):
    """An edited action the router would not accept; ``code`` is translated by the panel."""

    def __init__(self, code: str, action: int | None = None, period: int | None = None, **detail: Any) -> None:
        super().__init__(code)
        self.code = code
        self.context = {"action": action, "period": period, **detail}


def gpio_pins(board: int) -> list[int]:
    return GPIO_PINS.get(board, [])


def hhmm_to_hdeci(value: Any) -> int:
    """``"06:30"`` → 650 (``Hmn2Hdeci`` of the router's pages)."""
    m = _HHMM.match(str(value or "").strip())
    if not m:
        raise ValueError(value)
    h, mn = int(m.group(1)), int(m.group(2))
    if mn > 59 or h > 24 or (h == 24 and mn):
        raise ValueError(value)
    return max(0, min(2400, math.floor(100 * h + 0.4 + 100 * mn / 60)))


def default_raw_action(index: int, title: str) -> dict[str, Any]:
    """A new action, as ``CreerAction`` of the router's Actions page makes it."""
    return {
        "Action": index, "Actif": 0, "Titre": title, "Host": "", "Port": 80, "OrdreOn": "", "OrdreOff": "",
        "Repet": 240, "Tempo": 0, "Kp": 10, "Ki": 10, "Kd": 10, "PID": 0, "ForceOuvre": 100,
        "NbPeriode": 1, "Periodes": [_raw_period(0, 4 if index == 0 else 3)],
    }


def _raw_period(i: int, ptype: int, hfin: int = 2400) -> dict[str, Any]:
    return {"Periode": i, "Type": ptype, "Hfin": hfin, "Vmin": 0, "Vmax": 100, "ONouvre": 100,
            "Tinf": NO_TEMP, "Tsup": NO_TEMP, "Hmin": 0, "Hmax": 0, "CanalTemp": -1,
            "SelAct": NO_ACTION, "Ooff": 0, "O_on": 0, "Tarif": ALL_TARIFFS}


def _int_in(value: Any, low: int, high: int, code: str, a: int, p: int | None = None, field: str = "") -> int:
    try:
        f = float(value)
    except (TypeError, ValueError):
        raise F1atbInvalid(code, a, p, field=field, min=low, max=high) from None
    if not math.isfinite(f) or f != int(f) or not low <= f <= high:
        raise F1atbInvalid(code, a, p, field=field, min=low, max=high)
    return int(f)


def _hdeci(value: Any, a: int, p: int, field: str) -> int:
    try:
        return hhmm_to_hdeci(value)
    except ValueError:
        raise F1atbInvalid("time_invalid", a, p, field=field) from None


# ── Validation + conversion ──────────────────────────────────────────────────


def actions_to_raw(edits: list[dict[str, Any]], raw: dict[str, Any]) -> list[dict[str, Any]]:
    """Validate the edited actions and build the new ``Actions`` array of ``parametres.json``.

    ``edits`` is the whole ordered list (position = new number); ``index`` is the number the
    action had before (``None`` for a new one), so that fields the model does not cover are
    kept and conditions on another action follow it when numbers shift. A condition on a
    removed action is dropped.
    """
    if not 1 <= len(edits) <= MAX_ACTIONS:
        raise F1atbInvalid("actions_count", max=MAX_ACTIONS)
    if edits[0].get("index") != 0:
        raise F1atbInvalid("triac_first")
    old = {i: a for i, a in enumerate(raw.get("Actions") or [])}
    renumber = {e["index"]: pos for pos, e in enumerate(edits) if e.get("index") is not None}
    expert = int(raw.get("ModePara") or 0) == 1
    pins = gpio_pins(int(raw.get("ESP32_Type") or 0))
    channels = {c for c in range(4) if (raw.get(f"Source_Temp{c}") or "tempNo") != "tempNo"}

    titles: set[str] = set()
    used_pins: dict[int, int] = {}
    out: list[dict[str, Any]] = []
    for pos, e in enumerate(edits):
        is_triac = pos == 0
        if not is_triac and e.get("index") == 0:
            raise F1atbInvalid("triac_first")
        base = copy.deepcopy(old[e["index"]]) if e.get("index") in old else default_raw_action(pos, "")
        title = str(e.get("title") or "").strip()
        if not title:
            raise F1atbInvalid("title_required", pos)
        if len(title) > 40:
            raise F1atbInvalid("title_too_long", pos, max=40)
        if title.casefold() in titles:
            raise F1atbInvalid("title_duplicate", pos)
        titles.add(title.casefold())
        mode = e.get("mode")
        if mode not in _MODE_CODES[is_triac]:
            raise F1atbInvalid("mode_invalid", pos)

        a = base
        a.update({
            "Action": pos,
            "Actif": _MODE_CODES[is_triac][mode],
            "Titre": title,
            "Repet": _int_in(e.get("repeat_s", a.get("Repet", 240)), 0, 100000, "value_range", pos, field="repeat_s"),
            "Tempo": _int_in(e.get("delay_s", a.get("Tempo", 0)), 0, 100000, "value_range", pos, field="delay_s"),
            "ForceOuvre": _int_in(e.get("force_opening", a.get("ForceOuvre", 100)), 0, 100, "value_range", pos,
                                  field="force_opening"),
        })
        pid = e.get("pid") or {}
        for key, field in (("Kp", "kp"), ("Ki", "ki"), ("Kd", "kd")):
            a[key] = _int_in(pid.get(field, a.get(key, 10)), 0, 100, "value_range", pos, field=field)
        a["PID"] = 1 if pid.get("enabled", bool(a.get("PID"))) else 0

        if not is_triac:
            output = e.get("output") or {}
            if output.get("type") == "gpio":
                gpio = _int_in(output.get("gpio"), 0, 39, "gpio_invalid", pos)
                if gpio not in pins:
                    raise F1atbInvalid("gpio_invalid", pos, gpio=gpio)
                if gpio in used_pins:
                    raise F1atbInvalid("gpio_duplicate", pos, gpio=gpio, other=used_pins[gpio])
                used_pins[gpio] = pos
                a["OrdreOn"] = f"{gpio}|{1 if output.get('on_level', 1) else 0}"
                a["Host"] = ""
                a["OrdreOff"] = ""
            elif output.get("type") == "remote":
                host = str(output.get("host") or "").strip()
                if not host or any(c in host for c in " /|"):
                    raise F1atbInvalid("host_required", pos)
                a["Host"] = host
                a["Port"] = _int_in(output.get("port", 80), 1, 65535, "value_range", pos, field="port")
                a["OrdreOn"] = str(output.get("order_on") or "").strip()
                a["OrdreOff"] = str(output.get("order_off") or "").strip()
                if "|" in a["OrdreOn"]:  # would be read as a GPIO by the firmware
                    raise F1atbInvalid("order_invalid", pos)
            elif mode != "inactive":
                raise F1atbInvalid("output_required", pos)
            # An inactive relay with no output is kept as it is (the router's page would drop it).

        periods = e.get("periods") or []
        if not 1 <= len(periods) <= MAX_PERIODS:
            raise F1atbInvalid("periods_count", pos, max=MAX_PERIODS)
        raw_periods, last = [], 0
        for i, p in enumerate(periods):
            end = 2400 if i == len(periods) - 1 else _hdeci(p.get("end"), pos, i, "end")
            if end <= last:
                raise F1atbInvalid("period_order", pos, i)
            last = end
            ptype = p.get("type")
            if ptype == "route":
                code = 4 if is_triac else 3
            elif ptype in _PERIOD_CODES:
                code = _PERIOD_CODES[ptype]
            else:
                raise F1atbInvalid("period_type", pos, i)
            rp = _raw_period(i, code, end)
            if ptype == "on":
                rp["ONouvre"] = _int_in(p.get("on_opening", 100), 0, 100, "value_range", pos, i, "on_opening")
            elif ptype == "route":
                if mode == "on_off":
                    rp["Vmin"] = _int_in(p.get("on_below_w"), -32000, 32000, "value_range", pos, i, "on_below_w")
                    rp["Vmax"] = _int_in(p.get("off_above_w"), -32000, 32000, "value_range", pos, i, "off_above_w")
                    if rp["Vmax"] < rp["Vmin"]:
                        raise F1atbInvalid("thresholds_order", pos, i)
                else:
                    rp["Vmin"] = _int_in(p.get("threshold_w", 0), -32000, 32000, "value_range", pos, i, "threshold_w")
                    rp["Vmax"] = _int_in(p.get("max_opening", 100), 0, 100, "value_range", pos, i, "max_opening")
            _conditions(rp, p.get("conditions") or {}, pos, i, expert, channels, renumber, len(edits))
            raw_periods.append(rp)
        a["Periodes"] = raw_periods
        a["NbPeriode"] = len(raw_periods)
        a.pop("Périodes", None)  # old files: the firmware reads "Périodes" first
        out.append(a)
    return out


def _conditions(rp: dict[str, Any], c: dict[str, Any], a: int, i: int, expert: bool, channels: set[int],
                renumber: dict[int, int], count: int) -> None:
    temp = c.get("temperature")
    if temp and expert:
        channel = _int_in(temp.get("channel"), 0, 3, "condition_temperature", a, i)
        if channel not in channels:
            raise F1atbInvalid("condition_temperature", a, i)
        rp["CanalTemp"] = channel
        # Tsup is the "T ≥" bound, Tinf the "T ≤" one, both in tenths of a degree.
        if temp.get("min") is not None:
            rp["Tsup"] = _tenths(temp["min"], a, i, "t_min")
        if temp.get("max") is not None:
            rp["Tinf"] = _tenths(temp["max"], a, i, "t_max")
        if rp["Tsup"] == NO_TEMP and rp["Tinf"] == NO_TEMP:
            rp["CanalTemp"] = -1
    act = c.get("action")
    if act and expert and act.get("action") is not None:
        target = renumber.get(int(act["action"]))
        if target is not None:  # else the action it watched was removed: condition dropped
            if target == a or not 0 <= target < count:
                raise F1atbInvalid("condition_action", a, i)
            rp["SelAct"] = target
            if act.get("hours_min"):
                rp["Hmin"] = _hdeci(act["hours_min"], a, i, "hours_min")
            if act.get("hours_max"):
                rp["Hmax"] = _hdeci(act["hours_max"], a, i, "hours_max")
            rp["Ooff"] = _int_in(act.get("off_below") or 0, 0, 100, "value_range", a, i, "off_below")
            rp["O_on"] = _int_in(act.get("on_above") or 0, 0, 100, "value_range", a, i, "on_above")
    tariffs = c.get("tariffs")
    if tariffs is not None:
        bits = 0
        for name in tariffs:
            if name not in _TARIFF_BITS:
                raise F1atbInvalid("tariffs_invalid", a, i)
            bits |= _TARIFF_BITS[name]
        if not bits:
            raise F1atbInvalid("tariffs_empty", a, i)
        rp["Tarif"] = bits


def _tenths(value: Any, a: int, i: int, field: str) -> int:
    try:
        tenths = round(float(value) * 10)
    except (TypeError, ValueError):
        raise F1atbInvalid("value_range", a, i, field=field, min=-50, max=150) from None
    return _int_in(tenths, -500, 1500, "value_range", a, i, field)


def same_actions(sent: list[dict[str, Any]], stored: list[dict[str, Any]]) -> bool:
    """What the router saved matches what was sent (fields it may not rewrite)."""
    if len(sent) != len(stored):
        return False
    for a, b in zip(sent, stored, strict=True):
        if (a.get("Titre"), a.get("Actif"), a.get("NbPeriode")) != (b.get("Titre"), b.get("Actif"), b.get("NbPeriode")):
            return False
        pa = a.get("Periodes") or []
        pb = b.get("Periodes") or b.get("Périodes") or []
        if [(p.get("Type"), p.get("Hfin"), p.get("Vmin"), p.get("Vmax")) for p in pa] != \
           [(p.get("Type"), p.get("Hfin"), p.get("Vmin"), p.get("Vmax")) for p in pb]:
            return False
    return True


def change_action(raw_actions: list[dict[str, Any]], index: int, *, mode: str | None = None,
                  period: int | None = None, values: dict[str, int] | None = None) -> list[dict[str, Any]]:
    """A copy of ``Actions`` with one action's mode or one period's thresholds changed (HTTP path of the orders)."""
    if not 0 <= index < len(raw_actions):
        raise F1atbInvalid("action_unknown", index)
    actions = copy.deepcopy(raw_actions)
    a = actions[index]
    is_triac = index == 0
    if mode is not None:
        if mode not in _MODE_CODES[is_triac]:
            raise F1atbInvalid("mode_invalid", index)
        a["Actif"] = _MODE_CODES[is_triac][mode]
    if period is not None:
        periods = a.get("Periodes") or a.get("Périodes") or []
        if not 0 <= period < len(periods):
            raise F1atbInvalid("period_unknown", index, period)
        _apply_thresholds(periods[period], values or {}, index, period)
    return actions


def _apply_thresholds(p: dict[str, Any], values: dict[str, Any], a: int, i: int) -> None:
    if "threshold_w" in values or "on_below_w" in values:
        p["Vmin"] = _int_in(values.get("threshold_w", values.get("on_below_w")), -32000, 32000, "value_range", a, i)
    if "off_above_w" in values:
        p["Vmax"] = _int_in(values["off_above_w"], -32000, 32000, "value_range", a, i)
    if "max_opening" in values:
        p["Vmax"] = _int_in(values["max_opening"], 0, 100, "value_range", a, i)


# ── MQTT orders ──────────────────────────────────────────────────────────────


def mqtt_changes(old: list[dict[str, Any]], new: list[dict[str, Any]]) -> list[tuple[int, dict[str, Any]]] | None:
    """The MQTT orders that turn ``old`` into ``new``, or ``None`` when MQTT cannot carry the change.

    MQTT carries an action's mode and the thresholds (Vmin/Vmax) of its periods; anything else
    (titles, times, outputs, conditions, added or removed actions) needs the HTTP write.
    """
    if len(old) != len(new):
        return None
    orders: list[tuple[int, dict[str, Any]]] = []
    for i, (a, b) in enumerate(zip(old, new, strict=True)):
        pa, pb = a.get("Periodes") or a.get("Périodes") or [], b.get("Periodes") or []
        rest = lambda d: {k: v for k, v in d.items() if k not in ("Actif", "Periodes", "Périodes")}
        bounds = lambda p: {k: v for k, v in p.items() if k not in ("Vmin", "Vmax")}
        if rest(a) != rest(b) or len(pa) != len(pb) or any(bounds(x) != bounds(y) for x, y in zip(pa, pb, strict=True)):
            return None
        modes = TRIAC_MODES if i == 0 else RELAY_MODES
        if a.get("Actif") != b.get("Actif"):
            orders.append((i, {"mode": modes.get(b["Actif"], "inactive")}))
        on_off = modes.get(b.get("Actif")) == "on_off"
        for j, (x, y) in enumerate(zip(pa, pb, strict=True)):
            if (x.get("Vmin"), x.get("Vmax")) != (y.get("Vmin"), y.get("Vmax")):
                values = ({"on_below_w": y["Vmin"], "off_above_w": y["Vmax"]} if on_off
                          else {"threshold_w": y["Vmin"], "max_opening": y["Vmax"]})
                orders.append((i, {"period": j, "values": values}))
    return orders



def mqtt_command_topic(config: dict[str, Any], index: int) -> str | None:
    """``<device name>/<action title>``, or ``None`` when the router does not listen (no "subMQTT")."""
    mqtt = config.get("mqtt") or {}
    device = mqtt.get("device_name")
    actions = config.get("actions") or []
    if not (mqtt.get("subscribe") and device and 0 <= index < len(actions)):
        return None
    title = actions[index]["title"]
    topic = f"{device}/{title}"
    # Not usable as a topic, or longer than the firmware's TopicAct[60] buffer.
    if any(c in title for c in "+#/") or len(topic.encode()) >= 60:
        return None
    return topic


def mqtt_payload(*, minutes: int | None = None, mode: str | None = None, period: int | None = None,
                 values: dict[str, int] | None = None) -> str:
    """Compact JSON: the firmware looks for ``"key":`` with no space."""
    msg: dict[str, Any] = {}
    if minutes is not None:
        msg["tOnOff"] = int(minutes)
    if mode is not None:
        msg["Mode"] = MQTT_MODE_NAMES[mode]
    if period is not None:
        msg["Periode"] = int(period)
        values = values or {}
        if "threshold_w" in values or "on_below_w" in values:
            msg["SeuilOn"] = int(values.get("threshold_w", values.get("on_below_w")))
        if "off_above_w" in values:
            msg["SeuilOff"] = int(values["off_above_w"])
        if "max_opening" in values:
            msg["OuvreMax"] = int(values["max_opening"])
    return json.dumps(msg, separators=(",", ":"))
