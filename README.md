# Bürgerportal Abfall (Leerungen) für Home Assistant

Inoffizielle Integration für die Bürgerportale `*.buergerportal.digital`, z. B. das des AWV Groß-Gerau.
Sie zeigt für jede Tonne, wie oft sie in diesem Jahr schon geleert wurde und wie viele kostenlose
(inklusive) Leerungen noch übrig sind. Die Werte werden genauso berechnet wie im Portal unter „Leerungen“.

## Sensoren je Tonne
| Sensor | Bedeutung |
|---|---|
| Leerungen dieses Jahr | getätigte Leerungen im laufenden Jahr |
| Inklusive Leerungen dieses Jahr | im Tarif enthaltene Leerungen (anteilig, wenn der Tarif erst im Lauf des Jahres beginnt) |
| Verbleibende kostenlose Leerungen | inklusive minus getätigte (nicht unter 0) |
| Kostenpflichtige Zusatzleerungen | Leerungen über das Inklusiv-Kontingent hinaus |
| Letzte Leerung | Zeitpunkt; im Attribut `leerungen` stehen die letzten 20 Leerungen |

## Abfuhrkalender
Zusätzlich gibt es den Kalender **„Abfuhrkalender“** mit allen Abfuhrterminen aus dem Portal.
Bei Tonnen mit Chip steht der Leerungsstand im Titel, z. B. `Restmüll 3/12`
(3 Leerungen von 12 inklusiven). Termine ohne Zählung (z. B. Papier, LVP) heißen einfach `Papier`, `LVP`.
Damit passt er direkt zur TrashCard (`use_summary: true`).

## Dashboard-Karte
Die Integration bringt eine eigene Karte im Bubble-Card-Stil mit (wird automatisch geladen):
```yaml
type: custom:buergerportal-abfall-card
title: Abfall
tap_action: "#Kalender"   # optional, sonst Details des Sensors
```
Sie zeigt je Abfallart Restzeit, Datum und – bei gezählten Tonnen – einen Balken mit den
Leerungen. Ohne `entities` werden alle Sensoren „Nächste Abholung“ automatisch verwendet.

## Abfallarten umbenennen
*Einstellungen → Geräte & Dienste → Bürgerportal Abfall → Konfigurieren*: Für jede Abfallart lässt sich
ein eigener Anzeigename und eine Farbe vergeben (z. B. `Biomüll` → `Bio`, `LVP` → `Verpackung`). Beides gilt für den
Kalender, die Geräte, die Sensoren und die Abfall-Karte.

## Installation
1. Diesen Ordner als GitHub-Repo anlegen und in Home Assistant als benutzerdefiniertes Repository hinzufügen,
   **oder** den Ordner `custom_components/buergerportal_abfall` nach `/config/custom_components/` kopieren.
2. Home Assistant neu starten.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen → „Bürgerportal Abfall“*.
4. Objekt-Nummer und Passwort eingeben (wie beim Login im Portal; das Passwort steht auf dem Gebührenbescheid).

### Alternativ: Zugangsdaten in `secrets.yaml`
`configuration.yaml`:
```yaml
buergerportal_abfall:
  - object_number: !secret abfall_objekt_nr
    password: !secret abfall_passwort
```
`secrets.yaml`:
```yaml
abfall_objekt_nr: "123456"
abfall_passwort: "dein-passwort"
```
Nach dem Neustart wird der Eintrag automatisch angelegt. Das Passwort wird dabei **nicht** in der
Integrations-Konfiguration gespeichert, sondern bei jedem Start aus `secrets.yaml` gelesen.

Die Daten werden alle 6 Stunden abgefragt.

## Technik
Das Portal nutzt eine OData-v2-Schnittstelle unter `/api/`. Anmeldung: `IdZumLogin` → `PruefePasswort`
(Passwort als MD5, wie im Portal), danach wird das Token im Header `API` mitgeschickt. Ausgewertet werden
`Gefaesstarife`, `GefaesstarifBetraege` (InklusivLeerungen) und `LeerungenHistorie`.

## Designs

Die Karte folgt dem Stil-Umschalter (`hc-style-card`) und lässt sich im Editor einzeln einstellen: Dunkel, Hell, OLED, Smart Mirror, Frosted Glass, Frosted Hell, Liquid Glass, Window Glow (`design:`).
