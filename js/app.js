/**
 * BLBS-Events – app.js
 * Modul-133-Projektarbeit
 *
 * Reine clientseitige jQuery-Applikation (HTML5 / CSS3 / JavaScript, kein PHP).
 * Benötigte Bibliotheken (via CDN, Reihenfolge in index.html):
 *   1. jQuery 3.7.1 (full, min)
 *   2. Bootstrap 5.3.3 JS Bundle
 *   3. js/config.js  (enthält CONFIG.EVENTFROG_API_KEY – optional, nur lokal)
 *
 * Verwendete APIs:
 *   API 1 – Ortssuche:   https://api3.geo.admin.ch/rest/services/api/SearchServer
 *   API 2 – Events:      https://api.eventfrog.net/api/v1/event  (mit Key)
 *                        https://data.bs.ch/api/explore/v2.1/... (Fallback ohne Key)
 *   API 3 – ÖV-Fahrplan: https://transport.opendata.ch/v1/connections
 *
 * Erfüllte Kompetenzen: C1, C2, C5–C12, C14, C16–C18
 *
 * @author  [Dein Name]
 * @version 1.0.0 – vollständige Implementierung
 */

'use strict';

// ===========================================================================
// SICHERER API-KEY-ZUGRIFF (C14: Sicherheit / Konfiguration)
// ---------------------------------------------------------------------------
// Funktioniert sowohl lokal mit js/config.js als auch auf GitHub Pages ohne
// config.js – in diesem Fall wird der Fallback (Open Data BS) verwendet.
// ===========================================================================

/**
 * Eventfrog-API-Key aus der lokalen config.js.
 * Leer (""), wenn CONFIG nicht vorhanden oder Platzhalter-Wert eingetragen.
 * @type {string}
 */
const apiKey = (
  typeof CONFIG !== 'undefined' &&
  CONFIG.EVENTFROG_API_KEY &&
  CONFIG.EVENTFROG_API_KEY !== 'DEIN_API_KEY_HIER'
) ? CONFIG.EVENTFROG_API_KEY : '';


// ===========================================================================
// GLOBALER ZUSTAND (State) – C9: Zustandsverwaltung
// ===========================================================================

/**
 * Zentrales State-Objekt der Applikation.
 * Wird bei jeder Suche aktualisiert und im localStorage persistiert.
 *
 * @type {{
 *   lastQuery:   string,
 *   searchLat:   number|null,
 *   searchLng:   number|null,
 *   locationLabel: string,
 *   radius:      number,
 *   category:    string,
 *   lastSearchAt: string|null,
 *   events:      Array<Object>,
 *   currentEvent: Object|null,
 *   bookmarks:   Array<string>
 * }}
 */
let appState = {
  /** Zuletzt gesuchter Ort (Freitext, für ÖV-Suche als Abfahrtsort) */
  lastQuery: '',
  /** Breitengrad des gesuchten Orts (WGS84) */
  searchLat: null,
  /** Längengrad des gesuchten Orts (WGS84) */
  searchLng: null,
  /** Lesbare Ortsbezeichnung (aus Geo-API, HTML-Tags entfernt) */
  locationLabel: '',
  /** Gewählter Suchradius in km */
  radius: 10,
  /** Gewählte Kategorie ('all' | 'markets' | 'concerts' | 'culture') */
  category: 'all',
  /** ISO-Zeitstempel der letzten erfolgreichen Suche */
  lastSearchAt: null,
  /** Zuletzt geladene Event-Objekte (nicht persistiert – zu gross) */
  events: [],
  /** Aktuell angezeigtes Event-Objekt */
  currentEvent: null,
  /** Gemerkte Event-IDs als String-Array (wird in localStorage gespeichert) */
  bookmarks: []
};

/** localStorage-Schlüssel */
const STORAGE_KEY = 'blbsEventsState';


// ===========================================================================
// DOCUMENT READY – C1: Seiteninitialisierung
// ===========================================================================

