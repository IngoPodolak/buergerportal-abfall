"""DataUpdateCoordinator für das Bürgerportal."""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import BuergerportalAuthError, BuergerportalClient, BuergerportalError, PortalData
from .const import CONF_COLORS, CONF_NAMES, DOMAIN, UPDATE_INTERVAL, default_color

_LOGGER = logging.getLogger(__name__)


class BuergerportalCoordinator(DataUpdateCoordinator[PortalData]):
    """Holt regelmäßig Tonnen, Tarife und Leerungen."""

    config_entry: ConfigEntry

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, client: BuergerportalClient) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=UPDATE_INTERVAL,
        )
        self.client = client

    async def _async_update_data(self) -> PortalData:
        try:
            return await self.client.async_get_data()
        except BuergerportalAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except BuergerportalError as err:
            raise UpdateFailed(str(err)) from err

    def display_name(self, waste_type: str | None, fallback: str | None = None) -> str:
        """Anzeigename einer Abfallart (in den Optionen umbenennbar)."""
        names: dict[str, str] = self.config_entry.options.get(CONF_NAMES, {})
        if waste_type and names.get(waste_type):
            return names[waste_type]
        return waste_type or fallback or "Abfuhr"

    def waste_types(self) -> list[str]:
        """Alle bekannten Abfallarten (aus Terminen und Tonnen)."""
        if not self.data:
            return []
        types = {e.waste_type for e in self.data.pickups if e.waste_type}
        types |= {c.waste_type for c in self.data.containers.values() if c.waste_type}
        return sorted(types)

    def display_color(self, waste_type: str | None) -> str:
        """Farbe einer Abfallart (in den Optionen einstellbar)."""
        colors: dict[str, str] = self.config_entry.options.get(CONF_COLORS, {})
        if waste_type and colors.get(waste_type):
            return colors[waste_type]
        return default_color(waste_type)
