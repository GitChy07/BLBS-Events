/**
 * BLBS-Events – app.js
 * Modul-133-Projektarbeit
 *
 * Reine clientseitige jQuery-Applikation.
 * Benötigte Bibliotheken (via CDN, Reihenfolge in index.html):
 *   1. jQuery 3.7.1 (full, min)
 *   2. Bootstrap 5.3.3 JS Bundle
 *   3. js/config.js  (enthält CONFIG.EVENTFROG_API_KEY)
 *
 * APIs:
 *   - Ortssuche:     https://api3.geo.admin.ch/rest/services/api/SearchServer
 *   - Events:        Eventfrog Public API / data.bs.ch (Open Data BS)
 *   - ÖV-Fahrplan:  https://transport.opendata.ch/v1/connections
 *
 * @author  [Dein Name]
 * @version 0.1.0 – Grundgerüst (TODO-Skelette, noch ohne fertige API-Logik)
 */

'use strict';

// ===========================================================================
// GLOBALER ZUSTAND (State)
// ===========================================================================

/**
 * Zentrales State-Objekt der Applikation.
 * Wird bei jeder Suche aktualisiert und im localStorage persistiert.
 */
let appState = {
  /** Zuletzt gesuchter Ort (Freitext) */
  lastQuery: '',
  /** Breitengrad des gesuchten Orts */
  searchLat: null,
  /** Längengrad des gesuchten Orts */
  searchLng: null,
  /** Gewählter Suchradius in km */
  radius: 10,
  /** Gewählte Kategorie ('all' | 'markets' | 'concerts' | 'culture') */
  category: 'all',
  /** Zuletzt geladene Event-Objekte (Array) */
  events: [],
  /** Aktuell angezeigtes Event-Objekt (oder null) */
  currentEvent: null,
  /** Gemerkte Event-IDs (Set, wird in localStorage als Array serialisiert) */
  bookmarks: []
};

/** localStorage-Schlüssel für den persistierten State */
const STORAGE_KEY = 'blbsEventsState';

// ===========================================================================
// DOCUMENT READY
// ===========================================================================

