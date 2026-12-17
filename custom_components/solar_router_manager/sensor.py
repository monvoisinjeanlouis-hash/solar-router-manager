"""Sensors of an F1ATB router: powers, energies, temperatures, actions, board."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    PERCENTAGE,
    SIGNAL_STRENGTH_DECIBELS_MILLIWATT,
    EntityCategory,
    UnitOfEnergy,
    UnitOfPower,
    UnitOfTemperature,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import CONNECTION_NETWORK_MAC, DeviceInfo, format_mac
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, MODE_MQTT
from .coordinator import SolarRouterConfigEntry, SolarRouterCoordinator
from .routers.f1atb import SECOND_PROBE_SOURCES


@dataclass(frozen=True, kw_only=True)
class RouterSensorDescription(SensorEntityDescription):
    value_fn: Callable[[dict[str, Any]], Any]


def _probe(name: str, key: str) -> Callable[[dict[str, Any]], Any]:
    return lambda d: ((d.get("live") or {}).get(name) or {}).get(key)


def _power(key: str, probe: str, field: str) -> RouterSensorDescription:
    return RouterSensorDescription(
        key=key, translation_key=key, value_fn=_probe(probe, field),
        device_class=SensorDeviceClass.POWER, state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfPower.WATT,
    )


def _energy(key: str, probe: str, field: str) -> RouterSensorDescription:
    return RouterSensorDescription(
        key=key, translation_key=key, value_fn=_probe(probe, field),
        device_class=SensorDeviceClass.ENERGY, state_class=SensorStateClass.TOTAL_INCREASING,
        native_unit_of_measurement=UnitOfEnergy.WATT_HOUR, suggested_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        suggested_display_precision=2,
    )


HOME_SENSORS: tuple[RouterSensorDescription, ...] = (
    _power("grid_power", "home", "power"),
    _power("grid_import_power", "home", "power_import"),
    _power("grid_export_power", "home", "power_export"),
    _energy("grid_import_today", "home", "energy_import_today"),
    _energy("grid_export_today", "home", "energy_export_today"),
    _energy("grid_import_total", "home", "energy_import_total"),
    _energy("grid_export_total", "home", "energy_export_total"),
)

SECOND_SENSORS: tuple[RouterSensorDescription, ...] = (
    _power("second_power", "second", "power"),
    _energy("second_import_today", "second", "energy_import_today"),
    _energy("second_export_today", "second", "energy_export_today"),
    _energy("second_import_total", "second", "energy_import_total"),
    _energy("second_export_total", "second", "energy_export_total"),
)

BOARD_SENSORS: tuple[RouterSensorDescription, ...] = (
    RouterSensorDescription(
        key="tariff", translation_key="tariff", value_fn=lambda d: (d.get("live") or {}).get("tariff"),
    ),
    RouterSensorDescription(
        key="wifi_signal", translation_key="wifi_signal", value_fn=lambda d: (d.get("esp32") or {}).get("rssi"),
        device_class=SensorDeviceClass.SIGNAL_STRENGTH, state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=SIGNAL_STRENGTH_DECIBELS_MILLIWATT, entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
    ),
    RouterSensorDescription(
        key="uptime", translation_key="uptime", value_fn=lambda d: (d.get("esp32") or {}).get("uptime_hours"),
        device_class=SensorDeviceClass.DURATION, state_class=SensorStateClass.TOTAL_INCREASING,
        native_unit_of_measurement=UnitOfTime.HOURS, suggested_display_precision=1,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    RouterSensorDescription(
        key="measure_source", translation_key="measure_source",
        value_fn=lambda d: ((d.get("config") or {}).get("measure") or {}).get("source_label"),
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
)


async def async_setup_entry(hass: HomeAssistant, entry: SolarRouterConfigEntry,
                            async_add_entities: AddConfigEntryEntitiesCallback) -> None:
    coordinator = entry.runtime_data
    data = coordinator.data
    mqtt = coordinator.mode == MODE_MQTT
    # The Wi-Fi signal is not in the MQTT state: only read over HTTP.
    board = [d for d in BOARD_SENSORS if not (mqtt and d.key == "wifi_signal")]
    entities: list[SensorEntity] = [RouterSensor(coordinator, d) for d in HOME_SENSORS + tuple(board)]
    # Over MQTT no measure may have arrived yet: the source tells whether there is a second probe.
    if (data.get("live") or {}).get("second") or (mqtt and data["config"]["measure"]["source"] in SECOND_PROBE_SOURCES):
        entities += [RouterSensor(coordinator, d) for d in SECOND_SENSORS]
    for temp in data["config"]["temperatures"]:
        entities.append(TemperatureSensor(coordinator, temp["channel"], temp["name"]))
    for action in data["config"]["actions"]:
        if action["active"]:
            entities.append(ActionOpeningSensor(coordinator, action["index"], action["title"]))
            entities.append(ActionHoursSensor(coordinator, action["index"], action["title"]))
    async_add_entities(entities)
    # Entities of actions or sensors that no longer exist in the router (actions removed or renumbered).
    registry = er.async_get(hass)
    current = {e.unique_id for e in entities}
    for ent in er.async_entries_for_config_entry(registry, entry.entry_id):
        if ent.domain == "sensor" and ent.unique_id not in current:
            registry.async_remove(ent.entity_id)


class RouterEntity(CoordinatorEntity[SolarRouterCoordinator]):
    """Common device and unique id."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: SolarRouterCoordinator, key: str) -> None:
        super().__init__(coordinator)
        entry = coordinator.config_entry
        base = entry.unique_id or entry.entry_id
        self._attr_unique_id = f"{base}_{key}"
        router = coordinator.data["config"]["router"]
        mac = (coordinator.data.get("esp32") or {}).get("mac")
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, base)},
            connections={(CONNECTION_NETWORK_MAC, format_mac(mac))} if mac else set(),
            name=router["name"],
            manufacturer="F1ATB",
            model=f"Routeur solaire RMS · {router['board']}",
            sw_version=router["version"],
            configuration_url=coordinator.client.base_url,
        )

    @property
    def available(self) -> bool:
        # Over MQTT, the router's availability topic ("offline" when it drops off the broker).
        return super().available and self.coordinator.online


