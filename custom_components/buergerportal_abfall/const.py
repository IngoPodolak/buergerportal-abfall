"""Konstanten für die Bürgerportal-Abfall-Integration."""

from datetime import timedelta

DOMAIN = "buergerportal_abfall"

CONF_OBJECT_NUMBER = "object_number"
CONF_PORTAL_URL = "portal_url"

DEFAULT_PORTAL_URL = "https://grossgeraulandkreis.buergerportal.digital"

UPDATE_INTERVAL = timedelta(hours=6)

CONF_NAMES = "names"
