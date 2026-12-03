"""Einrichtungsdialog für das Bürgerportal."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol
from yarl import URL

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_PASSWORD
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import BuergerportalAuthError, BuergerportalClient, BuergerportalError
from homeassistant.helpers.selector import ColorRGBSelector

from .const import (
    CONF_COLORS,
    CONF_NAMES,
    CONF_OBJECT_NUMBER,
    CONF_PORTAL_URL,
    DEFAULT_PORTAL_URL,
    DOMAIN,
    default_color,
    hex_to_rgb,
    rgb_to_hex,
)


class BuergerportalConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return BuergerportalOptionsFlow()

    async def _validate(self, url: str, number: str, password: str) -> str | None:
        client = BuergerportalClient(async_get_clientsession(self.hass), url, number, password)
        try:
            await client.login()
        except BuergerportalAuthError:
            return "invalid_auth"
        except BuergerportalError:
            return "cannot_connect"
        return None

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            url = user_input[CONF_PORTAL_URL].strip().rstrip("/")
            if not url.startswith("http"):
                url = "https://" + url
            number = user_input[CONF_OBJECT_NUMBER].strip()
            await self.async_set_unique_id(f"{URL(url).host}_{number}")
            self._abort_if_unique_id_configured()
            error = await self._validate(url, number, user_input[CONF_PASSWORD])
            if error:
                errors["base"] = error
            else:
                return self.async_create_entry(
                    title=f"Abfall {number}",
                    data={
                        CONF_PORTAL_URL: url,
                        CONF_OBJECT_NUMBER: number,
                        CONF_PASSWORD: user_input[CONF_PASSWORD],
                    },
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_OBJECT_NUMBER): str,
                vol.Required(CONF_PASSWORD): str,
                vol.Required(CONF_PORTAL_URL, default=DEFAULT_PORTAL_URL): str,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

    async def async_step_import(self, import_data: dict[str, Any]) -> ConfigFlowResult:
        """Eintrag aus configuration.yaml – Passwort wird NICHT gespeichert (kommt aus secrets.yaml)."""
        url = import_data[CONF_PORTAL_URL]
        number = import_data[CONF_OBJECT_NUMBER]
        await self.async_set_unique_id(f"{URL(url).host}_{number}")
        self._abort_if_unique_id_configured(updates={CONF_PORTAL_URL: url})
        return self.async_create_entry(
            title=f"Abfall {number}",
            data={CONF_PORTAL_URL: url, CONF_OBJECT_NUMBER: number},
        )

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        entry = self._get_reauth_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            error = await self._validate(
                entry.data[CONF_PORTAL_URL], entry.data[CONF_OBJECT_NUMBER], user_input[CONF_PASSWORD]
            )
            if error:
                errors["base"] = error
            else:
                return self.async_update_reload_and_abort(
                    entry, data_updates={CONF_PASSWORD: user_input[CONF_PASSWORD]}
                )
        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema({vol.Required(CONF_PASSWORD): str}),
            errors=errors,
        )


class BuergerportalOptionsFlow(OptionsFlow):
    """Abfallarten umbenennen und Farben festlegen (z. B. „LVP“ → „Verpackung“, gelb)."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        names: dict[str, str] = dict(self.config_entry.options.get(CONF_NAMES, {}))
        colors: dict[str, str] = dict(self.config_entry.options.get(CONF_COLORS, {}))
        coordinator = getattr(self.config_entry, "runtime_data", None)
        types = coordinator.waste_types() if coordinator else []
        types = sorted(set(types) | set(names) | set(colors))

        if user_input is not None:
            new_names: dict[str, str] = {}
            new_colors: dict[str, str] = {}
            for wt in types:
                name = str(user_input.get(wt, "")).strip()
                if name and name != wt:
                    new_names[wt] = name
                rgb = user_input.get(f"{wt} – Farbe")
                if rgb:
                    hex_color = rgb_to_hex(rgb)
                    if hex_color.lower() != default_color(wt).lower():
                        new_colors[wt] = hex_color
            return self.async_create_entry(
                data={**self.config_entry.options, CONF_NAMES: new_names, CONF_COLORS: new_colors}
            )

        if not types:
            return self.async_abort(reason="no_waste_types")

        fields: dict = {}
        for wt in types:
            fields[vol.Optional(wt, default=names.get(wt, wt))] = str
            fields[vol.Optional(f"{wt} – Farbe", default=hex_to_rgb(colors.get(wt) or default_color(wt)))] = ColorRGBSelector()
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields))
