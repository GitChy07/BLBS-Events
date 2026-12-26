# BLBS-Events verstehen und vorführen

Öffne [die App](http://localhost/BLBS-Events/) und daneben diesen Text in der Markdown-Vorschau von VS Code (Strg+Umschalt+V). Arbeite pro Runde einen Abschnitt durch. Lies zuerst die Aufgabe, sage das Ergebnis voraus und prüfe es dann. Wenn du hängen bleibst, zeige auf die Zeile, an der sich ein Wert ändert.

## 1. Was macht JavaScript überhaupt?

Öffne die Suche. Das Feld für den Ort steht schon in [index.html](index.html#L137). HTML legt fest, dass es ein Eingabefeld gibt. CSS und Bootstrap bestimmen unter anderem Breite und Aussehen. JavaScript liest den eingegebenen Ort, fragt Daten ab und verändert die Seite. jQuery ist eine JavaScript-Bibliothek, die zum Beispiel das Auslesen verkürzt.

**Probier es aus.** Tippe im Ortsfeld `  Basel  ` mit Leerzeichen. Wähle keinen Vorschlag. Drücke F12 und öffne die Konsole. Tippe die Zeilen einzeln und drücke jeweils Enter.

```js
$('#locationInput').val()
$('#locationInput').val().trim()
$('#locationInput').val().length
$('#locationInput').val().trim().length
```

Bei genau zwei Leerzeichen auf jeder Seite solltest du zuerst den ursprünglichen Text, dann `'Basel'`, dann 9 und 5 sehen. Schau wieder ins Feld. Die Leerzeichen sind noch da. **Warum?** `trim()` liefert einen neuen Text. Erst `.val('Basel')` würde den Feldinhalt überschreiben.

| Ausdruck | So liest du ihn |
|---|---|
| `$` | Name der jQuery-Funktion |
| `'#locationInput'` | Text mit einem CSS-Selektor. Das # steht für die ID. |
| `$('#locationInput')` | Finde das Element und gib mir ein jQuery-Objekt dafür. |
| `.val()` | Rufe die Methode auf, die hier den Feldwert liest. Eine Methode ist eine Funktion an einem Objekt. |
| `.length` | Lies eine Eigenschaft. Bei «Basel» ist das die Anzahl Buchstaben. |

## 2. Eine ganze Funktion selbst nachvollziehen · C1, C2, C5

Öffne [form.js](js/views/form.js#L10). Ein Radius kommt aus dem Eingabefeld als Text. Die App will damit rechnen.

```js
export function clampRadius(value) {
  const radius = parseInt(value, 10);
  if (Number.isNaN(radius)) return 10;
  if (radius < 1) return 1;
  if (radius > 50) return 50;
  return radius;
}
```

1. `function` definiert einen wiederverwendbaren Ablauf. `clampRadius` ist sein Name. `export` macht ihn für andere Dateien verfügbar.
2. `value` ist ein **Parameter**, also ein Platzhalter. Beim Aufruf `clampRadius('60')` ist der Text `'60'` das **Argument**.
3. `parseInt` liest am Anfang des Textes eine ganze Zahl. Die 10 legt das Dezimalsystem fest. `const radius =` gibt dem Ergebnis lokal einen Namen. Es ist jetzt die Zahl 60.
4. `if` führt die folgende Anweisung nur aus, wenn die Bedingung wahr ist. 60 ist eine Zahl und grösser als 1. Die ersten zwei Prüfungen führen also zu keinem Rücksprung.
5. `60 > 50` ist wahr. `return 50` beendet den Aufruf und liefert 50 zurück. Die letzte Zeile wird übersprungen.

**Selbsttest.** Was ergibt die Funktion für `''`, `'0'`, `'12.7'`, `'50'` und `'51'`? Probiere in der Konsole der App zuerst diese Zeile aus. Sie lädt die bestehende Funktion aus dem Modul.

```js
const formular = await import('./js/views/form.js')
```

Dann teste einzeln mit `formular.clampRadius('12.7')` usw. Die Ergebnisse sind 10, 1, 12, 50 und 50. Die zweite 10 im Code ist der Ersatzwert bei fehlender Zahl. Der Punkt beendet das Einlesen der ganzen Zahl. Die Funktion rundet also auch 12.7 auf diese Weise nicht auf.

**Was ändert sich sichtbar?** `clampRadius` allein berechnet nur. [setRadius](js/views/form.js#L24) schreibt das Ergebnis ins Feld. Ein Kommentar mit `//` erklärt im Projekt, warum dieselbe Regel beim Neustart gilt. Namen wie `getRadius` und `setRadius` lassen Lesen und Schreiben unterscheiden.

## 3. Wer startet die Suche? · C6, C14

[index.html](index.html#L522) lädt jQuery und später das Startmodul [init.js](js/core/init.js). Eine JavaScript-Datei mit eigenen Ein- und Ausgaben über `import` und `export` ist hier ein Modul. In `init.js` steht `$(document).ready(initApp)`. jQuery bekommt die Funktion und ruft sie auf, sobald die Seitenstruktur bereit ist. Mit `initApp()` würdest du sie an dieser Stelle sofort ausführen.

`initApp` ruft `bindEvents()` auf. Dort wird dieser Ausschnitt aus [events.js](js/core/events.js#L27) wichtig.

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

**Beim Laden** merkt sich jQuery, welche Funktion beim Absenden des Formulars laufen soll. Diese übergebene Funktion nennt man Callback. Als Reaktion auf ein Ereignis ist sie hier ein Eventhandler.

**Beim Absenden** läuft der Inhalt zwischen den geschweiften Klammern. `e` enthält Informationen über das Browserereignis. `preventDefault()` verhindert die normale Formularnavigation. Die Vorschläge werden geschlossen. `query` enthält jetzt den bereinigten Text.

| Eingabe | `query` | `!query` | Was passiert dann? |
|---|---|---|---|
| Drei Leerzeichen | `''` | `true` | Bootstrap markiert das Feld. `return;` beendet den Handler. |
| Basel | `'Basel'` | `false` | Fehlermarkierung entfernen, Datum prüfen und bei gültigem Datum suchen. |

`!` bedeutet logische Verneinung. Ein leerer Text gilt in einer Bedingung als falsch. `reportValidity()` prüft das Datum und zeigt gegebenenfalls den Browserhinweis. Das Formular hat `novalidate`, deshalb steuert das Skript den Zeitpunkt der Prüfung selbst.

**Prüfungsfrage.** Welche Funktion läuft bei `handleSearchSubmit(query, getSearchOptions())` zuerst? Überlege, was als zweites Argument übergeben werden muss. `getSearchOptions()` liefert erst die Einstellungen, dann startet `handleSearchSubmit`.

## 4. Wo liegen die Daten? · C5, C17

Ein vereinfachtes Beispiel zum Ausprobieren in der Konsole. Diese Übungsdaten sind unabhängig von der App.

```js
const probe = {
  ort: 'Basel',
  radius: 10,
  geladen: true,
  auswahl: null,
  events: [{ id: 'a', title: 'Jazz' }, { id: 'b', title: 'Kino' }]
}
```

Ein **Objekt** bündelt benannte Eigenschaften in `{}`. Ein **Array** ist eine geordnete Liste in `[]`. `'Basel'` ist ein String (Text), 10 ein Number-Wert (Zahl), `true` ein Boolean (Wahrheitswert). `null` steht hier für eine bewusst leere Auswahl. Eine fehlende Eigenschaft wie `probe.preis` ergibt `undefined`.

Sage jeweils das Ergebnis voraus.

```js
probe.events.length
probe.events[0].title
probe.events[1].id
probe.radius = 11
probe.radius === '11'
```

Ergebnisse in Reihenfolge sind 2, 'Jazz', 'b', 11 und false. Die erste Position hat Index 0. `=` weist zu, `===` vergleicht ohne Typumwandlung. Eine Zahl und ein Text sind verschieden. `const` bindet den Namen an dasselbe Objekt. Seine Eigenschaften dürfen sich ändern. Mit `let` darfst du auch den Namen neu belegen.

Das echte Objekt heisst [appState](js/core/state.js). Mehrere Module importieren dasselbe Objekt. In [search.js](js/core/search.js#L17) entnimmt `updateSearchOptions({ radius, category, eventDate, earliestTime })` vier Eigenschaften aus **einem** Objekt. Das heisst Destrukturierung. `category || 'all'` verwendet bei einer leeren Kategorie den Ersatzwert. Eine neue Formularsuche setzt aktive Tags auf `[]` zurück.

## 5. Wie kommt Basel zu Konzerten? · C9, C10, C11

Eine API ist eine Schnittstelle. Die App sendet eine Anfrage mit Parametern und erhält eine Antwort. Hier ist die Reihenfolge bei der normalen Formularsuche ohne gewählten Vorschlag.

1. [searchLocation](js/core/location.js#L17) zeigt den Ladehinweis und ruft `requestLocations` mit Suchtext und zwei Funktionen auf. Eine verarbeitet Treffer, die andere Fehler.
2. [requestLocations](js/api/geoadmin.js#L58) startet mit `$.ajax` eine GET-Anfrage an GeoAdmin. In `data` steht unter anderem `searchText: query`. `timeout: 15000` setzt ein Zeitlimit von 15 Sekunden.
3. **Asynchron** bedeutet hier, dass der Browser während der Anfrage weitere Eingaben verarbeiten kann. Die Funktion gibt sofort ein Anfrageobjekt zurück. Die Orte treffen später ein. Deshalb gehört der Zugriff auf die Koordinaten in den Erfolgsablauf.
4. Bei Erfolg hat jQuery die JSON-Antwort dank `dataType: 'json'` bereits in JavaScript-Werte umgewandelt. `antwort?.results || []` greift vorsichtig auf die Treffer zu und verwendet bei fehlenden Trefferdaten eine leere Liste.
5. `.map(parseGeoAdminLocation)` verarbeitet jeden Rohdatensatz. Unbrauchbare Orte und Kantone ausserhalb BL und BS ergeben `null`. `.filter(Boolean)` entfernt hier diese Einträge. `onSuccess(locations)` übergibt die bereinigte Liste zurück an den Callback in `location.js`.
6. Bei null Treffern erscheint ein Hinweis. Bei einem Verbindungsfehler läuft der Fehler-Callback. Eine erfolgreiche HTTP-Antwort mit leerer Liste ist also ein eigener Fall.
7. Bei Treffern wird `locations[0]` gewählt. Die App übernimmt Breite und Länge in `searchLat` und `searchLng`, speichert den Standort und startet [fetchEventfrog](js/api/eventfrog.js#L20).
8. Der Browser schickt die kodierte Zieladresse an einen Worker, der die Anfrage vermittelt. Bei Bedarf lädt die App Ortsdetails nach. [Die Aufbereitung](js/helpers/eventfrog.js) bringt die Daten in die Form, die die Anzeige kennt. Beim lokalen Eventfrog-Distanzfilter beträgt die Grenze `radius * 1.25`, bei 10 km also 12,5 km.
9. Fehlen passende Events oder scheitert der Abruf, versucht die Liste [Open Data Basel-Stadt](js/api/basel.js). Beide Quellen können [onEventsLoaded](js/core/results.js) aufrufen. Die vierte API liefert später beim Öffnen eines Details die ÖV-Verbindungen.

**Abweichung bei Ortsvorschlägen.** [autocomplete.js](js/extras/autocomplete.js) wartet ab zwei Zeichen 250 ms Tipp-Pause. Ein weiterer Tastendruck setzt den Timer zurück. Das heisst Debouncing. Bei Auswahl sind Koordinaten vorhanden, deshalb kann `handleAutocompleteSelect` die erneute Ortssuche überspringen.

## 6. Wie entstehen sichtbare Karten? · C7, C8, C12, C16

Das DOM ist die vom Browser verwaltete Baumstruktur der Seite. Im Tab «Elemente» siehst du den laufenden Stand. Vergleiche ihn mit der Datei `index.html`. Erst nach der Suche stehen die einzelnen Treffer im Container.

- [results.js](js/core/results.js) speichert die geladenen Treffer in `appState.events`. Zwei `for...of`-Schleifen gehen durch die Events und deren Tags. Ein `Set` sammelt jeden Tag nur einmal. Die App entfernt gespeicherte Tags, die in den neuen Treffern fehlen.
- [filters.js](js/extras/filters.js#L82) prüft mit `every`, ob ein Event alle gewählten Tags enthält. `filter` erzeugt eine Liste passender Events. `slice()` kopiert die Liste, weil `sort()` die Reihenfolge der Liste verändert, auf der es aufgerufen wird.
- `appState.displayedEvents` erhält die sichtbare Reihenfolge. [cards.js](js/views/cards.js#L166) fügt mit `$container.append($card)` eine Karte ein. Das $ vor einem Variablennamen ist eine Konvention für jQuery-Objekte. `delay(Math.min(index, 12) * 45)` verzögert das Erscheinen um höchstens 540 ms. `fadeIn(260)` blendet die Karte über 260 ms ein.
- [details.js](js/views/details.js#L55) zeigt den Veranstalter nur bei vorhandenem Wert. `.text(...)` setzt Text, `.html(...)` interpretiert HTML. Die Bootstrap-Klasse `d-none` versteckt ein Element. Ein verstecktes Element kann weiterhin im DOM existieren.

**Übung mit den Daten aus Abschnitt 4.** Was bleibt jeweils übrig?

```js
probe.events.map(event => event.title)
probe.events.filter(event => event.id === 'b')
probe.events.find(event => event.id === 'b')
```

`event => event.title` ist eine kurze Funktion. Sie bekommt ein Event und liefert dessen Titel. `map` liefert beide Titel als Liste. `filter` liefert eine Liste mit dem Kino-Objekt. `find` liefert direkt das erste passende Objekt oder bei keinem Treffer `undefined`.

## 7. Was passiert beim Klick? · C6, C14, C16

**Warum funktionieren später erstellte Buttons?** [events.js](js/core/events.js) registriert den Klickhandler am schon vorhandenen `#eventsContainer`. Der Klick steigt vom angeklickten Element zu seinen Eltern auf. Das heisst Bubbling. jQuery prüft dabei, ob ein Element zum Selektor des Buttons passt. Das nennt man Event-Delegation.

Im normalen jQuery-Handler ist `this` hier der passende Button. `e.target` kann sein Icon sein. `e.stopPropagation()` stoppt die weitere Ausbreitung des Klicks. Vergleiche mit `preventDefault()` aus Abschnitt 3, das die Standardaktion des Browsers verhindert.

**Warum gibt es einen Index und eine ID?** Angenommen, die Liste zeigt Jazz und Kino. Nach absteigender Titelsortierung steht Kino auf Platz 0. [selection.js](js/core/selection.js#L15) liest deshalb aus `displayedEvents[0]`. Die ID von Kino bleibt 'b'. Sie eignet sich zum Merken.

**Wie entsteht der Fahrplan?** Bei vorhandenem Ziel, das sich vom Start unterscheidet, fragt [transport.js](js/api/transport.js) bis zu vier Verbindungen ab. `conn.from?.departure` liest die Abfahrtszeit, falls `from` existiert. `formatZeit` macht sie lesbar. [Die Ansicht](js/views/transport.js#L75) setzt die Werte in Tabellenzellen. Der Callback `complete` beendet bei Erfolg und Fehler die Ladeanzeige.

## 8. Was überlebt F5? · C17, C18

In [bookmarks.js](js/core/bookmarks.js) sucht `indexOf` die ID in der Merkliste. `-1` bedeutet «fehlt». `push` hängt die ID an. Beim nächsten Klick entfernt `splice(idx, 1)` genau einen Eintrag an der gefundenen Position. Index 0 ist ein gültiger Treffer.

[storage.js](js/core/storage.js) erzeugt mit `Object.assign({}, state, ...)` eine flache Kopie. Die später angegebenen Felder ersetzen darin die Trefferlisten durch leere Arrays und das aktuelle Detail durch `null`. Die gerade sichtbare Liste bleibt erhalten. `JSON.stringify` erzeugt Text für `localStorage.setItem`.

**Vorführung.** Suche Basel, merke ein Event, ändere die Sortierung und gib in der Konsole ein:

```js
JSON.parse(localStorage.getItem('blbsEventsState'))
```

Klappe `bookmarks`, `events` und `displayedEvents` auf. Erkläre, warum eine ID und zwei leere Listen sinnvoll sind. Drücke F5. [init.js](js/core/init.js#L54) stellt die Eingaben wieder her und fragt mit den vorhandenen Koordinaten frische Events an. Vergangene Filterdaten werden geleert. Ein offenes Detail oder der Kartenausschnitt wird nicht wiederhergestellt. Fehlt ein gemerktes Event in den aktuellen Treffern, zeigt die Merkliste ersatzweise seine ID.

**Fehlerfall.** `try` umfasst Schritte, bei denen eine Ausnahme auftreten kann. `catch` reagiert darauf. Bei ungültigem JSON gibt die Ladefunktion `null` zurück und die App kann mit Standardwerten starten.

## 9. Oberfläche, Karte und Nachweise · C4, C13, C15

- Zeige [das Bootstrap-Raster](index.html#L130). `col-12 col-md-8 col-xl-3` bedeutet auf kleinen Bildschirmen 12 von 12 Spalten, ab md 8 und ab xl 3. Ändere in F12 mit Strg+Umschalt+M die Breite. [Eigenes CSS](css/style.css#L174) ergänzt Bootstrap.
- Zeige [die Kartenfilter](js/extras/map/map.js). Die Karte hat eigene `mapFilters`. Sie filtert regional geladene Events und gruppiert sie nach Position. Zwei Konzerte am selben Ort können einen Marker ergeben. Wechsle zurück und prüfe, ob das Datum der Listensuche gleich geblieben ist.
- Zeige im [Prüfprotokoll](PRUEFPROTOKOLL.md) die Validierung. Die gespeicherte HTML-Datei enthält noch keine geladenen Karten. Deshalb wurden zusätzlich erzeugte DOM-Ansichten geprüft. Ein fehlerfreier HTML-Bericht sagt nichts darüber aus, ob die Ortssuche die richtigen Daten liefert.

## 10. Generalprobe ohne Textvorlage

Öffne F12 → Quellen (Sources). Mit Strg+P findest du eine Datei. Ein Klick auf die Zeilennummer setzt einen Haltepunkt. F8 lässt das Programm weiterlaufen. In einer Pause kannst du im Bereich «Scope» lokale Variablen sehen. Ausserhalb der Funktion ist ein lokaler Name wie `query` in der Konsole normalerweise unbekannt.

| Haltepunkt | Was du vor dem Weiterlaufen erklären solltest |
|---|---|
| [events.js](js/core/events.js#L33) bei `if (!query)` | Welchen Wert hat der Text? Was ändert sich bei Leerzeichen? |
| [location.js](js/core/location.js#L26) bei `const best` | Wer hat die Liste geliefert? Warum ist der Zugriff auf Position 0 jetzt möglich? |
| [results.js](js/core/results.js) bei `renderEvents(...)` | Warum können `sorted.length` und `appState.events.length` verschieden sein? |
| [cards.js](js/views/cards.js#L166) bei `append` | Was liegt schon als Objekt vor und was wird jetzt sichtbar? Deaktiviere diesen Haltepunkt nach der ersten Karte. |

Starte mit einem leeren Ort, dann mit Basel über den Suchbutton ohne Vorschlagsauswahl. Wiederhole mit einem Vorschlag. Zeige im Netzwerk-Tab den Unterschied. Falls eine externe API ausfällt, erkläre den tatsächlich sichtbaren Fehlerweg.

**Kannst du diese Änderungen vorhersagen?** Lass die Dateien unverändert und beantworte die Fragen laut.

1. Was würde ohne `return;` im Zweig für den leeren Ort passieren?
2. Warum wäre `if (idx)` als Test für eine vorhandene Merklisten-ID falsch?
3. Was könnte beim Öffnen der ersten Karte nach dem Sortieren schiefgehen, wenn die App `events[0]` verwendet?
4. Warum genügt `JSON.parse` beim Neustart allein nicht für aktuelle Veranstaltungen?

<details>
<summary>Antworten erst nach dem eigenen Versuch aufklappen</summary>

1. Der Handler würde die Fehlermarkierung direkt entfernen und bei gültigem Datum die leere Suche weitergeben.
2. Position 0 gilt als falsch, der Rückgabewert -1 als wahr. Der korrekte Test für «gefunden» ist `idx !== -1`.
3. Die ursprüngliche Reihenfolge kann von der Anzeige abweichen. Es könnte sich das falsche Detail öffnen.
4. Das Einlesen stellt nur gespeicherte Werte wieder her. Neue Termine kennt erst die erneute API-Antwort.

</details>

Für die weitere Vorbereitung findest du in [KOMPETENZEN.md](KOMPETENZEN.md) die Fragen zu jeder C-Nummer. Erkläre bei der Abnahme offen, welche Unterstützung du beim Erstellen hattest. Zeige dein eigenes Verständnis, indem du vor dem Klick das Ergebnis vorhersagst und danach am Code begründest.
