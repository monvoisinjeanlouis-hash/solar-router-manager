"""Rules: change an action's mode or thresholds while Home Assistant conditions hold, then put them back.

A rule is a config subentry of the router. It starts when its conditions are met, and ends when
its end conditions are met (or, without end conditions, as soon as its conditions are no longer
met). While at least one rule changes an action, the action's own settings (mode, thresholds of
every period) are kept aside; when the last rule on it ends they are put back, unless that rule
says to keep its change.

The router is only written when a rule starts or ends (or a failed write is retried): a manual
change made while a rule is active is kept until that rule ends.
"""

from __future__ import annotations

import asyncio
import copy
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

import voluptuous as vol
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import condition
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .routers.f1atb import F1atbError
from .routers.f1atb_write import change_action

_LOGGER = logging.getLogger(__name__)

SUBENTRY_RULE = "rule"
CONF_NAME = "name"
CONF_ACTION = "action"
CONF_CONDITIONS = "conditions"
CONF_END_CONDITIONS = "end_conditions"
CONF_ACTION_MODE = "action_mode"
CONF_PERIOD = "period"
CONF_RESTORE = "restore"
VALUE_KEYS = ("threshold_w", "max_opening", "off_above_w")

#: Time conditions (and templates on time) change without any state change: check every minute.
CHECK_INTERVAL = timedelta(minutes=1)


def rule_change(data: dict[str, Any]) -> dict[str, Any]:
    """The change a rule makes, as ``change_action`` takes it (period counted from 0)."""
    change: dict[str, Any] = {}
    if data.get(CONF_ACTION_MODE):
        change["mode"] = data[CONF_ACTION_MODE]
    if data.get(CONF_PERIOD):
        change["period"] = int(data[CONF_PERIOD]) - 1
        change["values"] = {k: int(data[k]) for k in VALUE_KEYS if data.get(k) is not None}
    return change


def find_action(raw_actions: list[dict[str, Any]], wanted: str) -> int | None:
    """The index of an action from its title (or its number)."""
    wanted = str(wanted).strip()
    for i, a in enumerate(raw_actions):
        if wanted.casefold() == str(a.get("Titre") or "").casefold():
            return i
    return int(wanted) if wanted.isdigit() and int(wanted) < len(raw_actions) else None


def _settings(raw_action: dict[str, Any]) -> dict[str, Any]:
    """What a rule may change in an action: its mode and the thresholds of its periods."""
    periods = raw_action.get("Periodes") or raw_action.get("Périodes") or []
    return {"Actif": raw_action.get("Actif"), "periods": [[p.get("Vmin"), p.get("Vmax")] for p in periods]}


def _put_settings(raw_action: dict[str, Any], settings: dict[str, Any]) -> None:
    raw_action["Actif"] = settings["Actif"]
    periods = raw_action.get("Periodes") or raw_action.get("Périodes") or []
    for p, (vmin, vmax) in zip(periods, settings["periods"], strict=False):
        p["Vmin"], p["Vmax"] = vmin, vmax


@dataclass
class Rule:
    rule_id: str
    name: str
    action: str
    change: dict[str, Any]
    restore: bool
    start: Any
    end: Any | None
    entities: set[str]

    def unload(self) -> None:
        for checker in (self.start, self.end):
            if checker is not None and hasattr(checker, "async_unload"):
                checker.async_unload()


async def _checker(hass: HomeAssistant, configs: list[dict[str, Any]], name: str) -> Any:
    configs = await condition.async_validate_conditions_config(hass, configs)
    return await condition.async_conditions_from_config(hass, configs, _LOGGER, name)


def _check(hass: HomeAssistant, checker: Any) -> bool:
    # ConditionsChecker since 2025.x; a plain ``check(hass, variables)`` function before.
    if hasattr(checker, "async_check"):
        return checker.async_check() is True
    return checker(hass) is True


async def async_validate_conditions(hass: HomeAssistant, configs: list[dict[str, Any]]) -> None:
    """Raise ``HomeAssistantError`` (or ``vol.Invalid``) when the conditions cannot be used."""
    checker = await _checker(hass, configs, "validation")
    if hasattr(checker, "async_unload"):
        checker.async_unload()