$(document).ready(function () {

  // -------------------------------------------------------------------------
  // Applikation initialisieren
  // -------------------------------------------------------------------------
  initApp();

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Suchformular abschicken
  // -------------------------------------------------------------------------
  $('#searchForm').on('submit', function (event) {
    event.preventDefault(); // Standard-Formular-Absenden verhindern

    // Eingaben auslesen
    const query    = $('#locationInput').val().trim();
    const radius   = parseInt($('#radiusSelect').val(), 10);
    const category = $('#categorySelect').val();

    // Einfache Client-seitige Validierung
    if (!query) {
      $('#locationInput').addClass('is-invalid');
      return;
    }
    $('#locationInput').removeClass('is-invalid');

    // State aktualisieren
    appState.lastQuery = query;
    appState.radius    = radius;
    appState.category  = category;

    // Ergebnis- und Detail-Sektion zurücksetzen
    $('#detailSection').addClass('d-none');
    $('#resultsSection').addClass('d-none');
    $('#eventsContainer').empty();

    // Ortssuche starten (geo.admin.ch → Koordinaten holen)
    searchLocation(query);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Zurück-Button (Detail → Ergebnisliste)
  // -------------------------------------------------------------------------
  $('#backToResultsBtn').on('click', function () {
    $('#detailSection').slideUp(300, function () {
      $(this).addClass('d-none').css('display', ''); // Klasse + Inline-Style zurücksetzen
    });
    $('#resultsSection').removeClass('d-none').hide().fadeIn(400);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Merklisten-Button in der Navbar
  // -------------------------------------------------------------------------
  $('#bookmarkBtn').on('click', function () {
    // TODO: Merkliste in einem Modal oder einer separaten Ansicht anzeigen
    showAlert(
      '<i class="bi bi-bookmark-heart me-2"></i>Merkliste: Funktion noch nicht implementiert.',
      'info'
    );
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Merken-Button in der Detail-Sektion
  // -------------------------------------------------------------------------
  $('#bookmarkEventBtn').on('click', function () {
    if (!appState.currentEvent) return;
    toggleBookmark(appState.currentEvent);
  });

});
// /$(document).ready


// ===========================================================================
// FUNKTION: initApp
// ===========================================================================

/**
 * Initialisiert die Applikation beim ersten Laden der Seite.
 * Stellt den letzten Zustand (Suchfelder, Merkliste) aus dem localStorage wieder her.
 */
function initApp() {
  // Zustand aus localStorage laden
  const savedState = loadStateFromStorage();

  if (savedState) {
    // Felder wiederherstellen
    appState = Object.assign(appState, savedState);

    if (appState.lastQuery)  $('#locationInput').val(appState.lastQuery);
    if (appState.radius)     $('#radiusSelect').val(appState.radius);
    if (appState.category)   $('#categorySelect').val(appState.category);
  }

  // Merklisten-Badge aktualisieren
  updateBookmarkBadge();

  console.log('[BLBS-Events] App initialisiert. State:', appState);
}


// ===========================================================================
// FUNKTIONEN: State-Persistenz (localStorage)
// ===========================================================================

/**
 * Speichert den aktuellen appState im localStorage.
 * Hinweis: Das `events`-Array wird aus Speichergründen NICHT persistiert.
 *
 * @param {Object} state - Das zu persistierende State-Objekt.
 */
function saveStateToStorage(state) {
  try {
    // Events nicht persistieren (können gross sein)
    const stateToPersist = Object.assign({}, state, { events: [], currentEvent: null });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToPersist));
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', err);
  }
}

/**
 * Lädt den persistierten State aus dem localStorage.
 *
 * @returns {Object|null} Gespeicherter State oder null, falls nichts vorhanden.
 */
function loadStateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', err);
    return null;
  }
}


// ===========================================================================
// FUNKTIONEN: UI-Hilfsfunktionen
// ===========================================================================

/**
 * Zeigt eine Bootstrap-Alert-Box mit einer Nachricht an.
 * Versteckt sie nach 8 Sekunden automatisch.
 *
 * @param {string} message - HTML-Inhalt der Nachricht (darf Icons enthalten).
 * @param {string} [type='warning'] - Bootstrap-Alert-Typ ('success'|'danger'|'warning'|'info').
 */
function showAlert(message, type) {
  type = type || 'warning';

  $('#alertBox')
    .removeClass()                        // Alle Klassen entfernen
    .addClass('alert alert-' + type + ' mt-4') // Bootstrap-Klassen setzen
    .html(message)
    .removeClass('d-none')
    .hide()
    .fadeIn(300);

  // Nach 8 Sekunden automatisch ausblenden
  setTimeout(function () {
    $('#alertBox').fadeOut(400, function () {
      $(this).addClass('d-none');
    });
  }, 8000);
}

/**
 * Blendet den globalen Lade-Spinner ein oder aus.
 *
 * @param {boolean} isLoading - true = Spinner einblenden, false = ausblenden.
 */
function toggleLoading(isLoading) {
  if (isLoading) {
    $('#loadingSpinner').removeClass('d-none').hide().fadeIn(200);
  } else {
    $('#loadingSpinner').fadeOut(200, function () {
      $(this).addClass('d-none').css('display', '');
    });
  }
}

/**
 * Aktualisiert den Zähler-Badge beim Merklisten-Button in der Navbar.
 */
function updateBookmarkBadge() {
  const count = appState.bookmarks.length;
  const $badge = $('#bookmarkCount');

  if (count > 0) {
    $badge.text(count).removeClass('d-none');
  } else {
    $badge.addClass('d-none');
  }
}


// ===========================================================================
// FUNKTION: searchLocation (API: api3.geo.admin.ch)
// ===========================================================================

/**
 * Sucht Koordinaten für einen Ortsnamen über die Swisstopo GeoAdmin API.
 * Ruft nach erfolgreichem Fund fetchEvents() auf.
 *
 * API-Doku: https://api3.geo.admin.ch/services/sdiservices.html#search
 * Endpunkt: GET https://api3.geo.admin.ch/rest/services/api/SearchServer
 * Parameter:
 *   - searchText: Suchbegriff
 *   - type: locations
 *   - origins: gg25,kantone (Gemeinden + Kantone)
 *   - limit: 1
 *
 * Koordinatensystem: LV95 (EPSG:2056) → muss in WGS84 umgerechnet werden!
 *
 * @param {string} query - Ortsname (z. B. "Liestal", "Basel").
 */
function searchLocation(query) {
  toggleLoading(true);
  $('#alertBox').addClass('d-none'); // Bestehende Alerts ausblenden

  // TODO: $.ajax-Request an api3.geo.admin.ch implementieren.
  //
  // Beispiel-Request:
  //   $.ajax({
  //     url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
  //     method: 'GET',
  //     data: {
  //       searchText: query,
  //       type: 'locations',
  //       origins: 'gg25,kantone',
  //       limit: 5
  //     },
  //     success: function (response) {
  //       if (!response.results || response.results.length === 0) {
  //         toggleLoading(false);
  //         showAlert('Ort «' + query + '» nicht gefunden. Bitte präzisieren.', 'warning');
  //         return;
  //       }
  //
  //       // Koordinaten auslesen (LV95 → WGS84 umrechnen!)
  //       const result = response.results[0].attrs;
  //       // TODO: LV95-Koordinaten (result.y / result.x) nach WGS84 konvertieren.
  //       //       Hilfsfunktion lv95ToWgs84(east, north) noch zu implementieren.
  //       const lat = /* WGS84-Breitengrad */;
  //       const lng = /* WGS84-Längengrad */;
  //
  //       appState.searchLat = lat;
  //       appState.searchLng = lng;
  //       saveStateToStorage(appState);
  //
  //       fetchEvents(lat, lng, appState.radius, appState.category);
  //     },
  //     error: function (xhr, status, error) {
  //       toggleLoading(false);
  //       showAlert('Fehler bei der Ortssuche: ' + error, 'danger');
  //     }
  //   });

  // Platzhalter – entfernen, sobald der echte API-Call implementiert ist:
  console.log('[searchLocation] TODO: API-Call für Ort «' + query + '» implementieren.');
  toggleLoading(false);
  showAlert(
    '<i class="bi bi-exclamation-triangle me-2"></i>' +
    'searchLocation() ist noch nicht implementiert. Bitte TODO in app.js bearbeiten.',
    'info'
  );
}


// ===========================================================================
// FUNKTION: fetchEvents (API: Eventfrog / data.bs.ch)
// ===========================================================================

/**
 * Lädt Events aus der Eventfrog Public API (oder Open Data BS) für
 * den gegebenen Standort und filtert nach Radius und Kategorie.
 *
 * API-Key wird aus CONFIG.EVENTFROG_API_KEY (js/config.js) gelesen.
 *
 * @param {number} lat      - WGS84-Breitengrad des Suchzentrums.
 * @param {number} lng      - WGS84-Längengrad des Suchzentrums.
 * @param {number} radius   - Suchradius in km.
 * @param {string} category - Kategorie-Filter ('all'|'markets'|'concerts'|'culture').
 */
function fetchEvents(lat, lng, radius, category) {
  toggleLoading(true);

  // TODO: $.ajax-Request an Eventfrog-API oder data.bs.ch implementieren.
  //
  // Eventfrog-Beispiel:
  //   const apiKey = CONFIG.EVENTFROG_API_KEY;
  //   $.ajax({
  //     url: 'https://eventfrog.ch/api/v1/events',  // <-- echten Endpunkt prüfen!
  //     method: 'GET',
  //     headers: { 'Authorization': 'Bearer ' + apiKey },
  //     data: {
  //       lat: lat,
  //       lng: lng,
  //       radius: radius,
  //       category: category !== 'all' ? category : undefined,
  //       limit: 50
  //     },
  //     success: function (response) {
  //       const events = response.data || [];   // Struktur je nach API anpassen!
  //
  //       // Distanz für jeden Event berechnen und anhängen
  //       events.forEach(function (evt) {
  //         evt.distance = calculateDistance(lat, lng, evt.lat, evt.lng);
  //       });
  //
  //       // Nach Distanz sortieren
  //       events.sort(function (a, b) { return a.distance - b.distance; });
  //
  //       appState.events = events;
  //       saveStateToStorage(appState);
  //
  //       toggleLoading(false);
  //       renderEvents(events);
  //     },
  //     error: function (xhr, status, error) {
  //       toggleLoading(false);
  //       showAlert('Fehler beim Laden der Events: ' + error, 'danger');
  //     }
  //   });

  // Platzhalter – entfernen, sobald der echte API-Call implementiert ist:
  console.log('[fetchEvents] TODO: API-Call implementieren. lat=' + lat + ' lng=' + lng);
  toggleLoading(false);
}


// ===========================================================================
// FUNKTION: calculateDistance (Haversine-Formel)
// ===========================================================================

/**
 * Berechnet die Luftlinien-Distanz zwischen zwei WGS84-Koordinaten
 * mithilfe der Haversine-Formel.
 *
 * @param {number} lat1 - Breitengrad Punkt 1 (Dezimalgrad).
 * @param {number} lon1 - Längengrad Punkt 1 (Dezimalgrad).
 * @param {number} lat2 - Breitengrad Punkt 2 (Dezimalgrad).
 * @param {number} lon2 - Längengrad Punkt 2 (Dezimalgrad).
 * @returns {number} Distanz in Kilometern (gerundet auf 1 Dezimalstelle).
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  /** Erdradius in Kilometern */
  const R = 6371;

  /**
   * Hilfsfunktion: Grad → Bogenmass
   * @param {number} deg
   * @returns {number}
   */
  function toRad(deg) {
    return deg * (Math.PI / 180);
  }

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 10) / 10; // 1 Dezimalstelle
}


