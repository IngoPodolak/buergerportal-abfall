"""Bürgerportal Abfall – Leerungen, kostenlose Leerungen und Abfuhrkalender."""

from __future__ import annotations

import voluptuous as vol

from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.const import CONF_PASSWORD, Platform
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig

from .api import BuergerportalClient
from .const import CONF_OBJECT_NUMBER, CONF_PORTAL_URL, DEFAULT_PORTAL_URL, DOMAIN
from .coordinator import BuergerportalCoordinator

PLATFORMS: list[Platform] = [Platform.SENSOR, Platform.CALENDAR]

type BuergerportalConfigEntry = ConfigEntry[BuergerportalCoordinator]

# Optional: Zugangsdaten in configuration.yaml mit !secret (bleiben dann nur in secrets.yaml)
CONFIG_SCHEMA = vol.Schema(
    {
        DOMAIN: vol.All(
            cv.ensure_list,
            [
                vol.Schema(
                    {
                        vol.Required(CONF_OBJECT_NUMBER): cv.string,
                        vol.Required(CONF_PASSWORD): cv.string,
                        vol.Optional(CONF_PORTAL_URL, default=DEFAULT_PORTAL_URL): cv.url,
                    }
                )
            ],
        )
    },
    extra=vol.ALLOW_EXTRA,
)


def _yaml_key(url: str, number: str) -> str:
    return f"{url.rstrip('/')}|{number.strip()}"


CARD_URL = "/buergerportal_abfall/buergerportal-abfall-card.js"
CARD_VERSION = "0.5.1"


async def _async_register_card(hass: HomeAssistant) -> None:
    """Dashboard-Karte (custom:buergerportal-abfall-card) mit ausliefern."""
    path = Path(__file__).parent / "www" / "buergerportal-abfall-card.js"
    await hass.http.async_register_static_paths([StaticPathConfig(CARD_URL, str(path), False)])
    add_extra_js_url(hass, f"{CARD_URL}?v={CARD_VERSION}")


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """YAML-Konfiguration einlesen; das Passwort bleibt nur im Speicher."""
    hass.data.setdefault(DOMAIN, {})
    if hass.http is not None:
        await _async_register_card(hass)
    for item in config.get(DOMAIN, []):
        url = item[CONF_PORTAL_URL].rstrip("/")
        number = item[CONF_OBJECT_NUMBER].strip()
        hass.data[DOMAIN][_yaml_key(url, number)] = item[CONF_PASSWORD]
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN,
                context={"source": SOURCE_IMPORT},
                data={CONF_PORTAL_URL: url, CONF_OBJECT_NUMBER: number},
            )
        )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: BuergerportalConfigEntry) -> bool:
    url = entry.data.get(CONF_PORTAL_URL, DEFAULT_PORTAL_URL)
    number = entry.data[CONF_OBJECT_NUMBER]
    password = entry.data.get(CONF_PASSWORD) or hass.data.get(DOMAIN, {}).get(_yaml_key(url, number))
    if not password:
        raise ConfigEntryAuthFailed(
            "Kein Passwort gefunden – in configuration.yaml (!secret) eintragen oder neu anmelden"
        )
    client = BuergerportalClient(
        async_get_clientsession(hass), url, number, password, dt_util.get_default_time_zone()
    )
    coordinator = BuergerportalCoordinator(hass, entry, client)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def _async_options_updated(hass: HomeAssistant, entry: BuergerportalConfigEntry) -> None:
    """Nach dem Umbenennen neu laden, damit Kalender und Geräte die neuen Namen nutzen."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: BuergerportalConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