def clean_rule(data: dict[str, Any]) -> dict[str, Any]:
    """A rule's fields without the empty ones."""
    return {k: v for k, v in data.items() if v not in (None, "", [])}


async def async_validate_rule(hass: HomeAssistant, data: dict[str, Any],
                              raw_actions: list[dict[str, Any]]) -> tuple[str, str] | None:
    """``(field, error code)`` when the rule cannot be used, else ``None`` (from the flow and the panel).

    What the router would refuse (mode, period, range) raises ``F1atbInvalid``.
    """
    if not str(data.get(CONF_NAME) or "").strip():
        return CONF_NAME, "name_required"
    index = find_action(raw_actions, data.get(CONF_ACTION, ""))
    if index is None:
        return CONF_ACTION, "action_unknown"
    if not data.get(CONF_CONDITIONS):
        return CONF_CONDITIONS, "invalid_conditions"
    for key in (CONF_CONDITIONS, CONF_END_CONDITIONS):
        if key in data:
            try:
                await async_validate_conditions(hass, data[key])
            except (HomeAssistantError, vol.Invalid, TypeError, ValueError):
                return key, "invalid_conditions"
    change = rule_change(data)
    if not change:
        return "base", "nothing_to_change"
    if "period" in change and not change["values"]:
        return "base", "no_threshold"
    if "period" not in change and any(k in data for k in VALUE_KEYS):
        return CONF_PERIOD, "period_missing"
    change_action(raw_actions, index, **change)  # raises F1atbInvalid, with its context for the panel
    return None


