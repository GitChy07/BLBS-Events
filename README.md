# BLBS-Events

> **Modul-133-Projektarbeit** – Regionale Veranstaltungen in Baselland und Basel-Stadt auf einen Blick.

---

## Projektbeschreibung

BLBS-Events ist eine rein clientseitige Webanwendung (HTML5 · CSS3 · JavaScript / jQuery · Bootstrap 5), die dem Nutzer ermöglicht:

- **Regionale Events** (Dorffeste, Märkte, Konzerte, Kulturveranstaltungen) in den Kantonen Basel-Landschaft und Basel-Stadt zu suchen
- Die **Distanz** zwischen dem eingegebenen Ort und dem Veranstaltungsort zu berechnen (Haversine-Formel)
- **ÖV-Verbindungen** zum Veranstaltungsort abzurufen
- Interessante Events in einer persönlichen **Merkliste** (localStorage) zu speichern

---

## Verwendete APIs

| API | Zweck | URL |
|-----|-------|-----|
| **Swisstopo GeoAdmin** | Ortssuche & Koordinaten (Geo-Kodierung) | `https://api3.geo.admin.ch/rest/services/api/SearchServer` |
| **Eventfrog Public API** / **Open Data BS** | Eventdaten für BL & BS | `https://api.eventfrog.net/public/v1/events` / `https://data.bs.ch` |
| **OpenTransport** | ÖV-Verbindungen (Fahrplan) | `https://transport.opendata.ch/v1/connections` |

---

## Events filtern

In der Eventsuche kannst du Kategorie, Datum und «Uhrzeit ab» kombinieren. Starte die Suche mit dem Button oder einem Ortsvorschlag. Die Karte bietet dieselben drei Filter für die gesamte Region und reagiert sofort. Sie zählt Veranstaltungen und Orte getrennt. «Filter zurücksetzen» betrifft nur die Karte.

Beide Ansichten speichern ihre Auswahl getrennt. Ohne Datum sind alle geladenen Veranstaltungstage möglich. Bei gesetzter Uhrzeit werden nur Events mit bekannter Startzeit ab der gewählten Minute angezeigt.

## Einstieg ins Fachgespräch

Mit [KOMPETENZEN.md](KOMPETENZEN.md) kannst du die 18 Kompetenzen an einer Suche durchgehen. Im [Prüfprotokoll](PRUEFPROTOKOLL.md) stehen der Vorher-Nachher-Vergleich, die Validierung und bekannte Grenzen.

Folge für eine Suche zuerst [der Eingabe](js/core/events.js), dann [der Ortssuche und dem Eventabruf](js/core/search.js) und zuletzt [der Ergebnisliste](js/core/results.js).

## Start mit XAMPP

1. Lege das Projekt unter `htdocs/BLBS-Events` ab und starte Apache.
2. Öffne [BLBS-Events lokal](http://localhost/BLBS-Events/) im Browser. Die ES-Module brauchen einen Webserver mit JavaScript-MIME-Typ. Ein Doppelklick auf die HTML-Datei kann am lokalen Dateizugriff scheitern.
3. Suche nach Basel, wähle einen Treffer und öffne die ÖV-Details. Bibliotheken und externe Datenquellen benötigen eine Internetverbindung.

Der bestehende Cloudflare Worker vermittelt Anfragen an Eventfrog. Ohne lokale Konfiguration kann der Browser für `js/config.js` einen 404 melden. Die Anwendung startet trotzdem. Für eine lokale Kopie der unveränderten Vorlage genügt in PowerShell bei fehlender Datei

```powershell
if (-not (Test-Path js/config.js)) { Copy-Item js/config.example.js js/config.js }
```

Die Vorlage ist optional. Vertrauliche Schlüssel gehören auf den Worker. Browserdateien und Anfragen können eingesehen werden, auch wenn Git die Datei ignoriert. Der Worker wird separat betrieben, sein Quellcode liegt hier nicht vor.

## Wo finde ich was?

| Pfad | Aufgabe |
|---|---|
| [index.html](index.html) und [css/style.css](css/style.css) | Bootstrap-Grundgerüst und eigene Gestaltung |
| [js/core/init.js](js/core/init.js) | Einstieg, gespeicherte Suche und Eventhandler |
| [js/core/](js/core/) | Formularaktionen, Zustand, Ergebnisse und Merkliste |
| [js/api/](js/api/) | GeoAdmin, Eventfrog, Veranstaltungsorte, Basel-Stadt und ÖV |
| [js/views/](js/views/) | DOM, Karten der Ergebnisliste, Details, Dialoge und Animationen |
| [js/helpers/](js/helpers/) | Daten der Anbieter vereinheitlichen, Preise, Datum und Folgeseiten |
| [js/extras/](js/extras/) | Vorschläge, Distanz, Filter und [Kartenansicht](js/extras/map/) |
| [data/](data/) | Lokale Kantonsgrenzen und Kartendetails |

Der Browser löst die relativen `import`-Pfade selbst auf. Es gibt keinen Build-Schritt. Die alte Sicherung `js/app.js.bak` wird nicht geladen. Beschränke die VS-Code-Suche auf `js/**/*.js`, wenn du nur aktiven JavaScript-Code sehen willst.

## Verwendete Bibliotheken (CDN)

| Bibliothek | Version | Einbindung |
|------------|---------|------------|
| Bootstrap CSS | 5.3.3 | `<head>` |
| Bootstrap Icons | 1.11.3 | `<head>` |
| jQuery (full, min) | 3.7.1 | Ende `<body>` |
| Bootstrap JS Bundle | 5.3.3 | Ende `<body>` |
| MapLibre GL | 5.16.0 | CSS im Kopf, JS vor dem Einstiegspunkt |

---

## Autor

**Naim Chowdhury** – Modul 133, BBZBL, 2026

---

## Lizenz

Dieses Projekt wurde im Rahmen einer Schularbeit erstellt. Alle verwendeten APIs unterliegen ihren jeweiligen Nutzungsbedingungen.
