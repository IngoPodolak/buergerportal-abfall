"""DataUpdateCoordinator für das Bürgerportal."""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import BuergerportalAuthError, BuergerportalClient, BuergerportalError, PortalData
from .const import DOMAIN, UPDATE_INTERVAL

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
