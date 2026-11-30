"""Client für die OData-Schnittstelle von *.buergerportal.digital.

Ablauf (aus der Web-App des Portals nachgebaut):
1. GET  /api/IdZumLogin?benutzerkennung='<Objekt-Nr>'            -> interne ID
2. GET  /api/PruefePasswort?id=<ID>&hash='<md5(Passwort)>'&benutzerkennung='<Objekt-Nr>'
                                                                   -> Token (EncryptedData, Expiration)
3. Alle weiteren Abfragen mit Header  "API: <EncryptedData>"
4. Gefäßtarife, Inklusiv-Leerungen (GefaesstarifBetraege) und Leerungs-Historie abfragen.

Die Berechnung "Leerungen im Jahr" / "inklusive Leerungen" entspricht exakt
der Anzeige im Portal (Dialog "Leerungen").
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timezone, tzinfo
from typing import Any
from urllib.parse import quote

import aiohttp
from yarl import URL

_LOGGER = logging.getLogger(__name__)

_DATE_RE = re.compile(r"/Date\((-?\d+)([+-]\d{4})?\)/")
_TIMEOUT = aiohttp.ClientTimeout(total=30)


class BuergerportalError(Exception):
    """Allgemeiner Fehler bei der Kommunikation mit dem Portal."""


class BuergerportalAuthError(BuergerportalError):
    """Anmeldung fehlgeschlagen (Objekt-Nummer oder Passwort falsch / Token abgelaufen)."""


def parse_odata_date(value: Any, tz: tzinfo = timezone.utc) -> datetime | None:
    """OData-v2-Datum ("/Date(1700000000000)/" oder ISO) in datetime umwandeln.

    Das Portal (WCF Data Services) liefert Ortszeit ohne Zeitzone, kodiert als
    wäre es UTC. Die Wandzeit wird daher übernommen und mit ``tz`` versehen.
    Platzhalter wie 01.01.0001 oder 31.12.9999 werden als "kein Datum" (None) behandelt.
    """
    if value in (None, ""):
        return None
    result: datetime | None = None
    if isinstance(value, str):
        match = _DATE_RE.match(value)
        if match:
            try:
                result = datetime.fromtimestamp(int(match.group(1)) / 1000, tz=timezone.utc)
                result = result.replace(tzinfo=tz)
            except (OverflowError, OSError, ValueError):
                return None
        else:
            try:
                result = datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                return None
            if result.tzinfo is None:
                result = result.replace(tzinfo=tz)
    if result is None or result.year <= 1900 or result.year >= 9000:
        return None
    return result


def _results(payload: Any) -> list[dict[str, Any]]:
    """Liste aus einer OData-v2-Antwort holen ("d": [...] oder "d": {"results": [...]})."""
    data = payload.get("d", payload) if isinstance(payload, dict) else payload
    if isinstance(data, dict):
        data = data.get("results", [data])
    return data if isinstance(data, list) else []


def _nav(obj: dict[str, Any] | None, *path: str) -> Any:
    """Sicher durch verschachtelte (expandierte) Objekte gehen."""
    for key in path:
        if not isinstance(obj, dict):
            return None
        obj = obj.get(key)
        if isinstance(obj, dict) and "__deferred" in obj:
            return None
    return obj


@dataclass
class Emptying:
    """Eine einzelne Leerung."""

    date: datetime
    weight: float | None = None


@dataclass
class Container:
    """Eine Tonne mit ihrem aktuellen Tarif und den Leerungen."""

    container_id: int
    tariff_id: int
    tariff_type_id: int | None
    object_id: int | None
    object_number: str | None
    address: str | None
    waste_type: str | None
    volume: int | None
    is_bags: bool
    tariff_name: str | None
    chip_number: str | None
    tariff_from: datetime | None
    tariff_to: datetime | None
    inclusive_per_year: int | None
    inclusive_from: datetime | None
    inclusive_to: datetime | None
    minimum_emptyings: int | None
    emptyings: list[Emptying] = field(default_factory=list)

    # ---- Berechnungen wie im Portal ----------------------------------------
    @property
    def is_counted(self) -> bool:
        """True, wenn für die Tonne ein Inklusiv-Kontingent gilt (Leerungen werden abgerechnet)."""
        return bool(self.inclusive_per_year) or bool(self.minimum_emptyings)

    @property
    def name(self) -> str:
        parts: list[str] = []
        if self.waste_type:
            parts.append(self.waste_type)
        if self.volume:
            parts.append(f"{self.volume} l" if not self.is_bags else f"{self.volume} l Säcke")
        if not parts and self.tariff_name:
            parts.append(self.tariff_name)
        return " ".join(parts) or f"Tonne {self.container_id}"

    @staticmethod
    def _year_span(now: datetime) -> tuple[datetime, datetime]:
        start = datetime(now.year, 1, 1, tzinfo=now.tzinfo)
        end = datetime(now.year + 1, 1, 1, tzinfo=now.tzinfo)
        return start, end

    def emptyings_this_year(self, now: datetime) -> list[Emptying]:
        start, end = self._year_span(now)
        result = []
        for item in self.emptyings:
            local = item.date.astimezone(now.tzinfo)
            if not start <= local < end:
                continue
            if self.inclusive_from and item.date < self.inclusive_from:
                continue
            if self.inclusive_to and item.date > self.inclusive_to:
                continue
            result.append(item)
        return result

    def count_this_year(self, now: datetime) -> int:
        return len(self.emptyings_this_year(now))

    def inclusive_this_year(self, now: datetime) -> int | None:
        """Anteilige Inklusiv-Leerungen im laufenden Jahr (wie das Portal rechnet)."""
        if self.inclusive_per_year is None:
            return self.minimum_emptyings
        start, end = self._year_span(now)
        eff_start = max(start, self.tariff_from.astimezone(now.tzinfo)) if self.tariff_from else start
        eff_end = min(end, self.tariff_to.astimezone(now.tzinfo)) if self.tariff_to else end
        days_year = (end - start).total_seconds() / 86400
        days_eff = max(0.0, (eff_end - eff_start).total_seconds() / 86400)
        return round(self.inclusive_per_year / days_year * days_eff)

    def remaining_free(self, now: datetime) -> int | None:
        inclusive = self.inclusive_this_year(now)
        if inclusive is None:
            return None
        return max(0, inclusive - self.count_this_year(now))

    def extra_paid(self, now: datetime) -> int | None:
        inclusive = self.inclusive_this_year(now)
        if inclusive is None:
            return None
        return max(0, self.count_this_year(now) - inclusive)

    @property
    def last_emptying(self) -> Emptying | None:
        return max(self.emptyings, key=lambda e: e.date) if self.emptyings else None


@dataclass
class PickupEvent:
    """Ein Abfuhrtermin aus dem Abfuhrkalender."""

    day: date
    waste_type: str | None
    tariff_type_id: int | None
    tariff_name: str | None
    object_id: int | None


@dataclass
class PortalData:
    containers: dict[int, Container]
    pickups: list[PickupEvent]

    def container_for(self, event: PickupEvent) -> Container | None:
        """Tonne zu einem Termin finden (gleicher Tarif, sonst gleiche Abfallart am Objekt)."""
        same_obj = [c for c in self.containers.values() if c.object_id == event.object_id]
        for c in same_obj:
            if event.tariff_type_id is not None and c.tariff_type_id == event.tariff_type_id:
                return c
        matches = [c for c in same_obj if event.waste_type and c.waste_type == event.waste_type]
        return matches[0] if len(matches) == 1 else None


class BuergerportalClient:
    """Asynchroner Client für das Bürgerportal."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        portal_url: str,
        object_number: str,
        password: str,
        tz: tzinfo = timezone.utc,
    ) -> None:
        self._session = session
        self._tz = tz
        self._base = portal_url.rstrip("/") + "/api/"
        self._object_number = object_number.strip()
        self._password = password.strip()
        self._token: str | None = None
        self._token_expires: datetime | None = None
        self._lock = asyncio.Lock()

    def _d(self, value: Any) -> datetime | None:
        return parse_odata_date(value, self._tz)

    # ---- HTTP ---------------------------------------------------------------
    @staticmethod
    def _q(value: str) -> str:
        return "'" + value.replace("'", "''") + "'"

    def _url(self, path: str, params: dict[str, Any] | None) -> URL:
        url = self._base + path
        if params:
            parts = [
                f"{quote(str(k), safe='$')}={quote(str(v), safe=chr(39) + '(),/:$')}"
                for k, v in params.items()
                if v is not None
            ]
            url += "?" + "&".join(parts)
        return URL(url, encoded=True)

    async def _get(self, path: str, params: dict[str, Any] | None = None, auth: bool = True) -> Any:
        headers = {"Accept": "application/json"}
        if auth:
            await self._ensure_token()
            headers["API"] = self._token or ""
        try:
            async with self._session.get(
                self._url(path, params), headers=headers, timeout=_TIMEOUT
            ) as resp:
                if resp.status in (401, 403):
                    self._token = None
                    raise BuergerportalAuthError(f"HTTP {resp.status} bei {path}")
                if resp.status in (404, 422) and path in ("IdZumLogin", "PruefePasswort"):
                    raise BuergerportalAuthError("Objekt-Nummer oder Passwort falsch")
                if resp.status >= 400:
                    text = await resp.text()
                    raise BuergerportalError(f"HTTP {resp.status} bei {path}: {text[:200]}")
                return await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise BuergerportalError(f"Verbindungsfehler bei {path}: {err}") from err

    # ---- Anmeldung ------------------------------------------------------------
    async def login(self) -> None:
        user_id_payload = await self._get(
            "IdZumLogin", {"benutzerkennung": self._q(self._object_number)}, auth=False
        )
        user_id = _nav(user_id_payload, "d", "IdZumLogin")
        if not user_id:
            raise BuergerportalAuthError("Objekt-Nummer unbekannt")

        pw_hash = hashlib.md5(self._password.encode("utf-8")).hexdigest()  # noqa: S324 - vom Portal vorgegeben
        token_payload = await self._get(
            "PruefePasswort",
            {
                "id": user_id,
                "hash": self._q(pw_hash),
                "benutzerkennung": self._q(self._object_number),
            },
            auth=False,
        )
        token = _nav(token_payload, "d", "PruefePasswort")
        if not isinstance(token, dict) or not token.get("EncryptedData"):
            raise BuergerportalAuthError("Passwort falsch")
        self._token = token["EncryptedData"]
        self._token_expires = self._d(token.get("Expiration"))
        _LOGGER.debug("Anmeldung erfolgreich, Token gültig bis %s", self._token_expires)

    async def _ensure_token(self) -> None:
        async with self._lock:
            now = datetime.now(self._tz)
            if (
                self._token is None
                or (self._token_expires is not None and self._token_expires <= now)
            ):
                await self.login()

    # ---- Daten ----------------------------------------------------------------
    async def _get_with_retry(self, path: str, params: dict[str, Any] | None = None) -> Any:
        """Abfrage; bei abgelaufenem Token einmal neu anmelden und wiederholen."""
        try:
            return await self._get(path, params)
        except BuergerportalAuthError:
            self._token = None
            return await self._get(path, params)

    async def async_get_data(self) -> PortalData:
        """Tonnen (mit Leerungen) und Abfuhrtermine aller Objekte holen."""
        objects = _results(await self._get_with_retry("Objekte", {"$expand": "Strasse/Ort"}))
        containers = await self._containers_for(objects)
        events: list[PickupEvent] = []
        for obj in objects:
            try:
                events.extend(await self._pickups_for(obj))
            except BuergerportalAuthError:
                raise
            except BuergerportalError as err:
                _LOGGER.warning("Abfuhrtermine für Objekt %s nicht abrufbar: %s", obj.get("ObjektNr"), err)
        # doppelte Termine (gleicher Tag, gleiche Art, gleiches Objekt) zusammenfassen
        unique: dict[tuple, PickupEvent] = {}
        for ev in events:
            unique.setdefault((ev.day, ev.waste_type, ev.tariff_type_id, ev.object_id), ev)
        return PortalData(
            containers={c.container_id: c for c in containers},
            pickups=sorted(unique.values(), key=lambda e: (e.day, e.waste_type or "")),
        )

    async def async_get_containers(self) -> list[Container]:
        objects = _results(await self._get_with_retry("Objekte", {"$expand": "Strasse/Ort"}))
        return await self._containers_for(objects)

    async def _pickups_for(self, obj: dict[str, Any]) -> list[PickupEvent]:
        street_id = _nav(obj, "Strasse", "StrassenId")
        town_id = _nav(obj, "Strasse", "Ort", "OrteId")
        if street_id is None or town_id is None:
            return []
        house = f"{obj.get('HausNr') or ''}{obj.get('HausNrZus') or ''}".strip()
        ortsteil = _nav(obj, "Strasse", "OrtsteilName")
        now = datetime.now(self._tz)
        years = [now.year] + ([now.year + 1] if now.month >= 11 else [])
        result: list[PickupEvent] = []
        for year in years:
            params: dict[str, Any] = {
                "orteId": town_id,
                "strassenId": street_id,
                "hausNr": self._q(house),
                "jahr": year,
                "objekteId": obj.get("ObjekteId"),
            }
            if ortsteil:
                params["ortsteil"] = self._q(ortsteil)
            raw = None
            last_err: BuergerportalError | None = None
            for expand in (
                "Abfuhrplan/AbfallartenObj,Abfuhrplan/GefaesstarifArt",
                "Abfuhrplan/AbfallartenObj",
            ):
                try:
                    raw = _results(
                        await self._get_with_retry("AbfuhrtermineAbJahr", {**params, "$expand": expand})
                    )
                    break
                except BuergerportalAuthError:
                    raise
                except BuergerportalError as err:
                    last_err = err
            if raw is None:
                err = last_err
                if year != now.year:
                    _LOGGER.debug("Termine %s noch nicht verfügbar: %s", year, err)
                    continue
                raise err
            for item in raw:
                when = self._d(item.get("Termin"))
                if when is None:
                    continue
                result.append(
                    PickupEvent(
                        day=when.date(),
                        waste_type=_nav(item, "Abfuhrplan", "AbfallartenObj", "Name"),
                        tariff_type_id=_nav(item, "Abfuhrplan", "GefaesstarifArt", "GefaesstarifArtenId"),
                        tariff_name=_nav(item, "Abfuhrplan", "GefaesstarifArt", "Bezeichnung"),
                        object_id=obj.get("ObjekteId"),
                    )
                )
        return result

    async def _containers_for(self, objects: list[dict[str, Any]]) -> list[Container]:
        now = datetime.now(self._tz)
        containers: list[Container] = []

        for obj in objects:
            object_id = obj.get("ObjekteId")
            if object_id is None:
                continue
            address = self._format_address(obj)

            tariffs = await self._fetch_tariffs(object_id)
            # Pro Tonne nur den aktuell gültigen (bzw. neuesten) Tarif nehmen
            by_container: dict[int, dict[str, Any]] = {}
            for tariff in tariffs:
                gid = _nav(tariff, "Gefaess", "GefaesseId")
                if gid is None:
                    continue
                t_from = self._d(tariff.get("TarifVon"))
                t_to = self._d(tariff.get("TarifBis"))
                if t_from and t_from > now:
                    continue
                if t_to and t_to < now:
                    continue
                gef = tariff.get("Gefaess") or {}
                if self._d(gef.get("Abmeldung")) and self._d(gef.get("Abmeldung")) < now:
                    continue
                current = by_container.get(gid)
                if current is None or (t_from or now) > (
                    self._d(current.get("TarifVon")) or datetime(1900, 1, 1, tzinfo=self._tz)
                ):
                    by_container[gid] = tariff

            for gid, tariff in by_container.items():
                containers.append(await self._build_container(obj, address, gid, tariff, now))

        return containers

    async def _fetch_tariffs(self, object_id: int) -> list[dict[str, Any]]:
        flt = f"Gefaess/Objekt/ObjekteId eq {object_id}"
        try:
            return _results(
                await self._get_with_retry(
                    "Gefaesstarife",
                    {
                        "$filter": flt,
                        "$expand": "Gefaess,Gefaess/Abfallart,Gefaess/Volumen,Gefaess/Chip,GefaesstarifArt",
                    },
                )
            )
        except BuergerportalAuthError:
            raise
        except BuergerportalError as err:
            _LOGGER.debug("Erweitertes $expand nicht möglich (%s), nutze einfaches", err)
            return _results(
                await self._get_with_retry(
                    "Gefaesstarife", {"$filter": flt, "$expand": "Gefaess,GefaesstarifArt"}
                )
            )

    async def _build_container(
        self,
        obj: dict[str, Any],
        address: str | None,
        gid: int,
        tariff: dict[str, Any],
        now: datetime,
    ) -> Container:
        gef = tariff.get("Gefaess") or {}
        art = tariff.get("GefaesstarifArt") or {}
        tariff_id = tariff.get("GefaesstarifeId")
        art_id = art.get("GefaesstarifArtenId")

        # Inklusiv-Leerungen laut Gebührentarif
        inclusive = inc_from = inc_to = None
        if art_id is not None:
            try:
                amounts = _results(
                    await self._get_with_retry(
                        "GefaesstarifBetraege",
                        {"$filter": f"GefaesstarifArt/GefaesstarifArtenId eq {art_id}"},
                    )
                )
            except BuergerportalAuthError:
                raise
            except BuergerportalError as err:
                _LOGGER.debug("GefaesstarifBetraege nicht verfügbar: %s", err)
                amounts = []
            chosen = None
            for amount in amounts:
                a_from = self._d(amount.get("GueltigVon"))
                a_to = self._d(amount.get("GueltigBis"))
                if (a_from is None or a_from <= now) and (a_to is None or a_to >= now):
                    chosen = amount
                    break
            if chosen is None and amounts:
                chosen = amounts[0]
            if chosen is not None:
                inclusive = chosen.get("InklusivLeerungen")
                inc_from = self._d(chosen.get("GueltigVon"))
                inc_to = self._d(chosen.get("GueltigBis"))

        emptyings = await self._fetch_emptyings(gid, tariff_id, tariff)

        volume_obj = gef.get("Volumen") if isinstance(gef.get("Volumen"), dict) else {}
        abfall_obj = gef.get("Abfallart") if isinstance(gef.get("Abfallart"), dict) else {}
        chip_obj = gef.get("Chip") if isinstance(gef.get("Chip"), dict) else {}

        return Container(
            container_id=gid,
            tariff_id=tariff_id,
            tariff_type_id=art_id,
            object_id=obj.get("ObjekteId"),
            object_number=obj.get("ObjektNr"),
            address=address,
            waste_type=abfall_obj.get("Name"),
            volume=volume_obj.get("VolumenWert"),
            is_bags=bool(volume_obj.get("IsSaecke")),
            tariff_name=art.get("Bezeichnung"),
            chip_number=chip_obj.get("ChipNr"),
            tariff_from=self._d(tariff.get("TarifVon")),
            tariff_to=self._d(tariff.get("TarifBis")),
            inclusive_per_year=inclusive,
            inclusive_from=inc_from,
            inclusive_to=inc_to,
            minimum_emptyings=tariff.get("MindestLeerungen"),
            emptyings=emptyings,
        )

    async def _fetch_emptyings(
        self, gid: int, tariff_id: int | None, tariff: dict[str, Any]
    ) -> list[Emptying]:
        raw: list[dict[str, Any]] = []
        try:
            raw = _results(
                await self._get_with_retry(
                    "LeerungenHistorie", {"gefaesseId": gid, "gefaesstarifeId": tariff_id}
                )
            )
        except BuergerportalAuthError:
            raise
        except BuergerportalError as err:
            _LOGGER.debug("LeerungenHistorie nicht verfügbar (%s), nutze Leerungen", err)
            flt = f"Gefaess/GefaesseId eq {gid}"
            t_from = self._d(tariff.get("TarifVon"))
            if t_from:
                flt += f" and DatumMod ge DateTime'{t_from.strftime('%Y-%m-%dT%H:%M:%S')}'"
            raw = _results(await self._get_with_retry("Leerungen", {"$filter": flt}))

        result: list[Emptying] = []
        for item in raw:
            when = self._d(item.get("DatumMod"))
            if when is None:
                continue
            weight = item.get("GewichtMod")
            try:
                weight = float(weight) if weight not in (None, "") else None
            except (TypeError, ValueError):
                weight = None
            result.append(Emptying(date=when, weight=weight))
        result.sort(key=lambda e: e.date, reverse=True)
        return result

    @staticmethod
    def _format_address(obj: dict[str, Any]) -> str | None:
        street = _nav(obj, "Strasse", "Name")
        town = _nav(obj, "Strasse", "Ort", "Name")
        number = obj.get("HausNr")
        suffix = obj.get("HausNrZus") or ""
        parts = []
        if street:
            parts.append(f"{street} {number or ''}{suffix}".strip())
        if town:
            parts.append(town)
        return ", ".join(parts) or obj.get("ObjektNr")