// ===========================================================================
// FUNKTION: renderEvents (DOM-Manipulation)
// ===========================================================================

/**
 * Erstellt Bootstrap-Cards für jeden Event und fügt sie animiert in den DOM ein.
 * Verwendet jQuery .fadeIn() für einen sanften Einblend-Effekt.
 *
 * @param {Array<Object>} events - Array von Event-Objekten (von fetchEvents geliefert).
 *   Erwartet mind. folgende Felder pro Objekt:
 *     - id:          Eindeutige Event-ID
 *     - title:       Titel des Events
 *     - date:        Datum (als String oder Date-Objekt)
 *     - location:    Ortsname
 *     - category:    Kategorie-String
 *     - distance:    Distanz in km (Number, berechnet durch calculateDistance)
 *     - imageUrl:    URL des Vorschaubilds (optional)
 *     - description: Kurzbeschreibung (optional)
 */
function renderEvents(events) {
  const $container = $('#eventsContainer');
  $container.empty(); // Alte Inhalte löschen

  if (!events || events.length === 0) {
    showAlert(
      '<i class="bi bi-search me-2"></i>' +
      'Keine Events im gewählten Bereich gefunden. Bitte Radius oder Kategorie anpassen.',
      'warning'
    );
    $('#resultsSection').addClass('d-none');
    return;
  }

  // Treffer-Anzahl aktualisieren
  $('#resultsCount').text(events.length);
  $('#resultsSection').removeClass('d-none').hide().fadeIn(400);

  // Für jeden Event eine Card erstellen
  events.forEach(function (evt, index) {

    // TODO: Felder je nach tatsächlicher API-Antwortstruktur anpassen.
    //       Platzhalter-Werte sind mit || '' abgesichert.
    const title       = evt.title       || 'Unbekannter Event';
    const date        = evt.date        || '–';
    const location    = evt.location    || '–';
    const category    = evt.category    || '–';
    const distance    = evt.distance    !== undefined ? evt.distance + ' km' : '–';
    const imageUrl    = evt.imageUrl    || '';
    const description = evt.description || '';

    // Bootstrap-Card HTML aufbauen
    const cardHtml =
      '<div class="col-12 col-sm-6 col-xl-4">' +
        '<div class="card h-100 shadow-sm event-card" ' +
             'data-event-index="' + index + '" ' +
             'role="button" ' +
             'tabindex="0" ' +
             'aria-label="Event: ' + $('<div>').text(title).html() + '">' +

          // Bild (nur wenn vorhanden)
          (imageUrl
            ? '<img src="' + imageUrl + '" class="card-img-top" alt="' + $('<div>').text(title).html() + '" style="max-height:160px;object-fit:cover;">'
            : '<div class="bg-primary bg-opacity-10 d-flex align-items-center justify-content-center" style="height:120px;">' +
                '<i class="bi bi-calendar-event text-primary" style="font-size:3rem;"></i>' +
              '</div>') +

          '<div class="card-body d-flex flex-column">' +

            // Kategorie-Badge
            '<span class="badge bg-secondary mb-2 align-self-start">' + $('<div>').text(category).html() + '</span>' +

            // Titel
            '<h3 class="card-title h6">' + $('<div>').text(title).html() + '</h3>' +

            // Metadaten
            '<ul class="list-unstyled small text-muted mt-auto mb-0">' +
              '<li><i class="bi bi-calendar3 me-1"></i>' + $('<div>').text(date).html() + '</li>' +
              '<li><i class="bi bi-geo-alt me-1"></i>' + $('<div>').text(location).html() + '</li>' +
              '<li><i class="bi bi-signpost-split me-1"></i>' + distance + '</li>' +
            '</ul>' +

          '</div>' + // /.card-body
          '<div class="card-footer text-end">' +
            '<button class="btn btn-primary btn-sm show-detail-btn" ' +
                    'data-event-index="' + index + '" type="button">' +
              '<i class="bi bi-arrow-right me-1"></i>Details' +
            '</button>' +
          '</div>' +

        '</div>' + // /.card
      '</div>';   // /.col

    // Card animiert einblenden (gestaffelt per Index)
    const $card = $(cardHtml).hide();
    $container.append($card);
    $card.delay(index * 60).fadeIn(300);
  });

  // -------------------------------------------------------------------------
  // Klick-Handler für Event-Cards (delegiert auf Container)
  // -------------------------------------------------------------------------
  $container.off('click.eventcard').on('click.eventcard', '.show-detail-btn, .event-card', function (e) {
    // Doppelauslösung vermeiden, wenn der Button geklickt wird
    if ($(e.target).hasClass('show-detail-btn') || $(e.target).closest('.show-detail-btn').length) {
      const index = $(e.currentTarget).data('event-index') ||
                    $(e.target).closest('.show-detail-btn').data('event-index');
      showEventDetails(appState.events[index]);
    } else if ($(e.currentTarget).hasClass('event-card')) {
      const index = $(e.currentTarget).data('event-index');
      showEventDetails(appState.events[index]);
    }
  });

  // Keyboard-Zugänglichkeit: Enter/Space auf Cards
  $container.off('keydown.eventcard').on('keydown.eventcard', '.event-card', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const index = $(this).data('event-index');
      showEventDetails(appState.events[index]);
    }
  });
}


