"""Abfuhrkalender – Termine mit Leerungsstand im Titel, z. B. „Restmüll 3/12“."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.util import dt as dt_util

from . import BuergerportalConfigEntry
from .api import PickupEvent
from .coordinator import BuergerportalCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: BuergerportalConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([BuergerportalCalendar(entry.runtime_data)])


class BuergerportalCalendar(CoordinatorEntity[BuergerportalCoordinator], CalendarEntity):
    """Abfuhrtermine aus dem Bürgerportal; bei Tonnen mit Chip steht „geleert/inklusive“ im Titel."""

    _attr_has_entity_name = True
    _attr_translation_key = "pickups"
    _attr_icon = "mdi:trash-can"

    def __init__(self, coordinator: BuergerportalCoordinator) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.config_entry.entry_id}_calendar"

    def _summary(self, ev: PickupEvent) -> str:
        name = self.coordinator.display_name(ev.waste_type, ev.tariff_name)
        container = self.coordinator.data.container_for(ev)
        if container is None:
            return name
        now = dt_util.now()
        inclusive = container.inclusive_this_year(now)
        if not container.is_counted:
            # Tonne ohne Leerungszählung (immer kostenlos) – nur der Name
            return name
        return f"{name} {container.count_this_year(now)}/{inclusive}"

    def _to_event(self, ev: PickupEvent) -> CalendarEvent:
        container = self.coordinator.data.container_for(ev)
        description = None
        if container is not None and container.is_counted:
            now = dt_util.now()
            remaining = container.remaining_free(now)
            parts = [f"{container.count_this_year(now)} Leerungen in {now.year}"]
            if remaining is not None:
                parts.append(f"noch {remaining} kostenlos")
            description = ", ".join(parts)
        return CalendarEvent(
            start=ev.day,
            end=ev.day + timedelta(days=1),
            summary=self._summary(ev),
            description=description,
        )

    @property
    def event(self) -> CalendarEvent | None:
        if not self.coordinator.data:
            return None
        today = dt_util.now().date()
        for ev in self.coordinator.data.pickups:
            if ev.day >= today:
                return self._to_event(ev)
        return None

    async def async_get_events(
        self, hass: HomeAssistant, start_date: datetime, end_date: datetime
    ) -> list[CalendarEvent]:
        if not self.coordinator.data:
            return []
        start: date = dt_util.as_local(start_date).date()
        end: date = dt_util.as_local(end_date).date()
        return [
            self._to_event(ev)
            for ev in self.coordinator.data.pickups
            if start <= ev.day + timedelta(days=1) and ev.day <= end
        ]
