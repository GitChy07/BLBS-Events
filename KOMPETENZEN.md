# BLBS-Events · Fachgespräch Modul 133

**Start in fünf Minuten.** Öffne [die App lokal](http://localhost/BLBS-Events/), drücke F12 und suche nach Basel. Erkläre zuerst [den Ablauf](#suche) mit eigenen Worten. Zeige dann im Netzwerk eine Antwort, im DOM eine daraus erzeugte Karte und im Speicher die letzte Suche. Die Zahlen in der Tabelle führen zu den Übungsfragen.

| Kompetenz | Lernziel | Einschätzung | Schnellster Einstieg |
|---|---|---|---|
| [C1](#c1) | Kommentare | erfüllt | [js/core/selection.js](js/core/selection.js#L15) |
| [C2](#c2) | Coding-Standards | erfüllt | [js/views/form.js](js/views/form.js#L10) |
| [C3](#c3) | Versionierung | teilweise erfüllt | [.gitignore](.gitignore#L1) |
| [C4](#c4) | Validierung | erfüllt | [index.html](index.html#L359) |
| [C5](#c5) | Funktionen | erfüllt | [js/core/search.js](js/core/search.js#L17) |
| [C6](#c6) | Eventhandler | erfüllt | [js/core/events.js](js/core/events.js#L27) |
| [C7](#c7) | DOM ändern | erfüllt | [js/views/details.js](js/views/details.js#L44) |
| [C8](#c8) | Sichtbarkeit | erfüllt | [js/views/details.js](js/views/details.js#L55) |
| [C9](#c9) | Asynchrone Abfrage | erfüllt | [js/api/geoadmin.js](js/api/geoadmin.js#L58) |
| [C10](#c10) | Drei APIs | erfüllt | [js/api/eventfrog.js](js/api/eventfrog.js#L25) |
| [C11](#c11) | Fehlermeldungen | erfüllt | [js/core/location.js](js/core/location.js#L20) |
| [C12](#c12) | Animationen | erfüllt | [js/views/cards.js](js/views/cards.js#L166) |
| [C13](#c13) | Bootstrap | erfüllt | [index.html](index.html#L218) |
| [C14](#c14) | jQuery | erfüllt | [js/views/bookmarks.js](js/views/bookmarks.js#L16) |
| [C15](#c15) | Responsives Layout | erfüllt | [css/style.css](css/style.css#L174) |
| [C16](#c16) | JSON darstellen | erfüllt | [js/views/transport.js](js/views/transport.js#L72) |
| [C17](#c17) | WebStorage | erfüllt | [js/core/storage.js](js/core/storage.js#L14) |
| [C18](#c18) | Wiederherstellung | erfüllt | [js/core/init.js](js/core/init.js#L54) |

**So liest du die Einschätzung.** «Erfüllt» bedeutet hier, dass du die Umsetzung am Projekt zeigen kannst. Die mündliche Beurteilung bleibt bei der Lehrperson. «Teilweise erfüllt» bezeichnet einen begrenzten Nachweis. «Offen» wäre ein fehlender Nachweis. Die Tests stehen im [Prüfprotokoll](PRUEFPROTOKOLL.md).

**Grundlage.** Dein Kompetenzraster in `m133-unterlagen/`, Blatt `Tabelle1`, ordnet A- und C-Kompetenzen fünf Themenblöcken zu (Zeilen 7, 9, 11, 13 und 15). Die konkreten Verknüpfungen unten sind Lernhilfen. Das Raster gibt keine feste Paarung für jede einzelne C-Nummer vor. Der Projektantrag nennt für den Neustart Standort, Radius, Merkliste und aktuelle Events. Die Schulunterlagen bleiben lokal.

**In VS Code.** Öffne mit Strg+Umschalt+F die globale Suche, schalte reguläre Ausdrücke aus und suche z. B. nach `[C9]`. Mit dem Dateifilter `js/**/*.js` siehst du nur den aktiven JS-Bereich und die Konfigurationsvorlage. Mit F12 auf einem Funktionsnamen springst du zur Definition.

- **HOCH** – Übe, eine Eingabe, eine Entscheidung und die sichtbare Folge zu erklären.
- **MITTEL** – Bei `[HILFSFUNKTION]` genügen zunächst Eingaben, Rückgabewert und Zweck.
- **NIEDRIG** – Bei `[EXTRA]` ist die technische Vertiefung optional. Die Ortsvorschläge eignen sich trotzdem gut für C6 und C9.
- **C3 und C4** – Die Nachweise sind Git-Verlauf und Validierungsbericht. Ein Kommentar allein belegt beides nicht.

<a id="suche"></a>
## Eine Eventsuche von der Eingabe bis zum Refresh

**Sprechprobe.** «Beim Absenden stoppe ich das normale Formularverhalten. Ich brauche zuerst die Koordinaten des Orts. Sobald sie da sind, frage ich Eventfrog über den Worker an. Ich wandle die Antwort in einheitliche Eventobjekte um. Damit kann ich dieselbe Ansicht auch für Basel-Stadt verwenden. Ich speichere die Suche, filtere und sortiere die Treffer und erzeuge die Karten im DOM. Beim Neuladen frage ich die Events erneut ab.»

```mermaid
flowchart TD
    S["Formular absenden"] --> H["bindEvents · preventDefault"]
    H --> V{"Ort eingegeben?"}
    V -->|Nein| I["Eingabefeld markieren"]
    V -->|Ja| Q["handleSearchSubmit → searchLocation"]
    Q --> G["requestLocations · GeoAdmin"]
    G --> P{"Ort in BL oder BS?"}
    P -->|Fehler oder nein| X["Ladeanzeige beenden und Meldung zeigen"]
    P -->|Ja| L["Koordinaten in appState"]
    A["Vorschlag ausgewählt"] --> D["handleAutocompleteSelect · Auswahl speichern"]
    D --> L
    L --> E["fetchEventfrog · Worker"]
    E -->|Events| M["Orte ergänzen, Daten vereinheitlichen und Filter prüfen"]
    E -->|Fehler oder leer| B["fetchOpenDataBS · 100074"]
    M -->|Keine passenden Events| B
    M -->|Treffer| R["onEventsLoaded"]
    B -->|Antwort| N["normalizeBaselEvents und Filter prüfen"]
    B -->|Fehler| X
    N -->|Leer| X
    N -->|Treffer| R
    R --> T["Suchzustand speichern · saveStateToStorage"]
    T --> F["applyFiltersAndSort"]
    F --> K["DOM · Tags, Trefferzahl und Karten mit fadeIn"]
    K -->|Details| O["showSelectedEvent → ÖV bei passendem Ziel"]
    O --> U["Tabelle oder Hinweis"]
    K -->|Merken| W["Eventdaten zur Merkliste hinzufügen oder entfernen"]
    K -->|Tag oder Sortierung| J["Auswahl speichern"]
    J --> F
    Z["Refresh · initApp"] --> Y["localStorage lesen und Formular füllen"]
    Y -->|Gültige letzte Suche| E
```

1. **Start.** [index.html](index.html) lädt die Bibliotheken und [init.js](js/core/init.js). `import` holt benannte Funktionen aus anderen Dateien, `export` gibt sie frei. Module teilen sich das Objekt [appState](js/core/state.js). `ready(initApp)` registriert die Funktion. `initApp()` würde sie sofort ausführen.
2. **Eingabe.** [bindEvents](js/core/events.js) liest `val().trim()`. Bei leerem Text stoppt `return`. [handleSearchSubmit](js/core/search.js) setzt Kategorie, Radius, Datum und früheste Uhrzeit und entfernt alte Tags. [searchLocation](js/core/location.js) startet die Ortssuche.
3. **Ort.** [requestLocations](js/api/geoadmin.js) schickt `searchText`, `type`, `origins` und `limit`. jQuery verarbeitet den JSON-Text. `map(parseGeoAdminLocation)` liest `attrs.lat`, `attrs.lon` und das Label. Ungültige Treffer ergeben `null` und verschwinden mit `filter(Boolean)`. Der erste passende Ort bestimmt die Suche. Bei [Autovervollständigung](js/extras/autocomplete.js) erfolgt die Anfrage schon nach 250 ms Tipp-Pause. Ein ausgewählter Vorschlag liefert die Koordinaten direkt.
4. **Events.** [fetchEventfrog](js/api/eventfrog.js) baut aus Ort, Radius und Datum eine URL. Der Browser fragt den Worker an. Die Ziel-URL ist ein kodierter Parameter. [fetchEventfrogLocations](js/api/venues.js) ergänzt bei Bedarf die Veranstaltungsorte. Die Orts-IDs werden gruppiert, damit dieselbe Adresse nicht mehrmals angefragt wird.
5. **Gemeinsame Form.** [normalizeEventfrogEvents](js/helpers/eventfrog.js) verarbeitet Titel, Preis, Zeit, Ort und Tags. Die [Luftlinie](js/extras/distance.js) wird nur bei vorhandenen Koordinaten berechnet. Die Liste schliesst abgesagte Events aus. Beim Nachfiltern von Eventfrog gilt eine Toleranz von 25 % auf den Radius. Ohne genaue Position zeigt die Liste einen Umkreishinweis. Die Karte verlangt echte Koordinaten.
6. **Ersatzquelle.** Bei Fehlern, leerer Antwort oder fehlenden passenden Treffern lädt [fetchOpenDataBS](js/api/basel.js) aktuelle Termine mit Standort. [normalizeBaselEvents](js/helpers/basel.js) übersetzt `name`, `geo_point_2d` und weitere Felder in dieselbe Form. Hier gilt der eingestellte Radius ohne Zuschlag. Die Liste lädt pro Quelle die erste Seite mit höchstens 100 Datensätzen. Die [Karte](js/extras/map/map.js) holt beide Quellen parallel und lädt Folgeseiten.
7. **Speichern vor der Anzeige.** [onEventsLoaded](js/core/results.js) übernimmt die Daten und entfernt nicht mehr verfügbare Tags. [saveStateToStorage](js/core/storage.js) speichert unter `blbsEventsState` eine Kopie mit leeren Trefferlisten. Danach folgen Quellenhinweis und `applyFiltersAndSort`. Falls der Speicher gesperrt ist, läuft die Anzeige weiter.
8. **DOM.** Die [Filter](js/extras/filters.js) prüfen nach der Vorauswahl alle aktiven Tags. Die Sortierung arbeitet auf einer Kopie. `displayedEvents` enthält die sichtbare Reihenfolge. [renderEvents](js/views/cards.js) leert den Container und hängt Karten an. Ein Klick nutzt `data-event-index`. Ein Index ändert sich durch Sortieren, eine Event-ID bleibt dabei gleich.
9. **Nach der Anzeige.** [showSelectedEvent](js/core/selection.js) öffnet das Detail und startet bei unterschiedlichem Start und Ziel die [ÖV-Anfrage](js/api/transport.js). [toggleBookmarkState](js/core/bookmarks.js) speichert die gemerkten Eventdaten und ihre ID sofort. [Filteraktionen](js/core/filterActions.js) speichern ebenfalls und nutzen die vorhandenen Treffer. Eine Radiusänderung startet dagegen eine neue Anfrage. Beim Refresh führt `initApp` die gespeicherte Suche mit aktuellen Daten aus.

### Wie grenzt die Karte die Treffer ein?

**Live-Demo für C5, C6, C7, C17 und C18.** Suche einen Ort mit Datum und wechsle zur Karte. Wähle dort eine Kategorie, einen Tag und eine Uhrzeit. Beobachte die Zahl über der Karte und öffne einen Marker mit mehreren Events. Setze die Kartenfilter zurück und wechsle zur Liste. Das Suchdatum der Liste bleibt erhalten.

1. [initMapFilters](js/extras/map/map.js) kopiert die Kategorien des Suchformulars. Bei `change` übernimmt `updateMapFilters` die drei Werte in `appState.mapFilters`. Diese Auswahl wird getrennt von der Ortssuche gesichert.
2. [filterEventsByOptions](js/extras/filters.js) verwendet `filter`. Der Callback prüft für jedes Event alle ausgefüllten Felder. Ein einziges `false` schliesst es aus. Das ursprüngliche Array bleibt für das Zurücksetzen erhalten.
3. Die Liste sendet den gewählten Tag als Startdatum an Eventfrog oder fragt bei Basel-Stadt den genauen `tag_datum` ab. Danach prüfen beide Quellen die Auswahl lokal. Die Karte lädt regionale Daten unabhängig von der Ortssuche. Jeder Filterwechsel nutzt diese Daten direkt.
4. [readEventDate](js/helpers/format.js) beachtet die Schweizer Zeitzone. Bei einem durchgehenden Event zählen Start- und Endtag mit. Sind einzelne Termine aus Basel-Stadt bekannt, zählen nur diese Tage. «Uhrzeit ab» vergleicht die Startzeit einschliesslich der gewählten Minute. Events ohne bekannte Startzeit fallen bei gesetzter Uhrzeit weg.
5. `renderPins` gruppiert passende Events innerhalb der Kantonsgrenzen nach Koordinaten. Zwei passende Konzerte in derselben Halle ergeben zwei Events und einen Marker. `initApp` übernimmt nach F5 die getrennten Filter und leert vergangene Datumswerte.

**Übung mit Haltepunkten.** Setze in den DevTools je einen Haltepunkt bei `handleSearchSubmit`, im `success` von `requestLocations`, in `onEventsLoaded` und bei `$container.append($card)`. Tippe Basel und drücke Enter ohne Auswahl. Sag vor jedem Fortsetzen voraus, ob gerade Text, Koordinaten, Eventobjekte oder HTML vorliegen. Wiederhole es mit einer Vorschlagsauswahl. Dann wird der erste Haltepunkt übersprungen.

<a id="c1"></a>
## C1 · Kommentare

**JavaScript-Code kommentieren.**

Einschätzung **erfüllt**

[js/core/selection.js](js/core/selection.js#L15) · `handleSelectEvent` und [appState](js/core/state.js)

```js
// [C1] Nach dem Sortieren kann Platz 0 ein anderes Event sein.
// Darum gilt der Kartenindex nur für die aktuell angezeigte Liste.
const evt = appState.displayedEvents[displayedIndex];
```

Der Kommentar erklärt eine Entscheidung. Nach einer Sortierung gehört die erste Karte möglicherweise zu einem anderen Event. Der Klick muss deshalb die angezeigte Reihenfolge verwenden.

- **Das muss ich erklären können.** `//` gilt bis zum Zeilenende. `/* … */` umfasst mehrere Zeilen. Gute Kommentare halten die Absicht und wichtige Annahmen fest.
- **Vertiefung.** JSDoc beschreibt Parameter und Rückgaben, etwa bei [sortEvents](js/extras/filters.js).
- **Live zeigen.** Sortiere einmal nach Titel und einmal nach Datum. Öffne jeweils die erste Karte und zeige die kommentierte Stelle.
- **A-Bezug.** A1 betrifft JavaScript-Grundlagen. Mit A2 kannst du ergänzen, was der Parameter `displayedIndex` bedeutet.

**Warum kommentierst du hier?**

Der Grund für die zweite Liste ist aus dem Arrayzugriff allein schwer ersichtlich. Der Kommentar warnt vor einer Verwechslung.

**Kann eine Erklärung veralten?**

Ja. Wenn ich die Sortierung ändere, prüfe ich den Kommentar gleich mit.

<a id="c2"></a>
## C2 · Coding-Standards

**Grundlegende Coding-Standards einhalten.**

Einschätzung **erfüllt**

[js/views/form.js](js/views/form.js#L10) · `clampRadius` und die Konstanten in [state.js](js/core/state.js)

```js
export function clampRadius(value) {
  const radius = parseInt(value, 10);
  if (Number.isNaN(radius)) return 10;
  if (radius < 1) return 1;
  if (radius > 50) return 50;
  return radius;
}
```

Der Name beschreibt das Begrenzen des Radius. Die Prüfungen stehen untereinander, jede ungültige Eingabe hat ein eindeutiges Ergebnis. Für lesbare Blöcke verwende ich zwei Leerzeichen, geschweifte Klammern und gleichartige Namen.

- **Das muss ich erklären können.** Variablen und Funktionen in camelCase, feste Konfigurationswerte wie `STORAGE_KEY` in Grossbuchstaben. `const` verhindert Neuzuweisung, `let` erlaubt sie. Beide sind blockgebunden.
- **Vertiefung.** Ein Linter könnte weitere Konventionen automatisch prüfen.
- **Live zeigen.** Trage 60 ein und verlasse das Radiusfeld. Zeige, warum 50 erscheint. Lösche den Wert und erkläre die Vorgabe 10.
- **A-Bezug.** A1 behandelt Variablen, Datentypen, Bedingungen und Gültigkeitsbereiche.

**Warum ist appState trotz Änderungen const?**

Der Verweis bleibt derselbe. Ich darf weiterhin Eigenschaften des Objekts ändern.

**Wozu dient die 10 bei parseInt?**

Sie legt die Zahlenbasis fest. Die separate 10 im ersten return ist der Standardradius.

<a id="c3"></a>
## C3 · Versionierung

**Code mit einem geeigneten Tool versionieren und Änderungen lückenlos dokumentieren.**

Einschätzung **teilweise erfüllt**

[.gitignore](.gitignore#L1) · Git-Verlauf, Ausnahmen in `.gitignore` und [Änderungsnachweis](PRUEFPROTOKOLL.md)

```text
# Lokale Konfiguration (enthält API-Keys – nie ins Repo!)
js/config.js
```

Git speichert zusammengehörige Änderungen als Commits. Der Ausschnitt zeigt die Grenze der Versionierung. Die lokale Konfiguration wird ignoriert. Der Umbau ist ab `ef5f317` nachvollziehbar. Aus älteren, teils knappen Commit-Texten kann ich keine lückenlose Dokumentation aller früheren Entscheidungen ableiten.

- **Das muss ich erklären können.** `git status` zeigt den Arbeitsstand, `git add` stellt Änderungen bereit, `git commit` versioniert sie lokal. `git log` zeigt den Verlauf, `git diff` vergleicht Stände.
- **Vertiefung.** Branches, Tags und Remote-Strategien sind für diese Demo zweitrangig.
- **Live zeigen.** Zeige `git log --oneline -6`, `git show --stat ef5f317` und `git diff 515fe40 ef5f317 -- index.html`. Erkläre eine konkrete Änderung der Script-Einbindung.
- **A-Bezug.** Im Grundlagenblock steht A1. Es gibt keine eigene A-Nummer für Git. Zeige einen nachvollziehbaren Unterschied im JavaScript als Anwendungsbeispiel.

**Ist ein Commit bereits auf GitHub?**

Er ist zunächst lokal. Ein Push überträgt Commits zu einem Remote.

**Beweist .gitignore, dass nie ein Schlüssel veröffentlicht wurde?**

Nein. Die Regel verhindert üblicherweise die Aufnahme einer unversionierten Datei. Sie verändert keine alten Commits.

<a id="c4"></a>
## C4 · Validierung

**HTML und CSS mit geeigneten Tools validieren und fehlerfreien generierten HTML- und CSS-Code nachweisen.**

Einschätzung **erfüllt**

[index.html](index.html#L359) · `detailImageWrap`, [showEventDetails](js/views/details.js), [style.css](css/style.css) und [Prüfprotokoll](PRUEFPROTOKOLL.md)

```html
<div id="detailImageWrap" class="d-none bg-light border-bottom text-center overflow-hidden" style="max-height: 260px;">
  <!-- [C8] Erst bei vorhandener Bildadresse erzeugt showEventDetails ein img. -->
</div>
```

Der frühere Bildplatzhalter hatte keine Bildquelle. Jetzt bleibt nur der Behälter im Dokument. JavaScript erzeugt ein Bild bei vorhandener URL. Der Nu HTML Checker prüfte auch CSS und sieben gespeicherte DOM-Zustände. Die geprüften Eingaben ergaben keine Meldungen.

- **Das muss ich erklären können.** Quelltext und laufender DOM unterscheiden sich. Prüfe beide, lies die Fundstelle, korrigiere sie und wiederhole die Prüfung.
- **Vertiefung.** Die maschinenlesbare JSON-Ausgabe des Prüfers erleichtert spätere automatisierte Kontrollen.
- **Live zeigen.** Zeige den Prüfbefehl im Protokoll. Vergleiche im Browser den leeren Behälter vor der Suche mit einem Detail samt Bild. Speichere den DOM lokal und validiere ihn erneut.
- **A-Bezug.** A1 ist der gemeinsame Grundlagenblock. A3 und A4 erklären zusätzlich, warum sich die erzeugte Ansicht vom ursprünglichen HTML unterscheidet. Einen eigenen A-Punkt zur Validierung gibt es nicht.

**Warum genügt die Startseite allein nicht?**

Die Ergebniskarten und die ÖV-Tabelle entstehen erst nach dem Abruf. Fehler darin würden sonst fehlen.

**Beweist ein fehlerfreier Bericht die Funktion der API?**

Nein. Dafür teste ich echte und simulierte Antworten im Browser.

<a id="c5"></a>
## C5 · Funktionen

**Code in sinnvollen Funktionen zusammenfassen.**

Einschätzung **erfüllt**

[js/core/search.js](js/core/search.js#L17) · `updateSearchOptions`, [clampRadius](js/views/form.js) und [normalizeStartTime](js/helpers/format.js)

```js
function updateSearchOptions({ radius, category, eventDate, earliestTime }) {
  appState.radius     = clampRadius(radius);
  appState.category   = category || 'all';
  appState.eventDate  = eventDate;
  appState.earliestTime = normalizeStartTime(earliestTime);
}
```

Beide Suchwege brauchen dieselben Optionen. Die geschweiften Klammern im Parameter lesen vier Eigenschaften eines einzigen Objekts aus. Die Funktion aktualisiert `appState` und hat keinen ausdrücklichen Rückgabewert.

- **Das muss ich erklären können.** Deklaration, Aufruf, Parameter, Argument und Rückgabewert. `clampRadius` berechnet einen Wert, `updateSearchOptions` verändert den gemeinsamen Zustand.
- **Vertiefung.** Destrukturierung ist eine Kurzform für wiederholte Zugriffe wie `options.radius`.
- **Live zeigen.** Setze einen Haltepunkt in `updateSearchOptions`. Suche einmal per Formular und einmal über einen Vorschlag. Vergleiche die vier Werte des übergebenen Objekts.
- **A-Bezug.** A2 verlangt Aufbau und Fachbegriffe einer Funktion. A1 hilft beim Erklären der Objektfelder.

**Was ist der Unterschied zwischen Parameter und Argument?**

`value` in der Deklaration von `clampRadius` ist ein Parameter. Beim Aufruf `clampRadius(60)` ist 60 das Argument.

**Was passiert ohne return?**

Eine normale Funktion liefert dann `undefined`. Ihre Änderungen am Zustand bleiben bestehen.

<a id="c6"></a>
## C6 · Eventhandler

**Sinnvolle Eventhandler einsetzen.**

Einschätzung **erfüllt**

[js/core/events.js](js/core/events.js#L27) · `bindEvents`, `bindResults`, [Suchformular](index.html#L125) und [bindAutocomplete](js/extras/autocomplete.js)

```js
$('#searchForm').on('submit', function (e) {
  e.preventDefault();
  closeAutocomplete();

  const query = $('#locationInput').val().trim();

  if (!query) {
    $('#locationInput').addClass('is-invalid');
    return;
  }
  $('#locationInput').removeClass('is-invalid');

  if (!document.getElementById('eventDate').reportValidity()) return;
  handleSearchSubmit(query, getSearchOptions());
});
```

jQuery registriert eine Funktion für das Absenden. Der Browser löst das Ereignis auch bei Enter aus. `preventDefault()` unterbindet die normale Formularnavigation. Die Anwendung liest die Eingabe selbst.

- **Das muss ich erklären können.** `submit`, `input`, `change` und `click` unterscheiden. Beim Bubbling steigt ein Event zu Elternknoten auf. Dadurch kann der bestehende Container Klicks auf später eingefügte Karten verarbeiten.
- **Vertiefung.** Die Tippverzögerung mit `setTimeout` spart Anfragen. Bei der Karte gibt es ausserdem ein eigenes Ereignis `blbs:openMapEvent`.
- **Live zeigen.** Drücke Enter im Ortsfeld. Klicke danach auf das Merksymbol einer Karte. Es öffnet sich kein Detail. Zeige dazu den delegierten Handler für `.bookmark-card-btn`.
- **A-Bezug.** A5 verbindet Handler mit Elementen, A6 benennt die Auslöser und A7 erklärt Ausbreitung und Standardverhalten.

**Was unterscheidet stopPropagation von preventDefault?**

Das erste stoppt die Weitergabe des Ereignisses. Das zweite verhindert die Standardaktion, zum Beispiel das Abschicken des Formulars durch den Browser.

**Warum hängt der Handler am Container?**

Er existiert schon beim Start und bleibt auch nach einem neuen Suchergebnis bestehen. Direkte Handler an jeder Karte müsste ich erneut einrichten.

<a id="c7"></a>
## C7 · DOM ändern

**Informationen ausschliesslich im DOM ändern.**

Einschätzung **erfüllt**

[js/views/details.js](js/views/details.js#L44) · `showEventDetails`, [Detailfelder](index.html#L367) und [updateResultsMeta](js/views/filters.js)

```js
$('#detailDate').text(eventObj.date || '–');
$('#detailLocation').text(eventObj.location || '–');
```

Der Browser stellt das geladene Dokument als Baum von Objekten bereit. Die ID wählt ein bestehendes Element aus. `text` ersetzt darin den Text. Das funktioniert ohne Navigation und ohne die HTML-Datei auf dem Server umzuschreiben.

- **Das muss ich erklären können.** Anwendungsdaten und sichtbare Ausgabe unterscheiden. Der Zustand liegt in JavaScript. Sichtbare Änderungen erfolgen an DOM-Knoten. `text` setzt Text, `html` interpretiert Markup.
- **Vertiefung.** [esc und sanitizeHtml](js/views/content.js) behandeln unterschiedliche Ausgaben. Die einfache HTML-Sperrliste hat Grenzen.
- **Live zeigen.** Untersuche `#detailLocation` im Elemente-Tab. Öffne zwei verschiedene Events und beobachte den aktualisierten Text an derselben Stelle.
- **A-Bezug.** A3 beschreibt den DOM-Baum. A4 umfasst Auswahl, Erzeugung und Änderung von Elementen.

**Was bedeutet DOM?**

Document Object Model. Es stellt das Dokument als Knoten mit Eigenschaften und Methoden dar.

**Was passiert mit einem Text wie `<b>Basel</b>`?**

`text` zeigt die Tags als Zeichen. `html` würde sie als Formatierung interpretieren. Für Ortsnamen verwende ich Text.

<a id="c8"></a>
## C8 · Sichtbarkeit

**HTML-Elemente nur anzeigen, wenn sie benötigt werden.**

Einschätzung **erfüllt**

[js/views/details.js](js/views/details.js#L55) · `showEventDetails`, [showLoading und resetViews](js/views/status.js) und [showTransportLoading](js/views/transport.js)

```js
if (eventObj.organizer) {
  $('#detailOrganizer').text(eventObj.organizer).removeClass('d-none');
  $('#detailOrganizerLabel').removeClass('d-none');
} else {
  $('#detailOrganizer').text('–').addClass('d-none');
  $('#detailOrganizerLabel').addClass('d-none');
}
```

Hat das Event einen Veranstalter, erscheinen Beschriftung und Wert. Andernfalls verschwinden beide. Auch ohne Neuladen kann derselbe DOM nacheinander vollständige und unvollständige Datensätze anzeigen.

- **Das muss ich erklären können.** Bootstrap blendet mit `d-none` aus. `addClass` fügt die Klasse hinzu, `removeClass` entfernt sie. Beim Wechsel muss auch der vorherige Wert verschwinden.
- **Vertiefung.** Das [Merklistenfenster](js/views/bookmarks.js) wird nach dem Schliessen ganz aus dem DOM entfernt.
- **Live zeigen.** Zeige die Startseite ohne Detailansicht. Öffne ein Event und gehe zurück. Prüfe vor und nach dem Klick die Klassen von `#detailSection`.
- **A-Bezug.** A3 und A4 erklären DOM-Zustand und Klassenänderungen. A14 erklärt die Wirkung der Bootstrap-Klasse.

**Weshalb blendest du auch das Label aus?**

Eine Überschrift ohne Wert würde Platz beanspruchen und eine fehlende Information suggerieren.

**Ist ein verstecktes Element gelöscht?**

Nein. Es bleibt auswählbar und kann wieder eingeblendet werden. `remove()` entfernt einen Knoten.

<a id="c9"></a>
## C9 · Asynchrone Abfrage

**Daten asynchron von einer API laden.**

Einschätzung **erfüllt**

[js/api/geoadmin.js](js/api/geoadmin.js#L58) · `requestLocations`, [searchLocation](js/core/location.js) und [loadRemainingEventPages](js/helpers/pagination.js)

```js
export function requestLocations(query, onSuccess, onError) {
  return $.ajax({
    url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
    method: 'GET',
    timeout: 15000,
    dataType: 'json',
    data: {
      searchText: query,
      type: 'locations',
      origins: 'gg25,zipcode',
      limit: 8
    },
    success: function (antwort) {
      // map wandelt jeden Eintrag um. filter(Boolean) entfernt hier null.
      const results = antwort?.results || [];
      const locations = results.map(parseGeoAdminLocation).filter(Boolean);
      onSuccess(locations);
    },
    error: onError
  });
}
```

`$.ajax` startet eine HTTP-Anfrage. `data` wird bei GET als Suchparameter gesendet. `dataType` beschreibt die erwartete Antwort. jQuery übergibt die aus JSON gelesenen Daten später an `success`. Die Funktion gibt unmittelbar ein jqXHR-Objekt zurück.

- **Das muss ich erklären können.** Der Browser kann weiter auf Eingaben reagieren. Die abhängige Eventsuche startet erst im Erfolgsweg mit gültigen Koordinaten. Für Netzwerkfehler gibt es einen eigenen Callback.
- **Vertiefung.** Ein Promise beschreibt ein späteres Ergebnis. `await` unterbricht nur den Fortgang der umgebenden async-Funktion. Die Karte verwendet zusätzlich `Promise.all`.
- **Live zeigen.** Aktiviere im Netzwerk-Tab eine langsamere Verbindung. Suche Basel und zeige zunächst den laufenden GET, danach die Antwort und die nächste Anfrage. Stelle die Drosselung zurück.
- **A-Bezug.** A8 vergleicht synchron und asynchron, A9 beschreibt den Ablauf und A10 unterscheidet Anfragezustand und Statuscode.

**Warum gibst du nicht einfach die Orte direkt zurück?**

Beim Verlassen der Funktion ist die Antwort meist noch unterwegs. Darum übergebe ich die Orte später an den Callback.

**Ist readyState 4 dasselbe wie HTTP 200?**

Nein. 4 bedeutet, dass die Anfrage abgeschlossen ist. Auch ein HTTP-Fehler kann abgeschlossen sein.

<a id="c10"></a>
## C10 · Drei APIs

**Mindestens drei unterschiedliche APIs kontaktieren.**

Einschätzung **erfüllt**

[js/api/eventfrog.js](js/api/eventfrog.js#L25) · `fetchEventfrog`, [requestLocations](js/api/geoadmin.js), [fetchOpenDataBS](js/api/basel.js) und [fetchTransportConnections](js/api/transport.js)

```js
const query = new URLSearchParams({
  lat: searchLat,
  lng: searchLng,
  r: radius,
  perPage: pageSize,
  // [C9] Bei späteren Terminen beginnen die ersten 100 Treffer am gewählten Tag.
  from: eventDate || todayInZurich()
});
const targetUrl = 'https://api.eventfrog.net/public/v1/events?' + query.toString();
```

GeoAdmin liefert Koordinaten, Eventfrog liefert Events, Transport liefert Verbindungen. Basel-Stadt ist eine vierte fachliche Quelle. Der Worker vermittelt den Eventfrog-Aufruf. Eine URL für Veranstaltungsorte und eine für Events desselben Dienstes zähle ich zusammen.

- **Das muss ich erklären können.** Zeige pro API einen Eingabeparameter und ein Antwortfeld. GeoAdmin nutzt `searchText → results`, Eventfrog `lat, lng, r → events`, Transport `from, to → connections`. Die Browseranfrage für Eventfrog geht an den Worker.
- **Vertiefung.** SOP schränkt das Lesen von Antworten anderer Origins ein. Eine Origin besteht aus Schema, Host und Port. CORS erlaubt dem Server, passende Zugriffe per Antwortheader freizugeben.
- **Live zeigen.** Öffne Netzwerk, filtere auf Fetch/XHR, suche Basel und öffne einen Treffer mit anderem Ziel. Zeige GeoAdmin, die kodierte Worker-Zieladresse und die Transportanfrage. Lass vertrauliche Header ausgeblendet.
- **A-Bezug.** A9 beschreibt die Abfolge. A11 behandelt die Same-Origin Policy, A12 die CORS-Freigabe.

**Muss der Browser alle Quellen gleichzeitig anfragen?**

Nein. Die Suchliste beginnt mit GeoAdmin, dann folgt Eventfrog. Die ÖV-Abfrage gehört zur Auswahl eines Events.

**Welche Aufgabe hat der Worker?**

Der Browser fragt den Worker an. Dieser kann die Eventfrog-Anfrage serverseitig ausführen. Für den Browserzugriff auf den Worker muss dessen eigene CORS-Antwort passen.

<a id="c11"></a>
## C11 · Fehlermeldungen

**Benutzer mit einer Meldung informieren, wenn eine API nicht erreichbar ist oder keine Daten liefert.**

Einschätzung **erfüllt**

[js/core/location.js](js/core/location.js#L20) · `searchLocation`, [showAlert](js/views/status.js), [fetchOpenDataBS](js/api/basel.js) und [renderTransportConnections](js/views/transport.js)

```js
if (locations.length === 0) {
  showLoading(false);
  showAlert('Keine Treffer für «' + esc(query) + '». Bitte wähle einen Ort in BL oder BS.', 'warning');
  return;
}
```

Ein gültiges JSON kann ein leeres Array enthalten. Auch die Prüfung auf BL und BS kann alle Orte entfernen. Die Funktion beendet die Ladeanzeige, zeigt eine Meldung und stoppt vor der Eventsuche. Bei technischen Fehlern übernimmt der Fehler-Callback.

- **Das muss ich erklären können.** Unterscheide HTTP-Erfolg ohne Treffer, HTTP-Fehler, Timeout und gewollten Abbruch einer veralteten Vorschlagsanfrage. Eine Konsolenausgabe allein erreicht die Benutzer nicht.
- **Vertiefung.** Bei einem Eventfrog-Ausfall wechselt die Liste auf Basel-Stadt. Die Karte kann Teilergebnisse mit einem Warnhinweis zeigen.
- **Live zeigen.** Suche einen unpassenden Ort wie Bern. Schliesse die Meldung. Stelle die bereits geladene Seite in DevTools auf Offline, starte die Suche erneut und zeige den zweiten Hinweis. Stelle wieder auf Online.
- **A-Bezug.** A9 behandelt Erfolgs- und Fehlerpfade, A10 den HTTP-Status. Eine fehlende CORS-Freigabe ist ein möglicher Bezug zu A12.

**Kann HTTP 200 trotzdem eine Meldung erfordern?**

Ja. Die Anfrage kann technisch gelingen, aber keine passende Veranstaltung liefern.

**Was bedeutet Status 0?**

Es liegt kein für JavaScript nutzbarer HTTP-Status vor. Das kann an einem Verbindungsproblem, einem Abbruch oder an einer Browserbeschränkung liegen.

<a id="c12"></a>
## C12 · Animationen

**Das Anzeigen neuer Daten mit Animationen visualisieren.**

Einschätzung **erfüllt**

[js/views/cards.js](js/views/cards.js#L166) · `renderEvents`, [showEventDetails](js/views/details.js) und [renderTransportConnections](js/views/transport.js)

```js
$container.append($card);
// [C12] Höchstens zwölf Zeitabstände, damit grosse Listen schnell erscheinen.
$card.delay(Math.min(index, 12) * 45).fadeIn(260);
```

Die neue Karte wurde mit `hide()` vorbereitet. `append` fügt sie ein, `delay` verschiebt den Start und `fadeIn` blendet sie über 260 Millisekunden ein. Ab Index 12 wächst die Verzögerung nicht mehr weiter.

- **Das muss ich erklären können.** Die Animation zeigt, wann die neuen Treffer erscheinen. Die Dauer gehört zur Anzeige. Sie bestimmt weder den Start noch die Dauer der API-Anfrage.
- **Vertiefung.** Beim Ansichtswechsel startet `slideDown` erst im Callback von `fadeOut`. Die Karte nutzt separate Bewegungsanimationen.
- **Live zeigen.** Suche Basel und ändere die Sortierung. Beobachte die Karten, öffne ein Detail und achte auf die einblendende ÖV-Tabelle.
- **A-Bezug.** Im AJAX-Block erklärt A9 den Zeitpunkt der Antwort. A13 erklärt die verwendeten jQuery-Methoden. Es gibt keine eigene A-Nummer für Animationen.

**Wie lange wartet die vierte Karte?**

Ihr Index ist 3. Sie wartet 3 mal 45, also 135 Millisekunden. Danach dauert das Einblenden 260 Millisekunden.

**Warum begrenzt du den Index?**

Bei vielen Treffern soll die letzte Karte nicht mehrere Sekunden warten. Die maximale Verzögerung ist 540 Millisekunden.

<a id="c13"></a>
## C13 · Bootstrap

**HTML-Elemente mit Bootstrap gestalten.**

Einschätzung **erfüllt**

[index.html](index.html#L218) · `#searchBtn`, Formular, [renderEvents](js/views/cards.js), [showBookmarkModal](js/views/bookmarks.js) und [style.css](css/style.css)

```html
<button id="searchBtn" type="submit" class="btn btn-primary px-4">
  <i class="bi bi-search me-2"></i>Suchen
</button>
```

Das Formular, die Liste, der Dialog, Hinweise und die Tabelle nutzen Bootstrap. `btn` liefert die Grundgestaltung, `btn-primary` die Farbvariante und `px-4` seitlichen Innenabstand. Eigene Regeln ergänzen den Bootstrap-Stil. MapLibre zeichnet die geografische Karte.

- **Das muss ich erklären können.** CSS wird im Kopf geladen. Das JS-Bundle steuert unter anderem Tabs und Dialoge. Ein normaler gestalteter Button braucht für sein Aussehen nur das CSS. Bootstrap Icons ist separat eingebunden.
- **Vertiefung.** Bei gleicher CSS-Spezifität kann eine später geladene Regel eine frühere überschreiben. MapLibre-Elemente nutzen teilweise eigene Klassen und Bootstrap-Variablen.
- **Live zeigen.** Deaktiviere im Elemente-Tab testweise `btn-primary` am Suchbutton, aktiviere es wieder und öffne anschliessend die Merkliste.
- **A-Bezug.** A14 erklärt Bootstrap. A15 behandelt die kompakte minifizierte Datei, A16 die Einbindung über ein CDN.

**Brauchen alle Bootstrap-Komponenten JavaScript?**

Die Darstellung eines Buttons kommt aus CSS. Der Dialog braucht zusätzlich JavaScript zum Öffnen und Schliessen.

**Wie weit reicht Bootstrap hier?**

Die Anwendungsoberfläche benutzt Bootstrap als Basis. Eigene CSS-Regeln ergänzen sie, etwa für Kartenmarker. Die Kartenbibliothek bringt auch eigene Darstellung mit.

<a id="c14"></a>
## C14 · jQuery

**Die Applikation mit jQuery programmieren.**

Einschätzung **erfüllt**

[js/views/bookmarks.js](js/views/bookmarks.js#L16) · `updateBookmarkBadge`, [ready](js/core/init.js), [bindEvents](js/core/events.js) und [requestLocations](js/api/geoadmin.js)

```js
export function updateBookmarkBadge(count) {
  const $badge = $('#bookmarkCount');
  if (count > 0) {
    $badge.text(count).removeClass('d-none');
  } else {
    $badge.addClass('d-none');
  }
}
```

`$` ist die Kurzform für jQuery. Der ID-Selektor sucht das Badge. `text(count)` ändert den Inhalt und gibt das jQuery-Objekt zurück. Daran schliesst `removeClass` direkt an.

- **Das muss ich erklären können.** Unterscheide ein DOM-Element und ein jQuery-Objekt. `$badge[0]` liefert den ersten DOM-Knoten. Das Dollarzeichen im Variablennamen ist eine Konvention. Wir verwenden jQuery für Events, DOM, AJAX und Animationen.
- **Vertiefung.** Die Vollversion enthält AJAX und Effekte. Minifizierung verkleinert die übertragene Datei. Die Slim-Variante lässt Funktionen weg. Ein CDN ist einfach einzubinden, erzeugt aber eine externe Abhängigkeit.
- **Live zeigen.** Merke ein Event, entferne es und beobachte das Badge. Vergleiche in der Konsole `$('#bookmarkCount')` mit `document.getElementById('bookmarkCount')`.
- **A-Bezug.** A13 erklärt Einbindung und Selektoren, A15 die Minifizierung und A16 Vor- und Nachteile des CDN.

**Wieso kann ich zwei Methoden hintereinander aufrufen?**

Die schreibende Methode `text(count)` gibt das jQuery-Objekt zurück. Ich kann darauf direkt eine weitere Methode aufrufen.

**Was ändert sich bei text ohne Argument?**

`text()` liest den Inhalt als Zeichenkette. Auf dieser Zeichenkette funktioniert `removeClass` nicht.

<a id="c15"></a>
## C15 · Responsives Layout

**Die Applikation responsiv umsetzen.**

Einschätzung **erfüllt**

[css/style.css](css/style.css#L174) · Media Query der Tag-Leiste, [Viewport und Grid](index.html), [renderEvents](js/views/cards.js) und [initMap](js/extras/map/map.js)

```css
@media (max-width: 576px) {
  .tag-filter-scroll {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 0.25rem;
    -webkit-overflow-scrolling: touch;
  }

  .tag-chip-btn {
    flex: 0 0 auto;
  }
}
```

Das Grid verwendet zwölf Einheiten. Eine Karte nimmt mit `col-12 col-md-6 col-lg-4` bei kleiner Breite zwölf, ab md sechs und ab lg vier Einheiten ein. Bis einschliesslich 576 Pixel scrollt die Tag-Leiste seitlich. Die ÖV-Tabelle besitzt einen eigenen scrollbaren Container.

- **Das muss ich erklären können.** Der Viewport richtet die Layoutbreite am Gerät aus. Breakpoints ändern die Spaltenzahl. Erkläre, warum die ganze Seite bei langen Tag-Listen nicht seitwärts scrollen soll.
- **Vertiefung.** `clamp` begrenzt die Kartenhöhe, `ResizeObserver` meldet Grössenänderungen des Kartencontainers.
- **Live zeigen.** Vergleiche in der Geräteansicht 375, 768 und 1280 Pixel mit mindestens drei Treffern. Zeige die Navigation, ein bis drei Spalten, die Filterleiste und die Detailansicht.
- **A-Bezug.** A14 verknüpft Bootstrap-Grid und Gestaltung. Die eigene Media Query ergänzt diesen Themenbereich.

**Was bedeutet col-md-6?**

Ab dem mittleren Breakpoint belegt die Spalte sechs von zwölf Einheiten. Zwei gleich breite Karten passen nebeneinander.

**Was ist der Unterschied zwischen max-width und dem Bootstrap-Grid hier?**

Die eigene Regel greift bis zur angegebenen Breite. Die Klassen md und lg gelten ab ihrer jeweiligen Mindestbreite.

<a id="c16"></a>
## C16 · JSON darstellen

**Unformatierte JSON-Daten mit sinnvollen HTML-Elementen darstellen.**

Einschätzung **erfüllt**

[js/views/transport.js](js/views/transport.js#L72) · `renderTransportConnections`, [fetchTransportConnections](js/api/transport.js), [renderEvents](js/views/cards.js) und [showEventDetails](js/views/details.js)

```js
rows.forEach(function (row) {
  html +=
    '<tr>' +
      '<td><strong>' + esc(row.abfahrt) + '</strong></td>' +
      '<td>' + esc(row.ankunft) + '</td>' +
      '<td>' + esc(row.dauer) + '</td>' +
      '<td class="text-center">' + esc(row.umstiege) + '</td>' +
      '<td class="text-center">' + esc(row.gleis) + '</td>' +
    '</tr>';
});
```

Der JSON-Text enthält ein Objekt mit dem Array `connections`. jQuery liest daraus ein JavaScript-Objekt. `map` erzeugt Zeilenobjekte mit formatierten Werten. `forEach` baut daraus je ein `tr` mit `td`-Zellen. Die Überschriften stehen in `th`.

- **Das muss ich erklären können.** Objekte haben benannte Eigenschaften, Arrays geordnete Elemente. JSON kennt Objekte, Arrays, Zeichenketten, Zahlen, Wahrheitswerte und null. Ereignisdetails passen in eine Beschreibungsliste, Fahrplandaten in eine Tabelle.
- **Vertiefung.** Die Helfer übersetzen verschiedene Feldnamen beider Eventquellen. Für eine Sortierung eignen sich numerische Werte besser als formatierte Preistexte.
- **Live zeigen.** Öffne einen Fahrplan. Suche in der Netzwerkantwort `connections[0].from.departure` und verfolge den Wert über `formatZeit` bis zur ersten Tabellenzelle.
- **A-Bezug.** A17 vergleicht Austauschformate wie JSON, CSV und XML. A18 erklärt JSON-Struktur und Datentypen. A4 betrifft das Erzeugen der Elemente.

**Warum rufst du hier nicht JSON.parse auf?**

Mit `dataType: 'json'` hat jQuery die Antwort bereits umgewandelt. Ich greife direkt auf Eigenschaften zu.

**Warum eine Tabelle statt eines langen Textes?**

Jede Verbindung hat dieselben Felder. Die Spalten erlauben einen direkten Vergleich der Abfahrten und Umstiege.

<a id="c17"></a>
## C17 · WebStorage

**Sinnvolle Informationen im WebStorage speichern.**

Einschätzung **erfüllt**

[js/core/storage.js](js/core/storage.js#L14) · `saveStateToStorage`, [toggleBookmarkState](js/core/bookmarks.js), [handleSortChange](js/core/filterActions.js) und [state.js](js/core/state.js)

```js
const zuSpeichern = Object.assign({}, state, {
  events:          [],
  displayedEvents: [],
  currentEvent:    null
});
localStorage.setItem(STORAGE_KEY, JSON.stringify(zuSpeichern));
```

`Object.assign` kopiert die Eigenschaften in ein neues Objekt. Spätere Werte überschreiben die Trefferlisten und das geöffnete Detail in der Kopie. `JSON.stringify` erzeugt den Text für `localStorage.setItem`. Die sichtbaren Treffer bleiben im Arbeitsspeicher.

- **Das muss ich erklären können.** Gespeichert werden unter anderem Suchtext, Koordinaten, Radius, Kategorie, Datum, Uhrzeit, Kartenfilter, Sortierung, Tags und die Daten gemerkter Events. Der Speicher gehört zur Origin. Er kann blockiert oder gelöscht werden. Geheimnisse gehören nicht hinein.
- **Vertiefung.** Die Kopie ist flach. Verschachtelte Arrays werden zunächst als Referenzen übernommen. Das Serialisieren erzeugt daraus einen unabhängigen Text.
- **Live zeigen.** Öffne Anwendung → Local Storage → `blbsEventsState`. Merke einen Treffer und sortiere um. Zeige die Eventdaten unter `bookmarks`, die Sortierung und die leeren Ergebnislisten.
- **A-Bezug.** A18 erklärt das JSON-Format. A19 unterscheidet lokalen und sitzungsbezogenen Speicher.

**Warum speicherst du die gemerkten Eventdaten?**

So kann ich ein gemerktes Event mit Titel, Datum und Details öffnen, auch wenn es in der aktuellen Suche fehlt. Die ID verbindet den gespeicherten Eintrag mit dem Merken-Button in der Trefferliste.

**Was wäre bei sessionStorage anders?**

Er übersteht einen Refresh im selben Tab, endet aber grundsätzlich mit dessen Sitzung. localStorage bleibt üblicherweise auch nach dem Schliessen des Browsers erhalten.

<a id="c18"></a>
## C18 · Wiederherstellung

**Den letzten Zustand der Applikation bei einem Refresh mit aktuellen Daten wiederherstellen.**

Einschätzung **erfüllt**

[js/core/init.js](js/core/init.js#L54) · `initApp`, [loadStateFromStorage](js/core/storage.js), [setFormValues](js/views/form.js) und [onEventsLoaded](js/core/results.js)

```js
if (appState.lastQuery && appState.searchLat && appState.searchLng) {
  fetchEventfrog(appState);
}
```

Beim Start liest die App den gespeicherten Text mit `getItem` und erzeugt mit `JSON.parse` ein Objekt. `Object.assign` übernimmt die Werte, die Eingabefelder und das Badge werden gesetzt. Liegen Ort und Koordinaten vor, startet der Abruf erneut. Nicht mehr verfügbare Tags fallen weg.

Ein Klick auf «BLBS-Events» speichert die Standardfilter für Liste und Karte und lädt die Seite neu. Die App startet mit dem bisherigen Suchort und der Merkliste.

- **Das muss ich erklären können.** Der letzte Stand gemäss Projektantrag umfasst Suche und Merkliste. Die App stellt auch Filter und Sortierung wieder her. Sie lädt aktuelle Events zu gespeicherten Koordinaten. Das offene Detail, eine laufende ÖV-Abfrage und der Kartenausschnitt sind vorübergehend.
- **Vertiefung.** Fehlendes oder syntaktisch defektes JSON führt zu Standardwerten. Wenn das Netz ausfällt, bleiben Einstellungen verfügbar, aktuelle Treffer können dann nicht geladen werden.
- **Live zeigen.** Wähle Basel, 11 km, eine Sortierung und einen vorhandenen Tag. Merke einen Treffer. Öffne das Netzwerkprotokoll und drücke F5. Zeige den neuen Worker-Aufruf, die Eingaben und die Merkliste. Prüfe, ob der Tag noch in den neuen Daten vorkommt.
- **A-Bezug.** A19 erklärt die Lebensdauer, A18 das Einlesen von JSON und A9 den erneuten asynchronen Abruf.

**Woran erkennst du, dass die Daten frisch angefragt werden?**

Nach F5 sehe ich einen neuen Request im Netzwerk. Im gespeicherten Objekt stehen keine alten Treffer, die ich einfach anzeigen könnte.

**Wieso gibt es beim Refresh manchmal keine neue GeoAdmin-Anfrage?**

Die Koordinaten der letzten Suche sind bereits gespeichert. Damit kann ich direkt die Events laden.