// ===========================================================================
// FUNKTION: showEventDetails
// ===========================================================================

/**
 * Befüllt die Detail-Sektion (#detailSection) mit den Daten des gewählten Events
 * und blendet sie mit jQuery .slideDown() animiert ein.
 * Startet ausserdem fetchTransportConnections() für die ÖV-Verbindungen.
 *
 * @param {Object} eventObj - Event-Objekt aus appState.events.
 *   Erwartet mind. folgende Felder:
 *     - id:          Eindeutige Event-ID
 *     - title:       Titel
 *     - date:        Datum (String oder Date)
 *     - location:    Ortsname
 *     - distance:    Distanz in km
 *     - price:       Preis (String, z. B. "CHF 15.–" oder "Kostenlos")
 *     - minAge:      Mindestalter (Number oder null)
 *     - description: Vollständige Beschreibung
 *     - locationName: Name des Veranstaltungsorts (für ÖV-Suche)
 */
function showEventDetails(eventObj) {
  if (!eventObj) return;

  // Aktuellen Event im State speichern
  appState.currentEvent = eventObj;

  // Detail-Felder befüllen
  // TODO: Feldnamen je nach tatsächlicher API-Antwortstruktur anpassen.
  $('#detailTitle').html(
    '<i class="bi bi-calendar2-event me-2"></i>' +
    $('<div>').text(eventObj.title || 'Event-Details').html()
  );
  $('#detailDate').text(eventObj.date        || '–');
  $('#detailLocation').text(eventObj.location || '–');
  $('#detailDistance').text(
    eventObj.distance !== undefined ? eventObj.distance + ' km Luftlinie' : '–'
  );
  $('#detailPrice').text(eventObj.price  || 'k. A.');
  $('#detailAge').text(
    eventObj.minAge ? 'Ab ' + eventObj.minAge + ' Jahren' : 'Keine Altersbeschränkung'
  );
  $('#detailDescription').text(eventObj.description || 'Keine Beschreibung vorhanden.');

  // Merken-Button-Status aktualisieren
  updateBookmarkButton(eventObj.id);

  // Ergebnis-Sektion ausblenden, Detail-Sektion einblenden
  $('#resultsSection').fadeOut(200, function () {
    $(this).addClass('d-none').css('display', '');
    $('#detailSection')
      .removeClass('d-none')
      .hide()
      .slideDown(350);

    // Scroll zu Detail-Sektion
    $('html, body').animate({ scrollTop: $('#detailSection').offset().top - 80 }, 400);
  });

  // ÖV-Verbindungen laden
  const fromLocation = appState.lastQuery || 'Basel';
  const toLocation   = eventObj.locationName || eventObj.location || '';

  if (toLocation) {
    fetchTransportConnections(fromLocation, toLocation);
  } else {
    $('#transportList').html(
      '<p class="text-muted"><i class="bi bi-exclamation-circle me-1"></i>' +
      'Kein Zielort verfügbar für ÖV-Suche.</p>'
    );
  }
}