$(document).ready(function () {

  // App initialisieren (State aus localStorage laden, letzte Suche wiederholen)
  initApp();

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Suchformular abschicken (C5: Formulare / Validierung)
  // -------------------------------------------------------------------------
  $('#searchForm').on('submit', function (e) {
    e.preventDefault();

    const query    = $('#locationInput').val().trim();
    const radius   = parseInt($('#radiusSelect').val(), 10);
    const category = $('#categorySelect').val();

    // Clientseitige Pflichtfeld-Validierung
    if (!query) {
      $('#locationInput').addClass('is-invalid');
      return;
    }
    $('#locationInput').removeClass('is-invalid');

    // State aktualisieren
    appState.lastQuery = query;
    appState.radius    = radius;
    appState.category  = category;

    // UI zurücksetzen
    $('#detailSection').hide().addClass('d-none');
    $('#resultsSection').hide().addClass('d-none');
    $('#eventsContainer').empty();
    $('#alertBox').addClass('d-none');

    // Ortssuche starten → Koordinaten holen → Events laden
    searchLocation(query);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Zurück-Button (Detail → Ergebnisliste)
  // -------------------------------------------------------------------------
  $('#backToResultsBtn').on('click', function () {
    // Detail-Sektion mit slideUp ausblenden
    $('#detailSection').slideUp(300, function () {
      $(this).addClass('d-none').css('display', '');
    });
    // Ergebnisliste wieder einblenden
    $('#resultsSection').removeClass('d-none').hide().fadeIn(400);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Merklisten-Button in der Navbar (C11: WebStorage)
  // -------------------------------------------------------------------------
  $('#bookmarkBtn').on('click', function () {
    showBookmarkModal();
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
// FUNKTION: initApp – C1, C9, C11
// ===========================================================================

/**
 * Initialisiert die App beim Laden der Seite.
 * Stellt letzten Zustand (Felder, Merkliste) aus dem localStorage wieder her
 * und führt die letzte Suche automatisch neu aus, falls ein Suchstand vorhanden.
 */
function initApp() {
  const gespeicherterState = loadStateFromStorage();

  if (gespeicherterState) {
    // Gespeicherten Stand in appState übernehmen (events und currentEvent werden ignoriert)
    appState = Object.assign(appState, gespeicherterState, {
      events: [],
      currentEvent: null
    });

    // Formularfelder wiederherstellen
    if (appState.lastQuery)  $('#locationInput').val(appState.lastQuery);
    if (appState.radius)     $('#radiusSelect').val(appState.radius);
    if (appState.category)   $('#categorySelect').val(appState.category);

    // Letzte Suche automatisch neu ausführen (C11: State-Wiederherstellung)
    if (appState.lastQuery && appState.searchLat && appState.searchLng) {
      console.log('[BLBS-Events] Letzte Suche wird wiederholt:', appState.lastQuery);
      fetchEvents(appState.searchLat, appState.searchLng, appState.radius, appState.category);
    }
  }

  // Merklisten-Badge aktualisieren
  updateBookmarkBadge();

  console.log('[BLBS-Events] App initialisiert. API-Key:', apiKey ? 'vorhanden' : 'fehlt → Fallback');
}


// ===========================================================================
// FUNKTIONEN: State-Persistenz im localStorage – C11: WebStorage
// ===========================================================================

/**
 * Speichert den aktuellen appState im localStorage.
 * Ausgeschlossen: `events` (zu gross) und `currentEvent`.
 *
 * @param {Object} state – Zu persistierender State.
 */
function saveStateToStorage(state) {
  try {
    const zuSpeichern = Object.assign({}, state, {
      events: [],
      currentEvent: null
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(zuSpeichern));
    console.log('[BLBS-Events] State gespeichert:', zuSpeichern);
  } catch (fehler) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', fehler);
  }
}

/**
 * Lädt den persistierten State aus dem localStorage.
 *
 * @returns {Object|null} Gespeicherter State oder null.
 */
function loadStateFromStorage() {
  try {
    const roh = localStorage.getItem(STORAGE_KEY);
    return roh ? JSON.parse(roh) : null;
  } catch (fehler) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', fehler);
    return null;
  }
}


// ===========================================================================
// FUNKTIONEN: UI-Hilfsfunktionen – C2, C8
// ===========================================================================

/**
 * Zeigt eine Bootstrap-Alert-Box mit einer Meldung an.
 * Wird nach 8 Sekunden automatisch ausgeblendet.
 *
 * @param {string} meldung – HTML-Inhalt (darf Icons enthalten).
 * @param {string} [typ='warning'] – Bootstrap-Typ: 'success'|'danger'|'warning'|'info'.
 */
function showAlert(meldung, typ) {
  typ = typ || 'warning';

  $('#alertBox')
    .removeClass()
    .addClass('alert alert-' + typ + ' alert-dismissible mt-4')
    .html(
      meldung +
      '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Schliessen"></button>'
    )
    .removeClass('d-none')
    .hide()
    .fadeIn(300);

  // Automatisch ausblenden nach 8 Sekunden
  setTimeout(function () {
    $('#alertBox').fadeOut(400, function () {
      $(this).addClass('d-none');
    });
  }, 8000);
}

/**
 * Blendet den globalen Lade-Spinner ein oder aus.
 *
 * @param {boolean} laedt – true: einblenden, false: ausblenden.
 */
function toggleLoading(laedt) {
  if (laedt) {
    $('#loadingSpinner').removeClass('d-none').hide().fadeIn(200);
  } else {
    $('#loadingSpinner').fadeOut(200, function () {
      $(this).addClass('d-none').css('display', '');
    });
  }
}

/**
 * Aktualisiert den Zähler-Badge im Merklisten-Button der Navbar.
 */
function updateBookmarkBadge() {
  const anzahl = appState.bookmarks.length;
  const $badge = $('#bookmarkCount');
  if (anzahl > 0) {
    $badge.text(anzahl).removeClass('d-none');
  } else {
    $badge.addClass('d-none');
  }
}

/**
 * Formatiert einen ISO-Datums-String (z. B. "2026-11-23T18:00:00+01:00")
 * in ein lesbares deutsches Datum und ggf. Uhrzeit.
 *
 * @param {string} isoString – ISO-8601-Datums-String oder leerer Wert.
 * @returns {string} Formatiertes Datum oder '–' bei ungültigem Wert.
 */
function formatDatum(isoString) {
  if (!isoString) return '–';
  try {
    const datum = new Date(isoString);
    return datum.toLocaleString('de-CH', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return isoString;
  }
}

/**
 * Entfernt HTML-Tags aus einem String (für Ortsbezeichnungen aus der GeoAdmin-API).
 *
 * @param {string} html – String mit möglichen HTML-Tags.
 * @returns {string} Bereinigter Klartext.
 */
function htmlTagsEntfernen(html) {
  return $('<div>').html(html || '').text();
}


// ===========================================================================
// FUNKTION: searchLocation – API 1 (api3.geo.admin.ch) – C6, C7, C8
// ===========================================================================

/**
 * Sucht Koordinaten zu einem Ortsnamen über die Swisstopo GeoAdmin API.
 * Die API liefert Koordinaten direkt in WGS84 (lat/lon), kein Umrechnen nötig.
 *
 * API-Doku:  https://api3.geo.admin.ch/services/sdiservices.html#search
 * Endpunkt:  GET https://api3.geo.admin.ch/rest/services/api/SearchServer
 * Parameter: searchText, type="locations", limit=1
 *
 * Nach Erfolg wird fetchEvents() aufgerufen.
 *
 * @param {string} query – Ortsname (z. B. "Liestal", "Sissach").
 */
function searchLocation(query) {
  $('#alertBox').addClass('d-none');

  $.ajax({
    url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
    method: 'GET',
    dataType: 'json',
    data: {
      searchText: query,
      type: 'locations',
      limit: 1
    },

    // beforeSend: Spinner einblenden (C8: Lade-Feedback)
    beforeSend: function () {
      toggleLoading(true);
    },

    // success: Koordinaten extrahieren und Events laden
    success: function (antwort) {
      // Prüfen ob Ergebnisse vorhanden
      if (!antwort.results || antwort.results.length === 0) {
        showAlert(
          '<i class="bi bi-geo-alt me-2"></i>' +
          'Ort «' + $('<div>').text(query).html() + '» wurde nicht gefunden. ' +
          'Bitte einen Ort in Baselland oder Basel-Stadt eingeben.',
          'warning'
        );
        return;
      }

      const attrs = antwort.results[0].attrs;

      // GeoAdmin liefert WGS84-Koordinaten direkt als lat/lon
      const lat   = parseFloat(attrs.lat);
      const lon   = parseFloat(attrs.lon);
      // Ortsbezeichnung ohne HTML-Tags
      const label = htmlTagsEntfernen(attrs.label || query);

      // State aktualisieren
      appState.searchLat    = lat;
      appState.searchLng    = lon;
      appState.locationLabel = label;
      appState.lastSearchAt = new Date().toISOString();

      console.log('[searchLocation] Ort gefunden:', label, '→ lat:', lat, 'lon:', lon);

      // Events für diesen Standort laden
      fetchEvents(lat, lon, appState.radius, appState.category);
    },

    // error: Fehlermeldung anzeigen (C8: Fehlerbehandlung)
    error: function (xhr, status, fehler) {
      console.error('[searchLocation] Fehler:', status, fehler);
      showAlert(
        '<i class="bi bi-exclamation-triangle me-2"></i>' +
        'Fehler bei der Ortssuche (' + (xhr.status || status) + '). ' +
        'Bitte Internetverbindung prüfen und es erneut versuchen.',
        'danger'
      );
    },

    // complete: Spinner ausblenden (immer, auch bei Fehler)
    complete: function () {
      toggleLoading(false);
    }
  });
}


// ===========================================================================
// FUNKTION: fetchEvents – API 2 (Eventfrog / Fallback: data.bs.ch) – C6, C7, C8
// ===========================================================================

/**
 * Lädt Events für den gegebenen Standort.
 *
 * STRATEGIE:
 *   - Mit API-Key → Eventfrog Public API (api.eventfrog.net)
 *   - Ohne API-Key → Open Data BS (data.bs.ch) als Fallback
 *
 * Für jeden Event wird die Distanz per calculateDistance() berechnet,
 * danach wird nach Radius/Kategorie gefiltert und nach Distanz sortiert.
 * Schliesslich werden die Events per renderEvents() gerendert.
 *
 * @param {number} lat      – WGS84-Breitengrad des Suchzentrums.
 * @param {number} lng      – WGS84-Längengrad des Suchzentrums.
 * @param {number} radius   – Suchradius in km.
 * @param {string} category – Kategorie-Filter ('all'|'markets'|'concerts'|'culture').
 */
function fetchEvents(lat, lng, radius, category) {

  if (apiKey) {
    // -----------------------------------------------------------------
    // PFAD A: Eventfrog Public API (wenn API-Key vorhanden)
    // -----------------------------------------------------------------
    console.log('[fetchEvents] Eventfrog-API wird verwendet.');

    $.ajax({
      url: 'https://api.eventfrog.net/api/v1/event',
      method: 'GET',
      dataType: 'json',
      headers: {
        'Authorization': 'Bearer ' + apiKey
      },
      data: {
        r:   radius,
        lat: lat,
        lng: lng
      },

      beforeSend: function () {
        toggleLoading(true);
        $('#alertBox').addClass('d-none');
      },

      success: function (antwort) {
        // Eventfrog liefert Events in antwort.events oder antwort.data
        const rohdaten = antwort.events || antwort.data || antwort || [];

        if (!Array.isArray(rohdaten) || rohdaten.length === 0) {
          showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events im Umkreis von ' + radius + ' km gefunden. ' +
            'Bitte Radius erhöhen oder Kategorie ändern.',
            'warning'
          );
          return;
        }

        // Events normalisieren, Distanz berechnen, filtern, sortieren
        const verarbeitet = verarbeiteEventfrogEvents(rohdaten, lat, lng, radius, category);
        appState.events = verarbeitet;
        appState.lastSearchAt = new Date().toISOString();
        saveStateToStorage(appState);
        renderEvents(verarbeitet);
      },

      error: function (xhr, status, fehler) {
        console.error('[fetchEvents/Eventfrog] Fehler:', status, fehler);
        showAlert(
          '<i class="bi bi-exclamation-triangle me-2"></i>' +
          'Fehler beim Laden der Events (' + (xhr.status || status) + '). ' +
          'Bitte API-Key in js/config.js prüfen.',
          'danger'
        );
      },

      complete: function () {
        toggleLoading(false);
      }
    });

  } else {
    // -----------------------------------------------------------------
    // PFAD B: Open Data BS – data.bs.ch (Fallback ohne API-Key)
    // API-Doku: https://data.bs.ch/api/explore/v2.1/catalog/datasets/100073/records
    // -----------------------------------------------------------------
    console.log('[fetchEvents] Fallback: Open Data BS wird verwendet.');

    $.ajax({
      url: 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100073/records',
      method: 'GET',
      dataType: 'json',
      data: {
        limit: 20,
        // Nur zukünftige Events laden (falls API-Filter unterstützt)
        // where: 'datum_start > now()'
      },

      beforeSend: function () {
        toggleLoading(true);
        $('#alertBox').addClass('d-none');
      },

      success: function (antwort) {
        const rohdaten = antwort.results || [];

        if (rohdaten.length === 0) {
          showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events in der Open Data BS-Datenbank gefunden.',
            'warning'
          );
          return;
        }

        // Open-Data-Felder in einheitliches Format mappen
        const gemappt = rohdaten.map(function (eintrag, i) {
          return {
            id:          eintrag.id_veranstaltung || ('bs-' + i),
            title:       eintrag.titel            || eintrag.veranstaltung_name || 'Unbekannter Event',
            date:        formatDatum(eintrag.datum_start || eintrag.start_datum),
            location:    eintrag.ort              || eintrag.veranstaltungsort  || 'Basel-Stadt',
            locationName: eintrag.ort             || 'Basel',
            lat:         parseFloat(eintrag.geocoordinates
                           ? eintrag.geocoordinates.lat
                           : (eintrag.latitude || 47.5596)) || 47.5596,
            lng:         parseFloat(eintrag.geocoordinates
                           ? eintrag.geocoordinates.lon
                           : (eintrag.longitude || 7.5886)) || 7.5886,
            category:    mappeKategorieBs(eintrag.kategorie || eintrag.veranstaltungsart || ''),
            price:       eintrag.eintrittspreise  || eintrag.eintrittspreis || 'k. A.',
            minAge:      eintrag.mindestalter      || null,
            description: eintrag.beschreibung     || eintrag.kurzbeschreibung || '',
            imageUrl:    ''
          };
        });

        // Distanz berechnen, nach Radius filtern, nach Distanz sortieren
        const verarbeitet = gemappt
          .map(function (evt) {
            evt.distance = calculateDistance(lat, lng, evt.lat, evt.lng);
            return evt;
          })
          .filter(function (evt) {
            const passiertKategorie = category === 'all' || evt.category === category;
            const passiertRadius    = evt.distance <= radius;
            return passiertKategorie && passiertRadius;
          })
          .sort(function (a, b) { return a.distance - b.distance; });

        appState.events = verarbeitet;
        appState.lastSearchAt = new Date().toISOString();
        saveStateToStorage(appState);

        if (verarbeitet.length === 0) {
          showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events im Umkreis von ' + radius + ' km in BS gefunden. ' +
            'Bitte Radius erhöhen.',
            'warning'
          );
          return;
        }

        // Hinweismeldung: Fallback ist aktiv
        showAlert(
          '<i class="bi bi-info-circle me-2"></i>' +
          'Kein Eventfrog-API-Key konfiguriert – ' +
          'es werden Daten aus <strong>Open Data Basel-Stadt</strong> angezeigt.',
          'info'
        );

        renderEvents(verarbeitet);
      },

      error: function (xhr, status, fehler) {
        console.error('[fetchEvents/OpenDataBS] Fehler:', status, fehler);
        showAlert(
          '<i class="bi bi-exclamation-triangle me-2"></i>' +
          'Fehler beim Laden der Events (' + (xhr.status || status) + '). ' +
          'Bitte Internetverbindung prüfen.',
          'danger'
        );
      },

      complete: function () {
        toggleLoading(false);
      }
    });
  }
}

/**
 * Normalisiert Eventfrog-API-Rohdaten in das interne Event-Format.
 * Berechnet Distanz und filtert nach Radius und Kategorie.
 *
 * @param {Array}  rohdaten  – Rohe Eventfrog-Einträge.
 * @param {number} suchLat   – Breitengrad des Suchzentrums.
 * @param {number} suchLng   – Längengrad des Suchzentrums.
 * @param {number} radius    – Suchradius in km.
 * @param {string} category  – Kategorie-Filter.
 * @returns {Array<Object>} Normalisierte, gefilterte, sortierte Events.
 */
function verarbeiteEventfrogEvents(rohdaten, suchLat, suchLng, radius, category) {
  const gemappt = rohdaten.map(function (evt) {
    // Eventfrog-Felder normalisieren (Feldnamen je nach API-Version)
    const eventLat = parseFloat(evt.lat || evt.latitude  || 0);
    const eventLng = parseFloat(evt.lng || evt.longitude || 0);
    return {
      id:           evt.id          || evt.eventId   || Math.random(),
      title:        evt.title       || evt.name      || evt.bezeichnung || 'Unbekannter Event',
      date:         formatDatum(evt.startDate || evt.datum || evt.date_start || ''),
      location:     evt.location    || evt.locationName || evt.ort || '–',
      locationName: evt.locationName || evt.location || evt.ort  || '',
      lat:          eventLat,
      lng:          eventLng,
      category:     mappeKategorieEventfrog(evt.category || evt.kategorie || ''),
      price:        evt.price       || evt.preis     || 'k. A.',
      minAge:       evt.minAge      || evt.mindestalter || null,
      description:  evt.description || evt.beschreibung || '',
      imageUrl:     evt.imageUrl    || evt.image     || evt.bild || ''
    };
  });

  return gemappt
    .map(function (evt) {
      evt.distance = calculateDistance(suchLat, suchLng, evt.lat, evt.lng);
      return evt;
    })
    .filter(function (evt) {
      const passiertKategorie = category === 'all' || evt.category === category;
      const passiertRadius    = evt.distance <= radius;
      return passiertKategorie && passiertRadius;
    })
    .sort(function (a, b) { return a.distance - b.distance; });
}

/**
 * Mappt Eventfrog-Kategorie-Strings auf interne Kategorie-Schlüssel.
 *
 * @param {string} kategorie – Kategorie-String aus der API.
 * @returns {string} Interner Schlüssel ('markets'|'concerts'|'culture'|'all').
 */
function mappeKategorieEventfrog(kategorie) {
  const k = (kategorie || '').toLowerCase();
  if (/markt|dorf|fest|messe/i.test(k))             return 'markets';
  if (/konzert|musik|party|club|dj/i.test(k))       return 'concerts';
  if (/kultur|theater|museum|familie|kinder/i.test(k)) return 'culture';
  return 'all';
}

/**
 * Mappt Open-Data-BS-Kategorie-Strings auf interne Kategorie-Schlüssel.
 *
 * @param {string} kategorie – Kategorie-String aus der BS-API.
 * @returns {string} Interner Schlüssel.
 */
function mappeKategorieBs(kategorie) {
  const k = (kategorie || '').toLowerCase();
  if (/markt|dorf|fest|messe/i.test(k))             return 'markets';
  if (/konzert|musik|party|unterhaltung/i.test(k))  return 'concerts';
  if (/kultur|theater|ausstellung|familie/i.test(k)) return 'culture';
  return 'all';
}


// ===========================================================================
// FUNKTION: calculateDistance – Haversine-Formel – C10
// ===========================================================================

/**
 * Berechnet die Luftlinien-Distanz zwischen zwei WGS84-Koordinaten
 * mithilfe der Haversine-Formel.
 *
 * @param {number} lat1 – Breitengrad Punkt 1 (Dezimalgrad).
 * @param {number} lon1 – Längengrad Punkt 1 (Dezimalgrad).
 * @param {number} lat2 – Breitengrad Punkt 2 (Dezimalgrad).
 * @param {number} lon2 – Längengrad Punkt 2 (Dezimalgrad).
 * @returns {number} Distanz in km (1 Dezimalstelle).
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Erdradius in km

  /** Hilfsfunktion: Grad → Bogenmass */
  function zuBogenmass(grad) {
    return grad * (Math.PI / 180);
  }

  const dLat = zuBogenmass(lat2 - lat1);
  const dLon = zuBogenmass(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(zuBogenmass(lat1)) * Math.cos(zuBogenmass(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // auf 1 Dezimalstelle runden
}


// ===========================================================================
// FUNKTION: renderEvents – DOM-Rendering & jQuery-Animationen – C2, C5, C17
// ===========================================================================

/**
 * Erstellt Bootstrap-5-Cards für jeden Event, fügt sie ins DOM ein
 * und blendet die Ergebnis-Sektion mit jQuery .fadeIn(300) animiert ein.
 *
 * Jede Card enthält:
 *   - Kategorie-Badge, Titel, Datum, Ort, Distanz-Badge
 *   - Button «Details & ÖV-Anreise»
 *   - Button «Merken» (toggled Bookmark-Status)
 *
 * @param {Array<Object>} events – Normalisierte Event-Objekte.
 */
function renderEvents(events) {
  const $container = $('#eventsContainer');
  $container.empty();

  if (!events || events.length === 0) {
    showAlert(
      '<i class="bi bi-search me-2"></i>' +
      'Keine Events im gewählten Bereich gefunden. Bitte Radius oder Kategorie anpassen.',
      'warning'
    );
    $('#resultsSection').addClass('d-none');
    return;
  }

  // Treffer-Anzahl anzeigen
  $('#resultsCount').text(events.length);

  // Für jeden Event eine Bootstrap-Card aufbauen
  events.forEach(function (evt, index) {
    const titel       = evt.title    || 'Unbekannter Event';
    const datum       = evt.date     || '–';
    const ort         = evt.location || '–';
    const kategorie   = evt.category || 'all';
    const distanz     = typeof evt.distance === 'number' ? evt.distance + ' km' : '–';
    const bildUrl     = evt.imageUrl || '';
    const istGemerkt  = appState.bookmarks.indexOf(String(evt.id)) !== -1;

    // Badge-Farbe nach Kategorie bestimmen
    const badgeFarbe = {
      'markets':  'bg-success',
      'concerts': 'bg-danger',
      'culture':  'bg-info text-dark',
      'all':      'bg-secondary'
    }[kategorie] || 'bg-secondary';

    // Lesbare Kategoriebezeichnung
    const kategorieName = {
      'markets':  'Märkte & Dorffeste',
      'concerts': 'Konzerte & Party',
      'culture':  'Kultur & Familie',
      'all':      'Allgemein'
    }[kategorie] || kategorie;

    // Card-HTML aufbauen (XSS-sicher via $('<div>').text().html())
    const $card = $(
      '<div class="col-12 col-md-6 col-lg-4">' +
        '<div class="card h-100 shadow-sm event-card" ' +
             'data-event-index="' + index + '" ' +
             'role="button" tabindex="0" ' +
             'aria-label="Event: ' + $('<div>').text(titel).html() + '">' +

          // Bild oder Platzhalter
          (bildUrl
            ? '<img src="' + bildUrl + '" class="card-img-top" ' +
              'alt="' + $('<div>').text(titel).html() + '" ' +
              'style="max-height:160px;object-fit:cover;">'
            : '<div class="d-flex align-items-center justify-content-center bg-primary bg-opacity-10" ' +
              'style="height:120px;">' +
              '<i class="bi bi-calendar-event text-primary" style="font-size:3rem;"></i>' +
              '</div>') +

          '<div class="card-body d-flex flex-column">' +

            // Kategorie-Badge + Distanz-Badge
            '<div class="d-flex justify-content-between align-items-start mb-2">' +
              '<span class="badge ' + badgeFarbe + '">' + $('<div>').text(kategorieName).html() + '</span>' +
              '<span class="badge bg-light text-dark border">' +
                '<i class="bi bi-signpost-split me-1"></i>' + distanz +
              '</span>' +
            '</div>' +

            // Titel
            '<h3 class="card-title h6 mb-2">' + $('<div>').text(titel).html() + '</h3>' +

            // Metadaten
            '<ul class="list-unstyled small text-muted mb-3">' +
              '<li class="mb-1"><i class="bi bi-calendar3 me-1 text-primary"></i>' +
                $('<div>').text(datum).html() + '</li>' +
              '<li><i class="bi bi-geo-alt me-1 text-primary"></i>' +
                $('<div>').text(ort).html() + '</li>' +
            '</ul>' +

          '</div>' + // /.card-body

          '<div class="card-footer d-flex gap-2 justify-content-end">' +
            // Merken-Button
            '<button class="btn btn-outline-secondary btn-sm bookmark-card-btn" ' +
                    'data-event-index="' + index + '" type="button" ' +
                    'title="' + (istGemerkt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen') + '">' +
              '<i class="bi ' + (istGemerkt ? 'bi-bookmark-fill' : 'bi-bookmark') + '"></i>' +
            '</button>' +
            // Details-Button
            '<button class="btn btn-primary btn-sm show-detail-btn" ' +
                    'data-event-index="' + index + '" type="button">' +
              '<i class="bi bi-train-front me-1"></i>Details &amp; ÖV' +
            '</button>' +
          '</div>' + // /.card-footer

        '</div>' + // /.card
      '</div>'    // /.col
    ).hide(); // anfangs versteckt für Animation

    $container.append($card);

    // Gestaffeltes Einblenden (C17: jQuery-Animation)
    $card.delay(index * 70).fadeIn(300);
  });

  // Ergebnis-Sektion animiert einblenden
  $('#resultsSection').removeClass('d-none').hide().fadeIn(300);

  // -------------------------------------------------------------------------
  // Delegierte Click-Handler (einmalig registrieren via .off/.on)
  // -------------------------------------------------------------------------

  // Details-Button → showEventDetails
  $container.off('click.details').on('click.details', '.show-detail-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    showEventDetails(appState.events[idx]);
  });

  // Merken-Button auf Card → toggleBookmark (ohne Detail-Sektion zu öffnen)
  $container.off('click.merken').on('click.merken', '.bookmark-card-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    const evt = appState.events[idx];
    if (!evt) return;
    toggleBookmark(evt);
    // Icon sofort aktualisieren
    const $icon = $(this).find('i');
    const istJetzt = appState.bookmarks.indexOf(String(evt.id)) !== -1;
    $icon.toggleClass('bi-bookmark', !istJetzt).toggleClass('bi-bookmark-fill', istJetzt);
    $(this).attr('title', istJetzt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen');
  });

  // Klick auf Card (ohne Button) → showEventDetails
  $container.off('click.card').on('click.card', '.event-card', function (e) {
    if ($(e.target).closest('button').length) return;
    const idx = parseInt($(this).data('event-index'), 10);
    showEventDetails(appState.events[idx]);
  });

  // Keyboard-Zugänglichkeit: Enter/Space auf Cards
  $container.off('keydown.card').on('keydown.card', '.event-card', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const idx = parseInt($(this).data('event-index'), 10);
      showEventDetails(appState.events[idx]);
    }
  });
}


// ===========================================================================
// FUNKTION: showEventDetails – C2, C17, C18
// ===========================================================================

/**
 * Befüllt die Detail-Sektion (#detailSection) mit den Daten des gewählten Events
 * und blendet sie mit jQuery .slideDown(300) animiert ein.
 * Startet gleichzeitig fetchTransportConnections() für die ÖV-Verbindungen.
 *
 * @param {Object} eventObj – Event-Objekt aus appState.events.
 */
function showEventDetails(eventObj) {
  if (!eventObj) return;

  // Aktuellen Event im State speichern
  appState.currentEvent = eventObj;

  // Detail-Felder befüllen (XSS-sicher)
  $('#detailTitle').html(
    '<i class="bi bi-calendar2-event me-2"></i>' +
    $('<div>').text(eventObj.title || 'Event-Details').html()
  );
  $('#detailDate').text(eventObj.date     || '–');
  $('#detailLocation').text(eventObj.location || '–');
  $('#detailDistance').text(
    typeof eventObj.distance === 'number'
      ? eventObj.distance + ' km Luftlinie'
      : '–'
  );
  $('#detailPrice').text(eventObj.price || 'k. A.');
  $('#detailAge').text(
    eventObj.minAge ? 'Ab ' + eventObj.minAge + ' Jahren' : 'Keine Altersbeschränkung'
  );
  $('#detailDescription').text(eventObj.description || 'Keine Beschreibung vorhanden.');

  // Merken-Button-Status aktualisieren
  updateBookmarkButton(eventObj.id);

  // Ergebnis-Sektion ausblenden, Detail-Sektion einblenden (C17: .slideDown)
  $('#resultsSection').fadeOut(200, function () {
    $(this).addClass('d-none').css('display', '');

    $('#detailSection')
      .removeClass('d-none')
      .hide()
      .slideDown(300); // C17: jQuery-Animation

    // Sanft zu Detail-Sektion scrollen
    $('html, body').animate({
      scrollTop: $('#detailSection').offset().top - 80
    }, 400);
  });

  // ÖV-Verbindungen laden (C18: API 3)
  const vonOrt  = appState.locationLabel || appState.lastQuery || 'Basel';
  const nachOrt = eventObj.locationName  || eventObj.location  || '';

  if (nachOrt) {
    fetchTransportConnections(vonOrt, nachOrt);
  } else {
    $('#transportList').html(
      '<p class="text-muted mb-0">' +
      '<i class="bi bi-exclamation-circle me-1"></i>' +
      'Kein Zielort für ÖV-Suche verfügbar.' +
      '</p>'
    );
  }
}


// ===========================================================================
// FUNKTION: fetchTransportConnections – API 3 (transport.opendata.ch) – C6, C7, C8, C18
// ===========================================================================

/**
 * Lädt ÖV-Verbindungen vom OpenTransport-API und rendert sie in #transportList
 * als Bootstrap-Tabelle mit Abfahrt, Ankunft, Dauer, Umstiegen und Gleis.
 *
 * API-Doku:  https://transport.opendata.ch/docs.html
 * Endpunkt:  GET https://transport.opendata.ch/v1/connections
 * Parameter: from, to, limit=4
 *
 * @param {string} vonOrt  – Abfahrtsort (z. B. "Liestal" oder "Basel SBB").
 * @param {string} nachOrt – Zielort (Haltestellenname des Events).
 */
function fetchTransportConnections(vonOrt, nachOrt) {
  const $liste    = $('#transportList');
  const $spinner  = $('#transportSpinner');

  // Spinner einblenden, alte Inhalte löschen
  $spinner.removeClass('d-none');
  $liste.empty();

  $.ajax({
    url: 'https://transport.opendata.ch/v1/connections',
    method: 'GET',
    dataType: 'json',
    data: {
      from:  vonOrt,
      to:    nachOrt,
      limit: 4
    },

    beforeSend: function () {
      $spinner.removeClass('d-none');
    },

    success: function (antwort) {
      const verbindungen = antwort.connections || [];

      if (verbindungen.length === 0) {
        $liste.html(
          '<p class="text-muted mb-0">' +
          '<i class="bi bi-info-circle me-1"></i>' +
          'Keine ÖV-Verbindungen von «' + $('<div>').text(vonOrt).html() + '» ' +
          'nach «' + $('<div>').text(nachOrt).html() + '» gefunden.' +
          '</p>'
        );
        return;
      }

      // Verbindungen als Bootstrap-Tabelle aufbauen
      let tabelleHtml =
        '<table class="table table-sm table-hover table-striped align-middle mb-0" ' +
               'id="transportTable" aria-label="ÖV-Verbindungen">' +
          '<thead class="table-success">' +
            '<tr>' +
              '<th scope="col"><i class="bi bi-clock me-1"></i>Abfahrt</th>' +
              '<th scope="col"><i class="bi bi-clock-history me-1"></i>Ankunft</th>' +
              '<th scope="col"><i class="bi bi-hourglass-split me-1"></i>Dauer</th>' +
              '<th scope="col"><i class="bi bi-arrow-left-right me-1"></i>Umstiege</th>' +
              '<th scope="col"><i class="bi bi-sign-stop me-1"></i>Gleis</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>';

      verbindungen.forEach(function (conn) {
        // Abfahrtszeit formatieren (ISO → HH:mm)
        const abfahrt  = formatZeit(conn.from && conn.from.departure);
        const ankunft  = formatZeit(conn.to   && conn.to.arrival);
        const dauer    = formatDauer(conn.duration);
        const umstiege = typeof conn.transfers === 'number' ? conn.transfers : '–';
        // Gleis aus der ersten Section
        const gleis    = conn.from && conn.from.platform ? conn.from.platform : '–';

        tabelleHtml +=
          '<tr>' +
            '<td><strong>' + abfahrt  + '</strong></td>' +
            '<td>'         + ankunft  + '</td>' +
            '<td>'         + dauer    + '</td>' +
            '<td class="text-center">' + umstiege + '</td>' +
            '<td class="text-center">' + $('<div>').text(gleis).html() + '</td>' +
          '</tr>';
      });

      tabelleHtml += '</tbody></table>';

      // Routeninfo oberhalb der Tabelle
      const routenInfo =
        '<p class="small text-muted mb-2">' +
        '<i class="bi bi-geo-alt me-1"></i>' +
        $('<div>').text(vonOrt).html() +
        ' <i class="bi bi-arrow-right mx-1"></i> ' +
        $('<div>').text(nachOrt).html() +
        '</p>';

      $liste
        .hide()
        .html(routenInfo + tabelleHtml)
        .fadeIn(300); // C17: jQuery-Animation
    },

    error: function (xhr, status, fehler) {
      console.error('[fetchTransportConnections] Fehler:', status, fehler);
      $liste.html(
        '<p class="text-danger mb-0">' +
        '<i class="bi bi-exclamation-triangle me-1"></i>' +
        'ÖV-Verbindungen konnten nicht geladen werden (' + (xhr.status || status) + ').' +
        '</p>'
      );
    },

    complete: function () {
      $spinner.addClass('d-none');
    }
  });
}

/**
 * Formatiert einen ISO-Datums-String in die Uhrzeit (HH:mm).
 *
 * @param {string|null} iso – ISO-8601-String oder null.
 * @returns {string} Uhrzeit (z. B. "14:30") oder '–'.
 */
function formatZeit(iso) {
  if (!iso) return '–';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return iso;
  }
}

/**
 * Formatiert eine Dauer im Format "00d00:mm:00" (OpenTransport) in "Xh Xmin".
 *
 * @param {string|null} dauerString – Dauer-String der API.
 * @returns {string} Lesbare Dauer oder '–'.
 */
function formatDauer(dauerString) {
  if (!dauerString) return '–';
  // Format: "00d00:34:00" → Stunden und Minuten extrahieren
  const match = dauerString.match(/(\d+)d(\d+):(\d+)/);
  if (match) {
    const tage    = parseInt(match[1], 10);
    const stunden = parseInt(match[2], 10) + tage * 24;
    const minuten = parseInt(match[3], 10);
    if (stunden > 0) return stunden + 'h ' + minuten + 'min';
    return minuten + 'min';
  }
  return dauerString;
}


// ===========================================================================
// FUNKTIONEN: Merkliste (Bookmarks) – C11: WebStorage, C16: Interaktivität
// ===========================================================================

/**
 * Fügt einen Event zur Merkliste hinzu oder entfernt ihn (Toggle).
 * Persistiert den aktualisierten State im localStorage.
 *
 * @param {Object} eventObj – Event-Objekt mit mind. `id`-Feld.
 */
function toggleBookmark(eventObj) {
  if (!eventObj || eventObj.id === undefined) return;

  const idStr = String(eventObj.id);
  const idx   = appState.bookmarks.indexOf(idStr);

  if (idx === -1) {
    // Noch nicht gemerkt → hinzufügen
    appState.bookmarks.push(idStr);
    showAlert(
      '<i class="bi bi-bookmark-check me-2"></i>' +
      '«' + $('<div>').text(eventObj.title || 'Event').html() + '» wurde zur Merkliste hinzugefügt.',
      'success'
    );
  } else {
    // Bereits gemerkt → entfernen
    appState.bookmarks.splice(idx, 1);
    showAlert(
      '<i class="bi bi-bookmark-x me-2"></i>' +
      '«' + $('<div>').text(eventObj.title || 'Event').html() + '» wurde von der Merkliste entfernt.',
      'info'
    );
  }

  saveStateToStorage(appState);
  updateBookmarkBadge();
  updateBookmarkButton(eventObj.id);
}

/**
 * Aktualisiert Icon und Text des Merken-Buttons in der Detail-Sektion.
 *
 * @param {string|number} eventId – ID des aktuell angezeigten Events.
 */
function updateBookmarkButton(eventId) {
  const istGemerkt = appState.bookmarks.indexOf(String(eventId)) !== -1;

  if (istGemerkt) {
    $('#bookmarkIcon').removeClass('bi-bookmark').addClass('bi-bookmark-fill');
    $('#bookmarkBtnLabel').text('Gemerkt');
    $('#bookmarkEventBtn').removeClass('btn-outline-light').addClass('btn-light');
  } else {
    $('#bookmarkIcon').removeClass('bi-bookmark-fill').addClass('bi-bookmark');
    $('#bookmarkBtnLabel').text('Merken');
    $('#bookmarkEventBtn').removeClass('btn-light').addClass('btn-outline-light');
  }
}

/**
 * Zeigt die Merkliste in einem Bootstrap-Modal an.
 * Erstellt das Modal dynamisch, falls noch nicht im DOM vorhanden.
 */
function showBookmarkModal() {
  // Bestehendes Modal entfernen (bei jedem Öffnen neu befüllen)
  $('#bookmarkModal').remove();

  const gemerkte = appState.bookmarks;

  // Inhalt aufbauen
  let modalBody = '';

  if (gemerkte.length === 0) {
    modalBody =
      '<p class="text-muted text-center py-3">' +
      '<i class="bi bi-bookmark-x me-2"></i>Noch keine Events gemerkt.' +
      '</p>';
  } else {
    // Gemerkte Events aus appState.events oder nur IDs anzeigen
    modalBody = '<ul class="list-group list-group-flush">';
    gemerkte.forEach(function (id) {
      // Passenden Event suchen (nur vorhanden, wenn aktuell geladen)
      const gevundenerEvt = appState.events.find(function (e) {
        return String(e.id) === id;
      });
      const name = gevundenerEvt ? gevundenerEvt.title : 'Event-ID: ' + id;
      const datum = gevundenerEvt ? gevundenerEvt.date : '–';

      modalBody +=
        '<li class="list-group-item d-flex justify-content-between align-items-center">' +
          '<div>' +
            '<strong>' + $('<div>').text(name).html() + '</strong><br>' +
            '<small class="text-muted"><i class="bi bi-calendar3 me-1"></i>' + datum + '</small>' +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger remove-bookmark-btn" ' +
                  'data-id="' + id + '" title="Von Merkliste entfernen">' +
            '<i class="bi bi-trash3"></i>' +
          '</button>' +
        '</li>';
    });
    modalBody += '</ul>';
  }

  // Modal-HTML erstellen und in Body einhängen
  const $modal = $(
    '<div class="modal fade" id="bookmarkModal" tabindex="-1" ' +
         'aria-labelledby="bookmarkModalLabel" aria-modal="true" role="dialog">' +
      '<div class="modal-dialog modal-dialog-scrollable">' +
        '<div class="modal-content">' +
          '<div class="modal-header bg-primary text-white">' +
            '<h2 class="modal-title h5" id="bookmarkModalLabel">' +
              '<i class="bi bi-bookmark-heart me-2"></i>Meine Merkliste' +
            '</h2>' +
            '<button type="button" class="btn-close btn-close-white" ' +
                    'data-bs-dismiss="modal" aria-label="Schliessen"></button>' +
          '</div>' +
          '<div class="modal-body p-0">' + modalBody + '</div>' +
          '<div class="modal-footer">' +
            (gemerkte.length > 0
              ? '<button type="button" id="clearBookmarksBtn" class="btn btn-outline-danger btn-sm">' +
                '<i class="bi bi-trash3 me-1"></i>Alle entfernen</button>'
              : '') +
            '<button type="button" class="btn btn-secondary btn-sm" ' +
                    'data-bs-dismiss="modal">Schliessen</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>'
  );

  $('body').append($modal);

  // Einzelnen Bookmark entfernen
  $modal.on('click', '.remove-bookmark-btn', function () {
    const idZuEntfernen = $(this).data('id');
    const idx = appState.bookmarks.indexOf(String(idZuEntfernen));
    if (idx !== -1) {
      appState.bookmarks.splice(idx, 1);
      saveStateToStorage(appState);
      updateBookmarkBadge();
    }
    // Modal neu öffnen (aktualisiert)
    bootstrap.Modal.getInstance($modal[0]).hide();
    setTimeout(showBookmarkModal, 350);
  });

  // Alle Bookmarks löschen
  $modal.on('click', '#clearBookmarksBtn', function () {
    appState.bookmarks = [];
    saveStateToStorage(appState);
    updateBookmarkBadge();
    bootstrap.Modal.getInstance($modal[0]).hide();
    showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
  });

  // Modal anzeigen (Bootstrap 5 JS)
  const bsModal = new bootstrap.Modal($modal[0]);
  bsModal.show();

  // Modal aus DOM entfernen, wenn es geschlossen wird (Memory-Leak vermeiden)
  $modal[0].addEventListener('hidden.bs.modal', function () {
    $modal.remove();
  });
}