class RuleManager:
    """The rules of one router."""

    def __init__(self, hass: HomeAssistant, coordinator: Any) -> None:
        self.hass = hass
        self.coordinator = coordinator
        entry = coordinator.config_entry
        self._store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.rules.{entry.entry_id}")
        self.rules: list[Rule] = []
        self.active: list[str] = []  # rule ids, in the order they started
        self.base: dict[str, dict[str, Any]] = {}  # action index -> its own settings, kept aside
        self.pending = False  # the last write failed: try again at the next check
        self.last_error: str | None = None
        self.errors: dict[str, str] = {}  # rule id -> why it cannot be used
        self._lock = asyncio.Lock()
        self._unsubs: list[CALLBACK_TYPE] = []

    async def async_start(self) -> None:
        stored = await self._store.async_load() or {}
        self.active = list(stored.get("active") or [])
        self.base = dict(stored.get("base") or {})
        self.pending = bool(stored.get("pending"))
        entry = self.coordinator.config_entry
        for sub in entry.subentries.values():
            if sub.subentry_type != SUBENTRY_RULE:
                continue
            try:
                self.rules.append(await self._build(sub.subentry_id, sub.title, dict(sub.data)))
            except (HomeAssistantError, vol.Invalid, ValueError) as err:
                self.errors[sub.subentry_id] = str(err)
                _LOGGER.error("Rule '%s' of %s cannot be used: %s", sub.title, entry.title, err)
        entities = set().union(*(r.entities for r in self.rules)) if self.rules else set()
        if entities:
            self._unsubs.append(async_track_state_change_event(self.hass, sorted(entities), self._on_state))
        if self.rules or self.active or self.base:
            self._unsubs.append(async_track_time_interval(self.hass, self._on_tick, CHECK_INTERVAL,
                                                          cancel_on_shutdown=True))
        await self.async_check()

    async def _build(self, rule_id: str, name: str, data: dict[str, Any]) -> Rule:
        start = await _checker(self.hass, data[CONF_CONDITIONS], f"{DOMAIN} rule {name}")
        end_configs = data.get(CONF_END_CONDITIONS) or []
        end = await _checker(self.hass, end_configs, f"{DOMAIN} rule {name} (end)") if end_configs else None
        entities: set[str] = set()
        for cfg in [*data[CONF_CONDITIONS], *end_configs]:
            entities |= condition.async_extract_entities(cfg)
        return Rule(rule_id, name, data[CONF_ACTION], rule_change(data), bool(data.get(CONF_RESTORE, True)),
                    start, end, entities)

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        for rule in self.rules:
            rule.unload()

    @callback
    def _on_state(self, _event: Event) -> None:
        self.hass.async_create_task(self.async_check(), eager_start=True)

    async def _on_tick(self, _now: datetime) -> None:
        await self.async_check()

    # ── Evaluation ───────────────────────────────────────────────────────────

    async def async_check(self) -> None:
        """Start and end the rules whose conditions say so, then write the router if needed."""
        async with self._lock:
            known = {r.rule_id: r for r in self.rules}
            ended: list[Rule | None] = [None for rid in self.active if rid not in known]  # rules removed
            self.active = [rid for rid in self.active if rid in known]
            started: list[Rule] = []
            for rule in self.rules:
                if rule.rule_id not in self.active:
                    if _check(self.hass, rule.start):
                        started.append(rule)
                elif _check(self.hass, rule.end) if rule.end else not _check(self.hass, rule.start):
                    ended.append(rule)
            if not (started or ended or self.pending):
                return
            raw = copy.deepcopy(self.coordinator.raw_config.get("Actions") or [])
            for rule in started:
                index = find_action(raw, rule.action)
                if index is None:
                    _LOGGER.warning("Rule '%s': no action '%s' on the router", rule.name, rule.action)
                    continue
                self.base.setdefault(str(index), _settings(raw[index]))
                self.active.append(rule.rule_id)
                _LOGGER.info("Rule '%s' starts", rule.name)
            for rule in ended:
                if rule is None:
                    continue
                self.active.remove(rule.rule_id)
                index = find_action(raw, rule.action)
                if not rule.restore and index is not None and str(index) in self.base:
                    # Its change becomes the action's own setting.
                    kept = copy.deepcopy(raw)
                    _put_settings(kept[index], self.base[str(index)])
                    kept = self._apply_rule(kept, index, rule)
                    self.base[str(index)] = _settings(kept[index])
                _LOGGER.info("Rule '%s' ends", rule.name)
            await self._async_write(raw)
            await self._async_save()

    def _apply_rule(self, raw: list[dict[str, Any]], index: int, rule: Rule) -> list[dict[str, Any]]:
        try:
            return change_action(raw, index, **rule.change)
        except (F1atbError, ValueError) as err:
            _LOGGER.warning("Rule '%s' cannot change action '%s': %s", rule.name, rule.action, err)
            return raw

    def desired(self, raw: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """The actions as the rules want them: own settings, then every active rule in order."""
        desired = copy.deepcopy(raw)
        for key, settings in self.base.items():
            if int(key) < len(desired):
                _put_settings(desired[int(key)], settings)
        known = {r.rule_id: r for r in self.rules}
        for rid in self.active:
            rule = known[rid]
            index = find_action(desired, rule.action)
            if index is not None:
                desired = self._apply_rule(desired, index, rule)
        return desired

    async def _async_write(self, raw: list[dict[str, Any]]) -> None:
        try:
            transport = await self.coordinator.async_apply_actions(self.desired(raw))
        except (F1atbError, HomeAssistantError, ValueError) as err:
            self.pending, self.last_error = True, str(err)
            _LOGGER.warning("Rules of %s: the router did not take the change, will try again: %s",
                            self.coordinator.config_entry.title, err)
            return
        self.pending, self.last_error = False, None
        if transport != "none":
            _LOGGER.debug("Rules of %s applied (%s)", self.coordinator.config_entry.title, transport)
        # An action no rule changes any more is back to its own settings: forget them.
        known = {r.rule_id: r for r in self.rules}
        still = {find_action(raw, known[rid].action) for rid in self.active}
        self.base = {k: v for k, v in self.base.items() if int(k) in still}
        self.coordinator.async_update_listeners()

    async def _async_save(self) -> None:
        await self._store.async_save({"active": self.active, "base": self.base, "pending": self.pending})

    def summary(self) -> list[dict[str, Any]]:
        """Every rule of the router, for the panel (with its fields, to edit it)."""
        out = []
        for sub in self.coordinator.config_entry.subentries.values():
            if sub.subentry_type == SUBENTRY_RULE:
                out.append({"id": sub.subentry_id, "name": sub.title, "action": sub.data.get(CONF_ACTION),
                            "active": sub.subentry_id in self.active, "error": self.errors.get(sub.subentry_id),
                            "data": dict(sub.data)})
        return out
