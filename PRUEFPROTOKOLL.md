# BLBS-Events · Prüfprotokoll vom 13. Dezember 2026

[Zur Lernunterlage](KOMPETENZEN.md) · [Projekt starten](README.md)

## [C3] Änderungsnachweis

Ausgangsstand `515fe40`, Code nach dem Umbau `ef5f317`. Vor Beginn war der Arbeitsbaum sauber. Der Dokumentationsstand enthält zusätzlich README, dieses Protokoll und die Lernunterlage. Den vollständigen Unterschied einschliesslich neu angelegter Dateien kannst du lokal abrufen.

```powershell
git log --oneline --decorate -6
git show --stat ef5f317
git diff --stat 515fe40 HEAD
git diff 515fe40 ef5f317 -- index.html
git status --short
git check-ignore js/config.js m133-unterlagen/Lernjournal_M133.pdf
```

**Grenze des Nachweises.** Git dokumentiert die gespeicherten Stände. Ältere Commit-Nachrichten erklären teilweise nur grob, was sich geändert hat. Eine lückenlose frühere Arbeitschronik lässt sich daraus nicht verlässlich herleiten. C3 deshalb konservativ als teilweise erfüllt einstufen. Die ursprünglichen Commits wurden nicht umgeschrieben. Weder die lokale Konfiguration noch die Schulunterlagen sind Teil des Umbaus.

### Wo der bisherige Code jetzt liegt

| Ausgangspunkt | Heute | Nachweis |
|---|---|---|
| `app.js`, `initApp`, `appState` | [Start](js/core/init.js), [Zustand](js/core/state.js), [Speicher](js/core/storage.js) | C1, C2, C17, C18 |
| `ui.js`, `init` und Callbacks in `app.js` | [Eventhandler](js/core/events.js), [Ortssuche und Eventabruf](js/core/search.js), [Vorschläge](js/extras/autocomplete.js) | C5, C6, C14 |
| `app.js`, `searchLocation` und `fetchAutocompleteLocations` | [Gemeinsamer GeoAdmin-Request](js/api/geoadmin.js) | C9, C10, C11 |
| `app.js`, `fetchEventfrog`, `fetchEventfrogLocations`, `fetchOpenDataBS` | [Eventfrog-Events und -Orte](js/api/eventfrog.js), [Basel](js/api/basel.js), [Umwandlung](js/helpers/) | C5, C9, C10, C11, C14 |
| `app.js`, `onEventsLoaded`, Filter und Distanz | [Ergebnisse](js/core/results.js), [Filter](js/extras/filters.js), [Tags](js/extras/tags.js), [Luftlinie](js/extras/distance.js) | C5, C17, C18 |
| `ui.js`, `renderEvents`, `showEventDetails`, Meldungen | [Karten der Liste](js/views/cards.js), [Detail](js/views/details.js), [Status](js/views/status.js), [Formular](js/views/form.js) | C7, C8, C11–C16 |
| `app.js` und `ui.js`, Transport und Merken | [Fahrplanabruf](js/api/transport.js), [Tabelle](js/views/transport.js), [Merkliste](js/core/bookmarks.js), [Dialog](js/views/bookmarks.js) | C6–C14, C16, C17 je nach Abschnitt |
| `map.js`, `initMap`, `createEventPin`, `buildStyle` | [Karte mit vier Teilbereichen](js/extras/map/), [regionale Daten](js/api/regional.js), [Folgeseiten](js/helpers/pagination.js) | Extra mit C6, C7, C8, C9, C10, C11, C14, C15, C16 |
| `index.html` und `css/style.css` | [HTML](index.html) und [CSS](css/style.css) mit Lernmarkierungen und überprüfter Struktur | C4, C8, C13, C15, C16 |

Die Module importieren die benötigten Funktionen direkt. `loadSearchEvents` ruft zuerst Eventfrog und bei Bedarf Basel-Stadt auf. Die Animationen stehen bei der jeweiligen DOM-Änderung. `js/app.js.bak` ist eine alte Sicherung.

## Befunde aus dem Ausgangsstand und Korrekturen

