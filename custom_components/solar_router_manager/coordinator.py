"""Coordinator: live data over HTTP (polling) or MQTT (push), configuration over HTTP.

Load on the ESP32, whose web server answers one request at a time:

* HTTP mode: ``/ajax_data`` + ``/ajax_etatActions`` every ``scan_interval``, ``/ajax_dataESP32``
  every ``ESP32_REFRESH``, ``/ParaFixe`` every ``CONFIG_REFRESH``.
* MQTT mode: no live request at all; ``/ParaFixe`` at start-up, every ``CONFIG_REFRESH`` and on demand.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.components import mqtt
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .const import CONFIG_REFRESH, DOMAIN, ESP32_REFRESH, MODE_HTTP, MODE_MQTT
from .routers.f1atb import F1atbClient, F1atbError, empty_live, mqtt_topics, parse_mqtt_state

_LOGGER = logging.getLogger(__name__)

type SolarRouterConfigEntry = ConfigEntry[SolarRouterCoordinator]


class SolarRouterCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Keeps the last snapshot of one router.

    ``data`` = ``{"mode", "config", "live", "actions", "esp32", "config_updated", "updated"}``;
    ``raw_config`` holds the redacted ``parametres.json`` for diagnostics.
    """

    config_entry: SolarRouterConfigEntry

    def __init__(self, hass: HomeAssistant, entry: SolarRouterConfigEntry, client: F1atbClient,
                 mode: str, scan_interval: int) -> None:
        # In MQTT mode the router pushes: no polling interval (a push would postpone it anyway).
        super().__init__(hass, _LOGGER, config_entry=entry, name=f"{DOMAIN} {entry.title}",
                         update_interval=timedelta(seconds=scan_interval) if mode == MODE_HTTP else None)
        self.client = client
        self.mode = mode
        self.raw_config: dict[str, Any] = {}
        self.online = True  # MQTT availability topic; always True over HTTP
        self.sensors_loaded = False
        self._config: dict[str, Any] | None = None
        self._config_at: datetime | None = None
        self._live: dict[str, Any] = empty_live()
        self._actions: dict[str, Any] = {"temperatures": [None] * 4, "source": None, "actions": {}}
        self._esp32: dict[str, Any] = {}
        self._esp32_at: datetime | None = None
        self._live_at: datetime | None = None
        self._topics: tuple[str, str] | None = None
        self._unsubs: list[CALLBACK_TYPE] = []
        self._mqtt_unsubs: list[CALLBACK_TYPE] = []

    # ── Common ───────────────────────────────────────────────────────────────

    async def async_refresh_config(self) -> None:
        """Read the configuration again now (panel "refresh" button)."""
        self._config_at = None
        await self.async_request_refresh()

    def _snapshot(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "config": self._config,
            "live": self._live,
            "actions": self._actions,
            "esp32": self._esp32,
            "config_updated": self._config_at.isoformat() if self._config_at else None,
            "updated": self._live_at.isoformat() if self._live_at else None,
        }

    async def _async_read_config(self, now: datetime) -> None:
        if self._config is None or self._config_at is None or now - self._config_at >= CONFIG_REFRESH:
            self._config, self.raw_config = await self.client.config()
            self._config_at = now

    async def _async_update_data(self) -> dict[str, Any]:
        now = dt_util.utcnow()
        if self.mode == MODE_MQTT:
            return await self._async_update_mqtt(now)
        try:
            await self._async_read_config(now)
            need_esp = self._esp32_at is None or now - self._esp32_at >= ESP32_REFRESH
            snap = await self.client.poll(with_esp32=need_esp)
        except F1atbError as err:
            raise UpdateFailed(str(err)) from err
        if need_esp:
            self._esp32, self._esp32_at = snap.esp32, now
        self._live, self._actions, self._live_at = snap.live, snap.actions, now
        return self._snapshot()

    # ── MQTT ─────────────────────────────────────────────────────────────────

    async def _async_update_mqtt(self, now: datetime) -> dict[str, Any]:
        """Only the configuration is fetched; live data arrives by MQTT."""
        try:
            await self._async_read_config(now)
        except F1atbError as err:
            if self._config is None:
                raise UpdateFailed(str(err)) from err
            # MQTT still brings the measures: keep the last configuration.
            _LOGGER.warning("Could not read the configuration of %s: %s", self.config_entry.title, err)
        await self._async_mqtt_subscribe()
        return self._snapshot()

    async def async_start_mqtt(self) -> None:
        """Read the configuration every CONFIG_REFRESH (subscription done by the first refresh)."""
        self._unsubs.append(async_track_time_interval(self.hass, self._async_config_tick, CONFIG_REFRESH,
                                                      cancel_on_shutdown=True))

    async def _async_config_tick(self, _now: datetime) -> None:
        await self.async_refresh()

    async def _async_mqtt_subscribe(self) -> None:
        """Subscribe to the topics of the configuration; again if the router's MQTT names changed."""
        topics = mqtt_topics(self._config or {})
        if topics == self._topics:
            return
        self.async_stop_mqtt(keep_timer=True)
        if topics is None:
            raise UpdateFailed("MQTT is not set up on the router (no device name)")
        if not await mqtt.async_wait_for_mqtt_client(self.hass):
            raise UpdateFailed("The MQTT integration is not available")
        state_topic, available_topic = topics
        self._mqtt_unsubs = [
            await mqtt.async_subscribe(self.hass, state_topic, self._on_state),
            await mqtt.async_subscribe(self.hass, available_topic, self._on_available),
        ]
        self._topics = topics
        _LOGGER.debug("Listening to %s and %s", state_topic, available_topic)

    @callback
    def _on_state(self, msg: Any) -> None:
        try:
            live, actions, esp32 = parse_mqtt_state(msg.payload, self._config or {})
        except F1atbError as err:
            _LOGGER.debug("Ignored MQTT message on %s: %s", msg.topic, err)
            return
        self._live, self._actions, self._live_at = live, actions, dt_util.utcnow()
        self._esp32 = {**self._esp32, **esp32}
        self.online = True
        self.async_set_updated_data(self._snapshot())

    @callback
    def _on_available(self, msg: Any) -> None:
        self.online = str(msg.payload).strip().lower() == "online"
        self.async_update_listeners()

    @callback
    def async_stop_mqtt(self, keep_timer: bool = False) -> None:
        for unsub in self._mqtt_unsubs:
            unsub()
        self._mqtt_unsubs = []
        self._topics = None
        if not keep_timer:
            for unsub in self._unsubs:
                unsub()
            self._unsubs = []
