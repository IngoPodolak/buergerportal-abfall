"""Konstanten für die Bürgerportal-Abfall-Integration."""

from datetime import timedelta

DOMAIN = "buergerportal_abfall"

CONF_OBJECT_NUMBER = "object_number"
CONF_PORTAL_URL = "portal_url"

DEFAULT_PORTAL_URL = "https://grossgeraulandkreis.buergerportal.digital"

UPDATE_INTERVAL = timedelta(hours=6)

CONF_NAMES = "names"
CONF_COLORS = "colors"

# Standardfarben je Abfallart (Schlüsselwort im Namen -> Farbe)
_DEFAULT_COLORS = [
    (("rest",), "#8e959c"),
    (("papier", "pappe"), "#3d8bfd"),
    (("lvp", "verpack", "gelb", "wertstoff"), "#ffcc00"),
    (("bio",), "#a1693d"),
    (("schadstoff",), "#e53935"),
]


def default_color(waste_type: str | None) -> str:
    t = (waste_type or "").lower()
    for keys, color in _DEFAULT_COLORS:
        if any(k in t for k in keys):
            return color
    return "#78909c"


def hex_to_rgb(value: str) -> list[int]:
    v = value.lstrip("#")
    return [int(v[i : i + 2], 16) for i in (0, 2, 4)]


def rgb_to_hex(rgb) -> str:
    return "#{:02x}{:02x}{:02x}".format(*[max(0, min(255, int(c))) for c in rgb])