| Beobachtung | Ursache und Änderung | Kontrolle |
|---|---|---|
| Nach einem Refresh fehlten gewählte Tags. | Beim Start wurde `activeTags` geleert. Änderungen werden jetzt sofort gesichert. Nur nicht mehr verfügbare Tags fallen nach dem erneuten Abruf weg. | Test mit `Gratis` vor und nach F5. |
| Nach dem Wegklicken einer Warnung blieb die nächste unsichtbar. | Bootstrap entfernte den gemeinsamen Knoten. Der Schliessen-Button blendet ihn nun über `hideAlert` aus. | Nacheinander Ausfall der Eventquellen und der Ortssuche simuliert. |
| Bei einem späten Vorschlag konnte die Liste nach dem Absenden wieder erscheinen. | Timer und laufende Vorschlagsanfrage werden beim Schliessen abgebrochen. Abbrüche lösen keine Fehlermeldung aus. | Eingabe mit sofortigem Enter und Auswahl mit Pfeiltaste und Enter getestet. |
| Öffnen und Merken konnten sich per Tastatur überschneiden. Die Listenmarkierung konnte nach dem Merken im Detail veraltet sein. | Der Handler der Karte ignoriert Ereignisse der inneren Buttons. Die Detailaktion aktualisiert auch das passende Listensymbol. | Detailaktion zum Hinzufügen und Entfernen sowie gespeicherte IDs getestet. |
| Bei leerer Eventfrog-Antwort oder fehlenden Ortsdetails war der Grund für eine Ersatzdarstellung teilweise nur in der Konsole sichtbar. | Meldungen für Fallback, Vorschläge und fehlende Ortsdaten ergänzt. | Leere Antwort, HTTP-Fehler, fehlende Ortsvorschläge und leere ÖV-Liste durchgespielt. |
| HTML-Fehler im Quelltext und in den erzeugten Karten. | Leeres Bild entfernt. Bilder entstehen mit URL. Äussere Kartenelemente mit eigenen Buttons sind Gruppen. Überschriften, ARIA und Kommentartrennlinien angepasst. | Siehe C4. |
| Der bestehende Basel-Abruf konnte trotz erfolgreicher Antwort leer bleiben. | Die ungefilterten ersten 100 Einträge enthielten im Test keine Koordinaten und unter anderem Daten von 2018. `100073` lieferte Gesundheitsdaten. Jetzt fragt die App nur `100074` ab, mit `tag_datum` ab dem heutigen Zürcher Kalendertag und vorhandenen Koordinaten. Auch Eventfrog nutzt das Schweizer Tagesdatum. | Live-Abfrage ergab 30 Termine. Nach dem Zusammenfassen gleichnamiger Events am selben Ort blieben sieben Listeneinträge. |

Der letzte Befund wurde beim Live-Test nach der Aufteilung anhand der übernommenen Abfrage und der echten Datensätze festgestellt. Das ursprüngliche zweite Dataset wurde im Ausgangstest mit künstlichen Eventdaten simuliert. Erst der Live-Vergleich zeigte, dass diese Annahme falsch war.

## Funktionstests

**Aufbau.** Automatisierte Tests in einem temporären Chromium-Browser mit Playwright, Zeitzone Europe/Zurich und lokalen Projektdateien unter einer simulierten HTTP-Adresse. Die im Projekt referenzierten Bibliotheken wurden für den Test separat zwischengespeichert. Die Tests liefen ohne lokale Konfigurationsdatei. Keine zusätzlichen App-Abhängigkeiten. Kein Test mit einem persönlichen Browserprofil.

### Gleiche Abläufe vor und nach dem Umbau

In beiden Durchgängen kamen kontrollierte JSON-Antworten zum Einsatz. Echte jQuery-, Bootstrap- und MapLibre-Bibliotheken liefen im Browser. Die Hintergrundkarte verwendete im Vergleich einen Teststil mit den lokalen GeoJSON-Dateien.

| Test | Ausgangsstand | Nach Umbau |
|---|---|---|
| Leeres Formular, Ortsvorschlag per Tastatur, Suche per Enter | bestanden | bestanden |
| Eventfrog über Worker, nachgeladener Veranstaltungsort, abgesagtes Event aussortiert | bestanden | bestanden |
| Titel sortieren, Gratis filtern, Radius erhöhen | bestanden | bestanden |
| Detail und ÖV-Tabelle, Merken, Dialog, erneuter Abruf und Sortierung nach Refresh | bestanden | bestanden |
| Tag nach Refresh | verloren | bleibt erhalten |
| Open-Data-Fallback | simulierte zweite Quelle | korrigierte Abfrage für 100074 |
| Leere API-Antwort und Ausfall | erste Meldung sichtbar | Meldungen sichtbar |
| Fehlerbox schliessen und nächste Meldung auslösen | unsichtbar | sichtbar |
| Karte öffnen, Marker aktivieren, zum Event wechseln | bestanden | bestanden |
| Seitenbreite bei 320, 375, 768, 1280 CSS-Pixeln | kein horizontaler Seitenüberlauf in der Testliste | gleiche Breiten und Spalten |