class RouterSensor(RouterEntity, SensorEntity):
    entity_description: RouterSensorDescription

    def __init__(self, coordinator: SolarRouterCoordinator, description: RouterSensorDescription) -> None:
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def native_value(self) -> Any:
        return self.entity_description.value_fn(self.coordinator.data)


class TemperatureSensor(RouterEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS

    def __init__(self, coordinator: SolarRouterCoordinator, channel: int, name: str) -> None:
        super().__init__(coordinator, f"temperature_{channel}")
        self._channel = channel
        self._attr_name = name

    @property
    def native_value(self) -> float | None:
        temps = (self.coordinator.data.get("live") or {}).get("temperatures") or []
        return temps[self._channel] if self._channel < len(temps) else None


class _ActionSensor(RouterEntity, SensorEntity):
    def __init__(self, coordinator: SolarRouterCoordinator, index: int, key: str) -> None:
        super().__init__(coordinator, f"action_{index}_{key}")
        self._index = index

    @property
    def _state(self) -> dict[str, Any] | None:
        return ((self.coordinator.data.get("actions") or {}).get("actions") or {}).get(self._index)

    @property
    def available(self) -> bool:
        return super().available and self._state is not None


class ActionOpeningSensor(_ActionSensor):
    """Opening of an action in % (0/100 for an on/off relay)."""

    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:sine-wave"

    def __init__(self, coordinator: SolarRouterCoordinator, index: int, title: str) -> None:
        super().__init__(coordinator, index, "opening")
        self._attr_name = title

    @property
    def native_value(self) -> int | None:
        return (self._state or {}).get("opening")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        st = self._state or {}
        forced = st.get("forced", 0)
        return {"on": st.get("on"), "forced": "on" if forced > 0 else "off" if forced < 0 else None,
                "forced_minutes": abs(forced) or None}


class ActionHoursSensor(_ActionSensor):
    """Equivalent full-opening hours of the day."""

    _attr_device_class = SensorDeviceClass.DURATION
    _attr_native_unit_of_measurement = UnitOfTime.HOURS
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_suggested_display_precision = 2
    _attr_translation_key = "action_hours"

    def __init__(self, coordinator: SolarRouterCoordinator, index: int, title: str) -> None:
        super().__init__(coordinator, index, "hours")
        self._attr_translation_placeholders = {"action": title}

    @property
    def native_value(self) -> float | None:
        return (self._state or {}).get("hours_equivalent")