// ===========================================================================
// FUNKTION: fetchTransportConnections (API: transport.opendata.ch)
// ===========================================================================

/**
 * Lädt ÖV-Verbindungen vom OpenTransport-API und rendert sie in #transportList.
 *
 * API-Doku:  https://transport.opendata.ch/docs.html
 * Endpunkt:  GET https://transport.opendata.ch/v1/connections
 * Parameter:
 *   - from:   Abfahrtsort (Haltestellenname oder Ort)
 *   - to:     Zielort (Haltestellenname oder Ort)
 *   - limit:  Anzahl Verbindungen (max. 6)
 *
 * @param {string} fromLocation - Abfahrtsort (Freitext, z. B. "Basel SBB").
 * @param {string} toLocation   - Zielort (Freitext, z. B. "Liestal").
 */
function fetchTransportConnections(fromLocation, toLocation) {
  const $list    = $('#transportList');
  const $spinner = $('#transportSpinner');

  // Spinner einblenden, Liste leeren
  $spinner.removeClass('d-none');
  $list.empty();

  // TODO: $.ajax-Request an transport.opendata.ch implementieren.
  //
  // Beispiel:
  //   $.ajax({
  //     url: 'https://transport.opendata.ch/v1/connections',
  //     method: 'GET',
  //     data: {
  //       from:  fromLocation,
  //       to:    toLocation,
  //       limit: 4
  //     },
  //     success: function (response) {
  //       $spinner.addClass('d-none');
  //
  //       const connections = response.connections || [];
  //       if (connections.length === 0) {
  //         $list.html('<p class="text-muted">Keine Verbindungen gefunden.</p>');
  //         return;
  //       }
  //
  //       // Verbindungen als Bootstrap-Tabelle rendern
  //       let tableHtml =
  //         '<table class="table table-sm table-striped" id="transportTable">' +
  //           '<thead>' +
  //             '<tr>' +
  //               '<th scope="col">Abfahrt</th>' +
  //               '<th scope="col">Ankunft</th>' +
  //               '<th scope="col">Dauer</th>' +
  //               '<th scope="col">Umstiege</th>' +
  //             '</tr>' +
  //           '</thead>' +
  //           '<tbody>';
  //
  //       connections.forEach(function (conn) {
  //         // TODO: Felder aus conn.from.departure, conn.to.arrival, conn.duration, conn.transfers auslesen
  //         tableHtml +=
  //           '<tr>' +
  //             '<td>' + (conn.from.departure || '–') + '</td>' +
  //             '<td>' + (conn.to.arrival    || '–') + '</td>' +
  //             '<td>' + (conn.duration      || '–') + '</td>' +
  //             '<td>' + (conn.transfers     || 0)   + '</td>' +
  //           '</tr>';
  //       });
  //
  //       tableHtml += '</tbody></table>';
  //       $list.hide().html(tableHtml).fadeIn(300);
  //     },
  //     error: function (xhr, status, error) {
  //       $spinner.addClass('d-none');
  //       $list.html(
  //         '<p class="text-danger"><i class="bi bi-exclamation-triangle me-1"></i>' +
  //         'Fehler beim Laden der ÖV-Verbindungen: ' + error + '</p>'
  //       );
  //     }
  //   });

  // Platzhalter – entfernen, sobald der echte API-Call implementiert ist:
  console.log('[fetchTransportConnections] TODO: API-Call implementieren. Von: ' + fromLocation + ' → Nach: ' + toLocation);
  $spinner.addClass('d-none');
  $list.html(
    '<p class="text-muted">' +
    '<i class="bi bi-exclamation-triangle me-2"></i>' +
    'fetchTransportConnections() ist noch nicht implementiert. Bitte TODO in app.js bearbeiten.' +
    '</p>'
  );
}