Die Breite der ersten Karte betrug bei diesen vier Fensterbreiten jeweils 296, 351, 336 und 356 CSS-Pixel. Diese Messung deckt die getestete Liste ab. Die Tests warteten auf die sichtbaren Elemente nach den jQuery-Übergängen. Eine Einzelbildprüfung der Animationen erfolgte nicht.

**Zusätzlich nach dem Umbau bestanden.** Zeit- und Kategoriefilter, keine Orts- oder ÖV-Treffer, Merken und Entfernen aus dem Detail, Einzel- und Komplettlöschung im Dialog, ungültiges JSON im LocalStorage, Radiusgrenzen, 0 km bei identischen Punkten und 111,2 km bei einem Breitengrad, Sortierung ohne Veränderung des Originals, vollständige und abgebrochene Seitennachladung. Alle 37 JS-Module sind von `init.js` aus erreichbar. Die relative Pfad- und Exportprüfung fand keine Importzyklen. Ein beim ersten Aufteilen entdeckter fehlender Funktionsabschluss in `pagination.js` wurde vor dem erfolgreichen Durchlauf korrigiert.

### Live-Ergebnisse als Momentaufnahme

- **Normale Suche in Chromium.** Basel, 10 km, alle Kategorien. GeoAdmin, Worker für Events und Ortsdetails sowie Transport antworteten mit HTTP 200. 94 Treffer und vier Fahrplanzeilen. Keine unbehandelten JavaScript-Fehler. Ein separater direkter Python-Test des Workers ergab HTTP 403. Für den Projektablauf war die Browserprüfung erfolgreich.
- **Ausfallprobe.** Nur die Worker-Antwort wurde künstlich auf HTTP 503 gesetzt. GeoAdmin, Basel-Stadt und der externe Kartenstil antworteten tatsächlich mit HTTP 200. Die Liste zeigte sieben Treffer. Die Karte zeigte fünf Veranstaltungsorte und warnte vor unvollständigen Eventfrog-Daten.
- Die Zahlen sind keine Sollwerte. Das Angebot ändert sich. Externe Bilddateien und sämtliche Kartenkacheln wurden nicht einzeln geprüft. Die Tests ersetzen keinen Betrieb auf allen Mobilgeräten oder eine Kontrolle der serverseitigen Worker-Konfiguration.

## [C4] HTML- und CSS-Validierung

**Werkzeug** Nu HTML Checker 26.12.12 (e4a9901) mit Java 22. Die Validierung erfolgte lokal. Der frühere Stand hatte unter anderem ein `img` ohne `src` oder `srcset`. Im erzeugten DOM lagen `h3`-Elemente in Karten mit `role="button"`. An Kartenmarkern meldete das Werkzeug noch verschachtelte Button-Rollen. Diese Stellen sind korrigiert.

**Geprüfter Stand des Refactorings** [index.html](index.html), [css/style.css](css/style.css) und sieben temporäre HTML-Snapshots aus Chromium. Die ersten fünf zeigten Vorschläge, Treffer, Detail mit ÖV, Merklisten-Dialog und den Zustand nach einem Marker-Klick. Zwei weitere enthielten die echte Trefferliste und ein echtes Detail. Die Snapshots enthalten externe Daten und gehören nicht ins Repository.

Die vollständige JSON-Ausgabe der gemeinsamen Prüfung bei Exitcode 0 lautete

```json
{"version":"26.12.12 (e4a9901)","messages":[]}
```

### Selbst wiederholen

1. Öffne die App über Apache. Lade eine Ansicht, warte bis die Animation fertig ist und öffne die DevTools-Konsole. Der folgende Befehl kopiert den aktuellen DOM samt Doctype. Speichere den Inhalt als UTF-8-Datei `ansicht.html` im temporären Verzeichnis. Lass persönliche Daten und Konfigurationen lokal.

   ```js
   copy('<!DOCTYPE html>\n' + document.documentElement.outerHTML)
   ```

2. Lege eine lokale Kopie des Nu HTML Checkers als `vnu.jar` bereit. Der folgende PowerShell-Befehl geht von einer JAR im aktuellen Ordner aus. Passe den Pfad bei Bedarf an.

   ```powershell
   java -jar .\vnu.jar --also-check-css --format json index.html css/style.css "$env:TEMP\ansicht.html"
   ```

3. Prüfe `messages` und den Exitcode. Wiederhole die Schritte für die übrigen Zustände. Fremde Inhalte oder geänderte Bibliotheken können andere Befunde ergeben.

## Bekannte Grenzen und offene Nachweise

