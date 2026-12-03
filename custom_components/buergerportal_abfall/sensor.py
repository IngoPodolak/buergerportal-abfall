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
from homeassistant.helpers.event import async_track_time_change
from homeassistant.util import slugify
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
    known_types: set[str] = set()

    @callback
    def _add_new() -> None:
        entities: list[SensorEntity] = []
        new = [gid for gid in coordinator.data.containers if gid not in known]
        known.update(new)
        containers = coordinator.data.containers
        entities.extend(
            BuergerportalSensor(coordinator, gid, desc)
            for gid in new
            for desc in SENSORS
            if not desc.counted_only or containers[gid].is_counted
        )
        new_types = [t for t in coordinator.waste_types() if t not in known_types]
        known_types.update(new_types)
        entities.extend(NextPickupSensor(coordinator, t) for t in new_types)
        if entities:
            async_add_entities(entities)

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


def _when_text(days: int, short: bool = False) -> str:
    if days == 0:
        return "Heute"
    if days == 1:
        return "Morgen"
    return f"in {days} Tg." if short else f"in {days} Tagen"


class NextPickupSensor(CoordinatorEntity[BuergerportalCoordinator], SensorEntity):
    """Nächste Abholung je Abfallart, z. B. „Restmüll 10/13 in 11 Tagen“ oder „Verpackung Heute“."""

    _attr_has_entity_name = True
    _attr_translation_key = "next_pickup"
    _attr_icon = "mdi:calendar-clock"

    def __init__(self, coordinator: BuergerportalCoordinator, waste_type: str) -> None:
        super().__init__(coordinator)
        self._waste_type = waste_type
        entry_id = coordinator.config_entry.entry_id
        self._attr_unique_id = f"{entry_id}_next_{slugify(waste_type)}"
        container = self._container
        if container is not None:
            # an das Gerät der Tonne hängen
            self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, f"{entry_id}_{container.container_id}")})
        else:
            # Abfallart ohne Tonne im Portal (z. B. Verpackung) bekommt ein eigenes Gerät
            self._attr_device_info = DeviceInfo(
                identifiers={(DOMAIN, f"{entry_id}_type_{slugify(waste_type)}")},
                name=coordinator.display_name(waste_type),
                manufacturer="Abfallwirtschaft (Bürgerportal)",
                model="Abholung ohne Leerungszählung",
            )

    @property
    def _container(self) -> Container | None:
        data = self.coordinator.data
        if not data:
            return None
        matches = [c for c in data.containers.values() if c.waste_type == self._waste_type]
        return matches[0] if matches else None

    def _upcoming(self) -> list:
        today = dt_util.now().date()
        data = self.coordinator.data
        if not data:
            return []
        return [e for e in data.pickups if e.waste_type == self._waste_type and e.day >= today]

    @property
    def native_value(self) -> str | None:
        upcoming = self._upcoming()
        name = self.coordinator.display_name(self._waste_type)
        container = self._container
        counter = ""
        if container is not None and container.is_counted:
            now = dt_util.now()
            counter = f" {container.count_this_year(now)}/{container.inclusive_this_year(now)}"
        if not upcoming:
            return f"{name}{counter} – kein Termin"
        days = (upcoming[0].day - dt_util.now().date()).days
        return f"{name}{counter} {_when_text(days)}"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        upcoming = self._upcoming()
        today = dt_util.now().date()
        attrs: dict[str, Any] = {
            "abfallart": self._waste_type,
            "anzeigename": self.coordinator.display_name(self._waste_type),
            "farbe": self.coordinator.display_color(self._waste_type),
            "termine": [e.day.isoformat() for e in upcoming[:10]],
        }
        short_when = "kein Termin"
        if upcoming:
            attrs["datum"] = upcoming[0].day.isoformat()
            attrs["tage"] = (upcoming[0].day - today).days
            short_when = _when_text(attrs["tage"], short=True)
        container = self._container
        short = short_when
        if container is not None and container.is_counted:
            now = dt_util.now()
            attrs["leerungen"] = container.count_this_year(now)
            attrs["inklusive"] = container.inclusive_this_year(now)
            attrs["verbleibend_kostenlos"] = container.remaining_free(now)
            short = f"{attrs['leerungen']}/{attrs['inklusive']} · {short_when}"
        # kompakter Text für kleine Dashboard-Kacheln, z. B. „10/13 · in 11 Tg.“
        attrs["kurztext"] = short
        # Untertitel für Kacheln: „in 11 Tagen · 10/13 Leerungen“ bzw. „in 4 Tagen“
        long_when = _when_text(attrs["tage"]) if "tage" in attrs else "kein Termin"
        attrs["restzeit"] = long_when
        if "leerungen" in attrs:
            attrs["untertitel"] = f"{long_when} · {attrs['leerungen']}/{attrs['inklusive']}"
        else:
            attrs["untertitel"] = long_when
        return attrs

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        # um Mitternacht „Heute/Morgen/in X Tagen“ neu berechnen
        self.async_on_remove(
            async_track_time_change(self.hass, self._midnight, hour=0, minute=0, second=5)
        )

    @callback
    def _midnight(self, _now: datetime) -> None:
        self.async_write_ha_state()
