"""Sensoren je Tonne: Leerungen, inklusive (kostenlose) Leerungen, verbleibend, letzte Leerung."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.util import dt as dt_util

from . import BuergerportalConfigEntry
from .api import Container
from .const import DOMAIN
from .coordinator import BuergerportalCoordinator


@dataclass(frozen=True, kw_only=True)
class BPSensorDescription(SensorEntityDescription):
    value_fn: Callable[[Container, datetime], Any]
    counted_only: bool = False


SENSORS: tuple[BPSensorDescription, ...] = (
    BPSensorDescription(
        key="emptyings_year",
        translation_key="emptyings_year",
        icon="mdi:delete-empty",
        native_unit_of_measurement="Leerungen",
        state_class=SensorStateClass.TOTAL,
        value_fn=lambda c, now: c.count_this_year(now),
    ),
    BPSensorDescription(
        key="inclusive_year",
        counted_only=True,
        translation_key="inclusive_year",
        icon="mdi:counter",
        native_unit_of_measurement="Leerungen",
        value_fn=lambda c, now: c.inclusive_this_year(now),
    ),
    BPSensorDescription(
        key="remaining_free",
        counted_only=True,
        translation_key="remaining_free",
        icon="mdi:delete-clock",
        native_unit_of_measurement="Leerungen",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda c, now: c.remaining_free(now),
    ),
    BPSensorDescription(
        key="extra_paid",
        counted_only=True,
        translation_key="extra_paid",
        icon="mdi:cash",
        native_unit_of_measurement="Leerungen",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda c, now: c.extra_paid(now),
    ),
    BPSensorDescription(
        key="last_emptying",
        translation_key="last_emptying",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda c, now: c.last_emptying.date if c.last_emptying else None,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: BuergerportalConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    known: set[int] = set()

    @callback
    def _add_new() -> None:
        new = [gid for gid in coordinator.data.containers if gid not in known]
        if not new:
            return
        known.update(new)
        containers = coordinator.data.containers
        async_add_entities(
            BuergerportalSensor(coordinator, gid, desc)
            for gid in new
            for desc in SENSORS
            if not desc.counted_only or containers[gid].is_counted
        )

    _add_new()
    entry.async_on_unload(coordinator.async_add_listener(_add_new))


class BuergerportalSensor(CoordinatorEntity[BuergerportalCoordinator], SensorEntity):
    _attr_has_entity_name = True
    entity_description: BPSensorDescription

    def __init__(
        self, coordinator: BuergerportalCoordinator, container_id: int, description: BPSensorDescription
    ) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        self._container_id = container_id
        entry_id = coordinator.config_entry.entry_id
        self._attr_unique_id = f"{entry_id}_{container_id}_{description.key}"
        c = self.container
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, f"{entry_id}_{container_id}")},
            name=coordinator.display_name(c.waste_type, c.name) if c else f"Tonne {container_id}",
            manufacturer="Abfallwirtschaft (Bürgerportal)",
            model=(c.tariff_name or c.name) if c else None,
            serial_number=c.chip_number if c else None,
            suggested_area=None,
        )

    @property
    def container(self) -> Container | None:
        return self.coordinator.data.containers.get(self._container_id) if self.coordinator.data else None

    @property
    def available(self) -> bool:
        return super().available and self.container is not None

    @property
    def native_value(self) -> Any:
        c = self.container
        if c is None:
            return None
        return self.entity_description.value_fn(c, dt_util.now())

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        c = self.container
        if c is None:
            return None
        if self.entity_description.key == "last_emptying":
            return {
                "leerungen": [
                    {
                        "datum": dt_util.as_local(e.date).isoformat(),
                        **({"gewicht_kg": e.weight} if e.weight is not None else {}),
                    }
                    for e in c.emptyings[:20]
                ]
            }
        if self.entity_description.key == "remaining_free":
            return {
                "tarif": c.tariff_name,
                "abfallart": c.waste_type,
                "volumen_l": c.volume,
                "adresse": c.address,
                "objekt_nr": c.object_number,
                "inklusiv_leerungen_pro_jahr": c.inclusive_per_year,
                "mindestleerungen": c.minimum_emptyings,
                "tarif_von": dt_util.as_local(c.tariff_from).date().isoformat() if c.tariff_from else None,
                "tarif_bis": dt_util.as_local(c.tariff_to).date().isoformat() if c.tariff_to else None,
            }
        return None