- **C3** bleibt wegen der älteren Dokumentationslücken teilweise belegt. Für die nächsten Arbeiten gehören eine konkrete Begründung und der Test zum jeweiligen Commit.
- **C18** bezieht sich auf den Stand gemäss Projektantrag. Kartenausschnitt, offener Dialog und Detailansicht werden nicht wieder geöffnet. Ohne Netzwerk stehen keine aktuellen Events zur Verfügung. Ohne Speicherfreigabe ist kein dauerhafter Zustand möglich.
- **Datenqualität.** Basel-Stadt liefert teils nur ein Datum. Bei gesetzter Uhrzeit werden Events ohne bekannte Startzeit ausgeschlossen. Eventfrog erlaubt im lokalen Nachfilter eine Distanzabweichung von 25 %. Die Liste nutzt höchstens die erste Seite je Quelle. Gemerkte Eventdaten bleiben verfügbar. Bei älteren Einträgen mit nur einer ID hängt das Nachladen von den verfügbaren Daten der Anbieter ab.
- **Betrieb.** Ohne `js/config.js` ist eine 404-Meldung für die optionale Datei möglich. Der Worker funktionierte im Browsertest trotzdem. Für HTML-Beschreibungen verwendet das Projekt weiterhin eine einfache Sperrliste. Sie schützt nicht vollständig vor beliebigem fremdem Markup.
- **Abgrenzung.** Die öffentliche Git-Historie wurde nicht verändert. Die Einschätzung in [KOMPETENZEN.md](KOMPETENZEN.md) ersetzt weder dein Lernjournal noch die mündliche Beurteilung.

## Ergänzung zum Datumsfilter und zur Kartenübersicht

**Ausgangspunkt** `f32c6a0`. Seit diesem Stand teilen sich Liste und Karte [filterEventsByOptions](js/extras/filters.js). Die Karte speichert ihre Auswahl getrennt unter `mapFilters`, zählt passende Events vor der Gruppierung und aktualisiert die Marker direkt. Das Datum der Ortssuche fliesst in beide API-Abfragen ein. Die bisherigen Mengenbegrenzungen der Liste gelten weiterhin.

**Erneute Prüfung in Chromium am 13. Dezember 2026**

- Mit Testdaten ergaben vier Events drei Orte. Zwei Konzerte lagen am selben Ort. Ein Zeitfilter reduzierte diese Gruppe auf ein Konzert. Ein anderer Tag lieferte null Treffer und entfernte alle Marker. Zurücksetzen brachte alle vier Events zurück.
- Getrennte Auswahl in Karte und Liste nach F5, kombinierte Kategorie-, Datums- und Zeitfilter, Start genau zur Mindestzeit, Tageswechsel in Zürich, mehrtägige Events und Pausentage bei Basel-Stadt bestanden.
- Bei 320, 375, 768, 1024 und 1280 CSS-Pixeln entstand in beiden Ansichten kein horizontaler Seitenüberlauf. Die bisherigen Browserprüfungen für Ortssuche, ÖV, Merkliste, Sortierung und Fehlerfälle liefen ebenfalls durch.
- Live-Suche für Basel am 19. Dezember 2026 als gewähltem Veranstaltungstag ergab im Test 98 Eventfrog-Treffer. Beim simulierten Worker-Ausfall ergab die echte Abfrage für den 13. Dezember zwei Basler Treffer. Die Kartenfilter wurden mit kontrollierten Testdaten geprüft.
- [C4] Nu HTML Checker 26.12.12 meldete für HTML, CSS und acht aktuelle DOM-Snapshots keine Fehler und keine Warnungen. Darunter waren die gefilterte Karte und beide Live-Listen.

## Vereinfachung vom 14. Dezember 2026

Der Vergleich mit `8f1de11` ergab in Edge an 21 sichtbaren Prüfpunkten dieselben Ausgaben. Geprüft wurden die Ortssuche und Vorschläge, leere Antworten und Ausfälle, ÖV-Details, die Merkliste samt alten IDs, Neuladen und Zurücksetzen sowie Kartenfilter und Marker. Die Datenquellen lieferten kontrollierte Antworten. Für die Karteninteraktion kam eine Testversion der MapLibre-Schnittstelle zum Einsatz.

Ein separater Vergleich der Daten und Einstellungen ergab dieselben Sortierungen, Tag- und Zeitfilter, umgewandelten Events und gespeicherten Merklisten.

Zusätzlich geprüft wurden der erneute Kartenabruf nach dem Ausfall einer Quelle und zwei sich überschneidende Suchen. Die spätere Antwort der älteren Anfrage überschreibt die neueste Suche nicht.