// ===========================================================================
// FUNKTIONEN: Merkliste (Bookmarks)
// ===========================================================================

/**
 * Fügt einen Event zur Merkliste hinzu oder entfernt ihn daraus (Toggle).
 * Persistiert den aktualisierten State im localStorage.
 *
 * @param {Object} eventObj - Event-Objekt mit mind. einer `id`-Eigenschaft.
 */
function toggleBookmark(eventObj) {
  if (!eventObj || !eventObj.id) return;

  const idStr = String(eventObj.id);
  const idx   = appState.bookmarks.indexOf(idStr);

  if (idx === -1) {
    // Noch nicht gemerkt → hinzufügen
    appState.bookmarks.push(idStr);
    showAlert('<i class="bi bi-bookmark-check me-2"></i>Event zur Merkliste hinzugefügt.', 'success');
  } else {
    // Bereits gemerkt → entfernen
    appState.bookmarks.splice(idx, 1);
    showAlert('<i class="bi bi-bookmark-x me-2"></i>Event von der Merkliste entfernt.', 'info');
  }

  saveStateToStorage(appState);
  updateBookmarkBadge();
  updateBookmarkButton(eventObj.id);
}

/**
 * Aktualisiert das Icon und den Label-Text des Merken-Buttons in der Detail-Sektion.
 *
 * @param {string|number} eventId - ID des aktuell angezeigten Events.
 */
function updateBookmarkButton(eventId) {
  const isBookmarked = appState.bookmarks.indexOf(String(eventId)) !== -1;

  if (isBookmarked) {
    $('#bookmarkIcon').removeClass('bi-bookmark').addClass('bi-bookmark-fill');
    $('#bookmarkBtnLabel').text('Gemerkt');
    $('#bookmarkEventBtn').removeClass('btn-outline-light').addClass('btn-light');
  } else {
    $('#bookmarkIcon').removeClass('bi-bookmark-fill').addClass('bi-bookmark');
    $('#bookmarkBtnLabel').text('Merken');
    $('#bookmarkEventBtn').removeClass('btn-light').addClass('btn-outline-light');
  }
}
