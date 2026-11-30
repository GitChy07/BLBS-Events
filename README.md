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
| **Eventfrog Public API** / **Open Data BS** | Eventdaten für BL & BS | `https://eventfrog.ch/api/...` / `https://data.bs.ch` |
| **OpenTransport** | ÖV-Verbindungen (Fahrplan) | `https://transport.opendata.ch/v1/connections` |

---

## Projektstruktur

```
BLBS-Events/
├── index.html              ← Haupt-HTML (einzige HTML-Seite)
├── css/
│   └── style.css           ← Eigene CSS-Ergänzungen (minimal)
├── js/
│   ├── config.example.js   ← Vorlage für API-Keys (im Repo)
│   ├── config.js           ← Lokale API-Keys (NICHT im Repo, via .gitignore)
│   └── app.js              ← Haupt-Applikationslogik (jQuery)
├── .gitignore
└── README.md
```

---

## Setup / Ersteinrichtung

### Voraussetzungen

- Moderner Browser (Chrome, Firefox, Edge, Safari) mit aktiviertem JavaScript
- Lokaler Webserver (z. B. **XAMPP** / MAMP / VS Code Live Server) – für CORS-freie API-Calls empfohlen

### Schritt 1 – Repository klonen

```bash
git clone https://github.com/GitChy07/BLBS-Events
cd BLBS-Events
```

### Schritt 2 – Konfigurationsdatei anlegen

Die Datei `js/config.js` ist über `.gitignore` vom Repo ausgeschlossen und muss lokal erstellt werden:

```bash
cp js/config.example.js js/config.js
```

Öffne danach `js/config.js` und ersetze `DEIN_API_KEY_HIER` durch deinen echten **Eventfrog API-Key**:

```js
const CONFIG = {
  EVENTFROG_API_KEY: "dein-echter-api-key"
};
```

> **Achtung:** Committe `js/config.js` niemals ins Git-Repository!

### Schritt 3 – Anwendung starten

Öffne `index.html` über deinen lokalen Webserver (z. B. `http://localhost/BLBS-Events/`).

---

## Verwendete Bibliotheken (CDN)

| Bibliothek | Version | Einbindung |
|------------|---------|------------|
| Bootstrap CSS | 5.3.3 | `<head>` |
| Bootstrap Icons | 1.11.3 | `<head>` |
| jQuery (full, min) | 3.7.1 | Ende `<body>` |
| Bootstrap JS Bundle | 5.3.3 | Ende `<body>` |

---

## Autor

**Naim Chowdhury** – Modul 133, BBZBL, 2026

---

## Lizenz

Dieses Projekt wurde im Rahmen einer Schularbeit erstellt. Alle verwendeten APIs unterliegen ihren jeweiligen Nutzungsbedingungen.
