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
 *   API 1  – Ortssuche:    https://api3.geo.admin.ch/rest/services/api/SearchServer
 *   API 2a – Events:      https://api.eventfrog.net/public/v1/events (Eventfrog Public API, mit Key)
 *   API 2b – Fallback:    https://data.bs.ch/api/explore/v2.1/catalog/datasets/100073/records (Open Data BS)
 *   API 3  – ÖV-Fahrplan: https://transport.opendata.ch/v1/connections (OpenTransport)
 *
 * Erfüllte Kompetenzen: C1, C2, C5–C12, C14, C16–C18
 *
 * @author  [Dein Name]
 * @version 1.2.0 – Eventfrog Public API v1 Integration & Auto-Fallback
 */

'use strict';

// ===========================================================================
// SICHERER API-KEY-ZUGRIFF (C14: Sicherheit / Konfiguration)
// ---------------------------------------------------------------------------
// Funktioniert sowohl lokal (mit js/config.js) als auch auf GitHub Pages
// (ohne config.js). Falls CONFIG nicht definiert ist oder noch den
// Platzhalter "DEIN_API_KEY_HIER" enthält, greift automatisch der Fallback.
// ===========================================================================

/**
 * Ermittelt den gültigen Eventfrog-API-Key.
 * Prüft defensiv: Existiert CONFIG? Ist der Key ein nicht-leerer String?
 * Ist es nicht mehr der Standard-Platzhalter "DEIN_API_KEY_HIER"?
 *
 * @returns {string} Echter API-Key oder Leerstring ("").
 */
function getApiKey() {
  if (
    typeof CONFIG !== 'undefined' &&
    CONFIG &&
    typeof CONFIG.EVENTFROG_API_KEY === 'string' &&
    CONFIG.EVENTFROG_API_KEY.trim() !== '' &&
    CONFIG.EVENTFROG_API_KEY !== 'DEIN_API_KEY_HIER'
  ) {
    return CONFIG.EVENTFROG_API_KEY.trim();
  }
  return '';
}

/** Aktueller API-Key (wird bei Start und bei jeder Suche neu ermittelt) */
let apiKey = getApiKey();


// ===========================================================================
// GLOBALER ZUSTAND (State) – C9: Zustandsverwaltung
// ===========================================================================

/**
 * Zentrales State-Objekt der Applikation.
 * Speichert den aktuellen Status und wird im localStorage persistiert.
 *
 * @type {{
 *   lastQuery:        string,
 *   searchLat:        number|null,
 *   searchLng:        number|null,
 *   locationLabel:    string,
 *   radius:           number,
 *   category:         string,
 *   lastSearchAt:     string|null,
 *   activeDatasource: string,
 *   events:           Array<Object>,
 *   currentEvent:     Object|null,
 *   bookmarks:        Array<string>
 * }}
 */
let appState = {
  /** Zuletzt gesuchter Ortsname (Freitext) */
  lastQuery: '',
  /** Breitengrad des gesuchten Orts (WGS84) */
  searchLat: null,
  /** Längengrad des gesuchten Orts (WGS84) */
  searchLng: null,
  /** Bereinigter Ortsname aus Geo-API */
  locationLabel: '',
  /** Suchradius in km */
  radius: 10,
  /** Kategorie-Filter ('all' | 'markets' | 'concerts' | 'culture') */
  category: 'all',
  /** ISO-Zeitstempel der letzten Suche */
  lastSearchAt: null,
  /** Zuletzt aktive Quelle: 'eventfrog' | 'opendata-bs' | '' */
  activeDatasource: '',
  /** Geladene Event-Objekte (nicht im localStorage persistiert) */
  events: [],
  /** Aktuell ausgewähltes Event-Objekt */
  currentEvent: null,
  /** Gemerkte Event-IDs (wird im localStorage gespeichert) */
  bookmarks: []
};

/** localStorage-Schlüssel */
const STORAGE_KEY = 'blbsEventsState';


// ===========================================================================
// DOCUMENT READY – C1: Seiteninitialisierung
// ===========================================================================

$(document).ready(function () {

  // Anwendung initialisieren
  initApp();

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Suchformular abschicken (C5: Formulare & Validierung)
  // -------------------------------------------------------------------------
  $('#searchForm').on('submit', function (e) {
    e.preventDefault();

    const query    = $('#locationInput').val().trim();
    const radius   = parseInt($('#radiusSelect').val(), 10);
    const category = $('#categorySelect').val();

    // Validierung: Ortsname darf nicht leer sein
    if (!query) {
      $('#locationInput').addClass('is-invalid');
      return;
    }
    $('#locationInput').removeClass('is-invalid');

    // Key bei jeder Suche frisch prüfen (C14)
    apiKey = getApiKey();

    // State aktualisieren
    appState.lastQuery = query;
    appState.radius    = radius;
    appState.category  = category;

    // Vorherige Ansichten zurücksetzen
    $('#detailSection').hide().addClass('d-none');
    $('#resultsSection').hide().addClass('d-none');
    $('#eventsContainer').empty();
    $('#datasourceBadge').remove();
    $('#alertBox').addClass('d-none');

    // Geo-Suche starten (API 1)
    searchLocation(query);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Zurück-Button (Detail → Ergebnisliste)
  // -------------------------------------------------------------------------
  $('#backToResultsBtn').on('click', function () {
    $('#detailSection').slideUp(300, function () {
      $(this).addClass('d-none').css('display', '');
    });
    $('#resultsSection').removeClass('d-none').hide().fadeIn(400);
  });

  // -------------------------------------------------------------------------
  // EVENT HANDLER: Merklisten-Button in der Navbar (C11, C16)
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


// ===========================================================================
// FUNKTION: initApp – C1, C9, C11
// ===========================================================================

/**
 * Initialisiert die App beim Start.
 * 1. Prüft den API-Key
 * 2. Stellt den letzten State aus dem localStorage wieder her
 * 3. Wiederholt die letzte Suche automatisch
 * 4. Aktualisiert das Merklisten-Badge
 */
function initApp() {
  apiKey = getApiKey();

  const gespeicherterState = loadStateFromStorage();

  if (gespeicherterState) {
    appState = Object.assign(appState, gespeicherterState, {
      events: [],
      currentEvent: null
    });

    // Formularfelder vorbefüllen
    if (appState.lastQuery)  $('#locationInput').val(appState.lastQuery);
    if (appState.radius)     $('#radiusSelect').val(appState.radius);
    if (appState.category)   $('#categorySelect').val(appState.category);

    // Letzte Suche automatisch wiederholen (C11: State-Wiederherstellung)
    if (appState.lastQuery && appState.searchLat && appState.searchLng) {
      console.log('[BLBS-Events] Letzte Suche wird automatisch wiederholt:', appState.lastQuery);
      fetchEvents(appState.searchLat, appState.searchLng, appState.radius, appState.category);
    }
  }

  updateBookmarkBadge();
  console.log(
    '[BLBS-Events] Initialisiert. Lokaler API-Key:',
    apiKey ? 'Vorhanden (wird optional mitgesendet)' : 'Nicht vorhanden (Cloudflare Worker ergänzt Key serverseitig)'
  );
}


// ===========================================================================
// FUNKTIONEN: State-Persistenz im localStorage – C11: WebStorage
// ===========================================================================

/**
 * Speichert den aktuellen appState im localStorage.
 * Events werden nicht serialisiert, um das Storage-Limit nicht zu überschreiten.
 *
 * @param {Object} state – Zu speicherndes State-Objekt.
 */
function saveStateToStorage(state) {
  try {
    const zuSpeichern = Object.assign({}, state, {
      events: [],
      currentEvent: null
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(zuSpeichern));
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', err);
  }
}

/**
 * Liest den State aus dem localStorage aus.
 *
 * @returns {Object|null}
 */
function loadStateFromStorage() {
  try {
    const roh = localStorage.getItem(STORAGE_KEY);
    return roh ? JSON.parse(roh) : null;
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', err);
    return null;
  }
}


// ===========================================================================
// FUNKTIONEN: UI-Hilfsfunktionen – C2, C8
// ===========================================================================

/**
 * Zeigt eine Bootstrap-Alert-Box mit automatischem Ausblenden nach 8 Sekunden an.
 *
 * @param {string} meldung – HTML-Inhalt.
 * @param {string} [typ='warning'] – Bootstrap-Alert-Typ: 'success'|'danger'|'warning'|'info'.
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

  setTimeout(function () {
    $('#alertBox').fadeOut(400, function () {
      $(this).addClass('d-none');
    });
  }, 8000);
}

/**
 * Steuert den globalen Lade-Spinner.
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
 * Aktualisiert den Zähler im Merklisten-Badge in der Navbar.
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
 * Zeigt das geforderte Datenquellen-Badge über #eventsContainer bzw. im Header der Ergebnisliste an:
 * - Eventfrog-Load erfolgreich: Datenquelle: Eventfrog API (bg-success)
 * - Fallback aktiv:             Datenquelle: Open Data Basel-Stadt (Fallback) (bg-info text-dark)
 *
 * @param {'eventfrog'|'opendata-bs'} quelle – Aktive Datenquelle.
 */
function zeigeDatenquellenBadge(quelle) {
  $('#datasourceBadge').remove();

  let badgeHtml = '';
  if (quelle === 'eventfrog') {
    badgeHtml =
      '<span id="datasourceBadge" class="badge bg-success ms-2 align-middle" ' +
      'title="Daten werden live über die offizielle Eventfrog Public API (via Cloudflare Worker) bezogen">' +
      '<i class="bi bi-cloud-check me-1"></i>Datenquelle: Eventfrog API' +
      '</span>';
  } else {
    badgeHtml =
      '<span id="datasourceBadge" class="badge bg-info text-dark ms-2 align-middle" ' +
      'title="Eventfrog-Proxy nicht erreichbar oder keine Events gefunden – Fallback aktiv">' +
      '<i class="bi bi-database me-1"></i>Datenquelle: Open Data Basel-Stadt (Fallback)' +
      '</span>';
  }

  $('#resultsHeading').append(badgeHtml);
  appState.activeDatasource = quelle;
}

/**
 * Formatiert einen Zeit-/Datumsstring ins Schweizer Format (DD.MM.YYYY, HH:mm).
 *
 * @param {string|null} isoString
 * @returns {string}
 */
function formatDatum(isoString) {
  if (!isoString) return '–';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return d.toLocaleString('de-CH', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return String(isoString);
  }
}

/**
 * Entfernt HTML-Tags aus Strings (z. B. aus Swisstopo Geo-Labels).
 *
 * @param {string} html
 * @returns {string}
 */
function htmlTagsEntfernen(html) {
  return $('<div>').html(html || '').text();
}

/**
 * XSS-sicheres Escaping für Strings.
 *
 * @param {*} wert
 * @returns {string}
 */
function esc(wert) {
  return $('<div>').text(String(wert || '')).html();
}

/**
 * Liest mehrsprachige Eventfrog-Objekte ({ de: "...", en: "..." }) oder Strings sicher aus.
 *
 * @param {*} val
 * @returns {string}
 */
function getI18n(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') {
    return String(val.de || val.en || val.fr || val.it || Object.values(val)[0] || '').trim();
  }
  return String(val).trim();
}

/**
 * Normalisiert und validiert Eventfrog-URLs (relative Pfade werden mit https://eventfrog.ch ergänzt).
 * Blockiert unsichere Protokolle wie javascript:.
 *
 * @param {string} rawUrl
 * @returns {string}
 */
function normalizeEventUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return 'https://eventfrog.ch' + s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

/**
 * Erzwingt HTTPS für Bild-URLs, um Mixed Content auf GitHub Pages (https://) zu verhindern.
 *
 * @param {string} rawUrl
 * @returns {string}
 */
function enforceHttpsUrl(rawUrl) {
  return rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';
}

/**
 * Gibt die passende Bootstrap-Icon-Klasse für eine Event-Kategorie zurück.
 *
 * @param {string} kategorie
 * @returns {string}
 */
function getKategorieIcon(kategorie) {
  return {
    markets:  'bi-shop text-success',
    concerts: 'bi-music-note-beamed text-danger',
    culture:  'bi-palette text-info',
    all:      'bi-calendar-event text-primary'
  }[kategorie] || 'bi-calendar-event text-primary';
}

/**
 * Zweistufiger onerror-Fallback für Event-Bilder:
 * 1. Bei erstem Ladefehler (z. B. Hotlink-Blockade): Bild über Cloudflare Worker Proxy nachladen
 *    (gesteuert über data-proxy-tried="true", um Endlosschleifen zu verhindern).
 * 2. Schlägt auch der Proxy-Versuch fehl: Sauberes Platzhalter-Banner mit Kategorie-Icon anzeigen.
 *
 * @param {HTMLImageElement} imgEl
 * @param {string} [kategorieIcon='bi-calendar-event text-primary']
 */
function handleEventImageError(imgEl, kategorieIcon) {
  if (!imgEl) return;

  const iconClass   = kategorieIcon || 'bi-calendar-event text-primary';
  const cleanImgUrl = enforceHttpsUrl(
    imgEl.getAttribute('data-original-src') || imgEl.getAttribute('src') || ''
  );

  // Stufe 1: Erster Fehler -> über Cloudflare Worker Proxy nachladen
  if (imgEl.getAttribute('data-proxy-tried') !== 'true' && cleanImgUrl) {
    imgEl.setAttribute('data-proxy-tried', 'true');
    imgEl.src = 'https://blbs-event-proxy.mianizzda.workers.dev/?url=' + encodeURIComponent(cleanImgUrl);
    return;
  }

  // Stufe 2: Auch der Proxy-Versuch schlug fehl -> sauberes Platzhalter-Banner anzeigen
  imgEl.onerror = null;

  if (imgEl.id === 'detailImage') {
    $('#detailImageWrap')
      .html(
        '<div class="d-flex align-items-center justify-content-center bg-light" style="height:180px;">' +
          '<i class="bi ' + iconClass + '" style="font-size:3.5rem;"></i>' +
        '</div>'
      )
      .removeClass('d-none');
  } else if (imgEl.parentElement) {
    imgEl.parentElement.innerHTML =
      '<i class="bi ' + iconClass + '" style="font-size:3rem;"></i>';
  }
}
window.handleEventImageError = handleEventImageError;

/**
 * Bereinigt HTML-Beschreibungen (z. B. descriptionAsHTML) von potenziell unsicheren Tags/Attributen.
 *
 * @param {string} html
 * @returns {string}
 */
function sanitizeHtml(html) {
  if (!html) return '';
  const $tmp = $('<div>').html(String(html));
  $tmp.find('script, iframe, object, embed, form, style, link, meta').remove();
  $tmp.find('*').each(function () {
    const el = this;
    Array.from(el.attributes).forEach(function (attr) {
      const name = attr.name.toLowerCase();
      const val  = String(attr.value || '').trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    });
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return $tmp.html();
}

/**
 * Formatiert Start- und Enddatum (ev.begin / ev.end) ins Schweizer Format.
 *
 * @param {string|null} beginIso
 * @param {string|null} [endIso]
 * @returns {string}
 */
function formatDatumBereich(beginIso, endIso) {
  if (!beginIso && !endIso) return '–';
  if (!beginIso) return formatDatum(endIso);
  if (!endIso) return formatDatum(beginIso);

  try {
    const start = new Date(beginIso);
    const end   = new Date(endIso);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return formatDatum(beginIso);
    }

    const sameDay =
      start.getFullYear() === end.getFullYear() &&
      start.getMonth()    === end.getMonth() &&
      start.getDate()     === end.getDate();

    if (sameDay) {
      const startStr = start.toLocaleString('de-CH', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      const endTimeStr = end.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
      return startStr + ' – ' + endTimeStr + ' Uhr';
    }

    return formatDatum(beginIso) + ' bis ' + formatDatum(endIso);
  } catch (e) {
    return formatDatum(beginIso);
  }
}

/**
 * Formatiert den Ticketpreis eines Eventfrog-Events (unterstützt lowestTicketPrice als Zahl, Objekt oder String).
 *
 * @param {Object} evt
 * @returns {string}
 */
function formatEventfrogPrice(evt) {
  if (!evt) return 'k. A.';
  if (evt.isFree === true) return 'Kostenlos';

  const raw = evt.lowestTicketPrice !== undefined && evt.lowestTicketPrice !== null
    ? evt.lowestTicketPrice
    : (evt.price !== undefined && evt.price !== null
      ? evt.price
      : (evt.preis !== undefined && evt.preis !== null ? evt.preis : evt.ticketPrice));

  if (raw === undefined || raw === null || raw === '') return 'k. A.';

  if (typeof raw === 'number') {
    if (isNaN(raw)) return 'k. A.';
    return raw === 0 ? 'Kostenlos (CHF 0.00)' : 'ab CHF ' + raw.toFixed(2);
  }

  if (typeof raw === 'object') {
    const numVal = raw.amount ?? raw.value ?? raw.price;
    const curr   = raw.currency || 'CHF';
    if (numVal !== undefined && numVal !== null && !isNaN(Number(numVal))) {
      const n = Number(numVal);
      return n === 0 ? 'Kostenlos (' + curr + ' 0.00)' : 'ab ' + curr + ' ' + n.toFixed(2);
    }
    const i18nPrice = getI18n(raw);
    return i18nPrice || 'k. A.';
  }

  const str = String(raw).trim();
  return str || 'k. A.';
}


// ===========================================================================
// FUNKTION: searchLocation – API 1 (api3.geo.admin.ch) – C6, C7, C8
// ===========================================================================

/**
 * Sucht Koordinaten für den eingegebenen Ort per GeoAdmin-API.
 *
 * API: GET https://api3.geo.admin.ch/rest/services/api/SearchServer
 * Parameter: { searchText: query, type: "locations", limit: 1 }
 *
 * @param {string} query – Suchbegriff.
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

    // beforeSend: Spinner anzeigen (C8)
    beforeSend: function () {
      toggleLoading(true);
    },

    success: function (antwort) {
      if (!antwort.results || antwort.results.length === 0) {
        showAlert(
          '<i class="bi bi-geo-alt me-2"></i>' +
          'Ort «' + esc(query) + '» wurde nicht gefunden. Bitte einen Ort in BL oder BS eingeben.',
          'warning'
        );
        return;
      }

      const attrs = antwort.results[0].attrs;
      // Koordinaten auslesen (GeoAdmin liefert WGS84 als lat/lon)
      const lat   = parseFloat(attrs.lat);
      const lon   = parseFloat(attrs.lon);
      const label = htmlTagsEntfernen(attrs.label || query);

      appState.searchLat     = lat;
      appState.searchLng     = lon;
      appState.locationLabel = label;
      appState.lastSearchAt  = new Date().toISOString();

      console.log('[searchLocation] Ort gefunden:', label, '→ lat:', lat, 'lon:', lon);

      // Events laden (API 2a oder Fallback 2b)
      fetchEvents(lat, lon, appState.radius, appState.category);
    },

    // error: Fehlermeldung anzeigen (C8)
    error: function (xhr, status, fehler) {
      console.error('[searchLocation] Fehler:', status, fehler);
      showAlert(
        '<i class="bi bi-exclamation-triangle me-2"></i>' +
        'Fehler bei der Ortssuche (' + (xhr.status || status) + '). Bitte Internetverbindung prüfen.',
        'danger'
      );
    },

    // complete: Spinner ausblenden (C8)
    complete: function () {
      toggleLoading(false);
    }
  });
}


// ===========================================================================
// FUNKTION: fetchEvents – API 2 mit Auto-Fallback – C6, C7, C8, C14
// ===========================================================================

/**
 * Lädt Events für den angegebenen Standort.
 *
 * 1. Ermittelt optional apiKey via getApiKey() (lokale js/config.js).
 * 2. Ruft immer zuerst Eventfrog Public API v1 über den Cloudflare Worker Proxy ab:
 *    Endpunkt: https://api.eventfrog.net/public/v1/events
 *    Proxy:    https://blbs-event-proxy.mianizzda.workers.dev/?url=
 *    Headers:  Optional { "Authorization": "Bearer " + apiKey }, falls lokal konfiguriert;
 *              ohne lokalen Key ergänzt der Cloudflare Worker den API-Key serverseitig als Secret.
 *    Verarbeitet: response.events
 * 3. Bei Fehler (Worker oder Eventfrog nicht erreichbar) oder 0 Events:
 *    Automatischer Fallback auf Open Data Basel-Stadt (data.bs.ch).
 *
 * Beide Quellen werden in ein einheitliches Event-Format gemappt:
 * { id, title, date, location, locationName, lat, lng, category, price, minAge, description, imageUrl, distance }
 *
 * @param {number} lat      – Breitengrad.
 * @param {number} lng      – Längengrad.
 * @param {number} radius   – Radius in km.
 * @param {string} category – Filterkategorie.
 */
function fetchEvents(lat, lng, radius, category) {
  apiKey = getApiKey();
  fetchEventfrog(lat, lng, radius, category);
}

/**
 * Lädt Location-Details (/public/v1/locations) als Batch-Request (max. 100 IDs pro Aufruf)
 * über den Cloudflare Worker Proxy und erstellt eine Lookup-Map (locationsById).
 *
 * @param {Array<string>} locationIds
 * @param {Function} callback – Wird mit locationsById-Objekt aufgerufen.
 */
function fetchEventfrogLocations(locationIds, callback) {
  if (!Array.isArray(locationIds) || locationIds.length === 0) {
    callback({});
    return;
  }

  const MAX_IDS_PER_CALL = 100;
  const chunks = [];
  for (let i = 0; i < locationIds.length; i += MAX_IDS_PER_CALL) {
    chunks.push(locationIds.slice(i, i + MAX_IDS_PER_CALL));
  }

  const locationsById = {};
  let pending         = chunks.length;
  let firstLogged     = false;

  chunks.forEach(function (chunk) {
    const queryParams = chunk.map(function (id) {
      return 'id=' + encodeURIComponent(id);
    }).join('&');

    const locationsUrl = 'https://api.eventfrog.net/public/v1/locations?' + queryParams;
    console.log('[fetchEventfrogLocations] Lade ' + chunk.length + ' Locations via Proxy:', locationsUrl);

    const ajaxOpts = {
      url: 'https://blbs-event-proxy.mianizzda.workers.dev/?url=' + encodeURIComponent(locationsUrl),
      method: 'GET',
      dataType: 'json',
      success: function (locResponse) {
        const locs = Array.isArray(locResponse)
          ? locResponse
          : (locResponse && (locResponse.locations || locResponse.data || locResponse.items || [])) || [];

        if (!firstLogged && locs.length > 0) {
          firstLogged = true;
          console.log('[fetchEventfrogLocations] Erstes Location-Objekt zur Feldnamen-Kontrolle:', locs[0]);
        }

        locs.forEach(function (loc) {
          if (!loc || typeof loc !== 'object') return;
          const locId = String(loc.id || loc.locationId || '').trim();
          if (!locId) return;

          const rawLat = parseFloat(
            loc.lat ?? loc.latitude ??
            (loc.geo && (loc.geo.lat ?? loc.geo.latitude)) ??
            (loc.coordinates && (loc.coordinates.lat ?? loc.coordinates.latitude)) ??
            NaN
          );
          const rawLng = parseFloat(
            loc.lng ?? loc.lon ?? loc.longitude ??
            (loc.geo && (loc.geo.lng ?? loc.geo.lon ?? loc.geo.longitude)) ??
            (loc.coordinates && (loc.coordinates.lng ?? loc.coordinates.lon ?? loc.coordinates.longitude)) ??
            NaN
          );

          const streetBase = getI18n(loc.street || loc.address || loc.strasse);
          const streetNum  = loc.houseNumber || loc.streetNumber || loc.hausnummer || '';
          const street     = [streetBase, streetNum].filter(Boolean).join(' ').trim();

          locationsById[locId] = {
            id:     locId,
            name:   getI18n(loc.name || loc.title || loc.bezeichnung),
            street: street,
            zip:    String(loc.zip || loc.postalCode || loc.plz || '').trim(),
            city:   getI18n(loc.city || loc.town || loc.ort),
            lat:    !isNaN(rawLat) ? rawLat : null,
            lng:    !isNaN(rawLng) ? rawLng : null
          };
        });
      },
      error: function (xhr, status, fehler) {
        console.warn('[fetchEventfrogLocations] Location-Nachladen fehlgeschlagen (HTTP ' + (xhr.status || status) + ':', fehler + ')');
      },
      complete: function () {
        pending -= 1;
        if (pending === 0) {
          callback(locationsById);
        }
      }
    };

    if (apiKey) {
      ajaxOpts.headers = {
        'Authorization': 'Bearer ' + apiKey
      };
    }

    $.ajax(ajaxOpts);
  });
}

/**
 * Pfad A: Eventfrog Public API v1 Abfrage (via Cloudflare Worker Proxy)
 * Funktioniert sowohl lokal (optional mit js/config.js) als auch live auf GitHub Pages
 * (ohne js/config.js, da der Worker den API-Key serverseitig als Secret einfügt).
 * Endpunkt gemäss Doku: https://api.eventfrog.net/public/v1/events
 * Proxy: https://blbs-event-proxy.mianizzda.workers.dev/?url=
 */
function fetchEventfrog(lat, lng, radius, category) {
  // 1. Heutiges Datum im Format YYYY-MM-DD ermitteln (nur aktuelle & kommende Events anfragen)
  const today = new Date().toISOString().split('T')[0];

  // 2. Eigentliche Eventfrog-Ziel-URL inklusive from= Parameter konstruieren
  const targetUrl = 'https://api.eventfrog.net/public/v1/events?lat=' + lat + '&lng=' + lng + '&r=' + radius + '&perPage=100&from=' + today;

  console.log('[fetchEvents] Rufe Eventfrog-API via Cloudflare Worker Proxy ab:', targetUrl);

  let wirdWeiterGeladen = false;

  // Hilfsfunktion: Events mit nachgeladenen Locations verarbeiten, filtern und rendern
  function verarbeiteEventfrogEvents(rohdaten, locationsById) {
    const gemappt = rohdaten.map(function (evt, i) {
      // Titel (ev.title?.de || ev.title?.en || Fallback)
      const eventTitle = (evt.title && (evt.title.de || evt.title.en)) ||
                         getI18n(evt.title) ||
                         getI18n(evt.name) ||
                         getI18n(evt.bezeichnung) ||
                         'Unbekannter Event';

      // Zugehörige Location aus locationsById ermitteln (via locationIds / locationId)
      const eventLocIds = Array.isArray(evt.locationIds)
        ? evt.locationIds
        : (evt.locationId ? [evt.locationId] : []);

      let matchedLoc = null;
      for (let idx = 0; idx < eventLocIds.length; idx++) {
        const lid = String(eventLocIds[idx] || '').trim();
        if (lid && locationsById[lid]) {
          matchedLoc = locationsById[lid];
          break;
        }
      }

      // Koordinaten aus matchedLoc oder direkt vom Event auslesen
      let rawLat = NaN;
      let rawLng = NaN;

      if (matchedLoc && matchedLoc.lat !== null && matchedLoc.lng !== null) {
        rawLat = matchedLoc.lat;
        rawLng = matchedLoc.lng;
      } else {
        rawLat = parseFloat(
          evt.lat ?? (evt.location && evt.location.lat) ?? evt.latitude ?? 0
        );
        rawLng = parseFloat(
          evt.lng ?? (evt.location && evt.location.lng) ?? evt.longitude ?? 0
        );
      }

      const hasOwnCoords = !isNaN(rawLat) && !isNaN(rawLng) && (rawLat !== 0 || rawLng !== 0);

      let eventLat = rawLat;
      let eventLng = rawLng;
      let distanzWert = null;
      let distanzNum  = 0;

      if (hasOwnCoords) {
        distanzNum  = calculateDistance(lat, lng, eventLat, eventLng);
        distanzWert = distanzNum; // Number in km
      } else {
        // Such-Koordinaten als Fallback, falls keine Location-Koordinaten vorhanden sind
        eventLat    = lat;
        eventLng    = lng;
        distanzNum  = 0;
        distanzWert = 'Im Umkreis (< ' + radius + ' km)';
      }

      // Ortsbezeichnung & ÖV-Zieladresse zusammenstellen
      const locAlias = getI18n(evt.locationAlias);
      let ort             = '–';
      let ortName         = '';
      let transportTarget = '';

      if (matchedLoc) {
        const locName = matchedLoc.name || locAlias;
        const zipCity = [matchedLoc.zip, matchedLoc.city].filter(Boolean).join(' ');
        ort           = [locName, matchedLoc.street, zipCity].filter(Boolean).join(', ') || '–';
        ortName       = locName || zipCity || ort;
        // Für ÖV-Suche (transport.opendata.ch) möglichst exakte Adresse + PLZ/Ort übergeben
        transportTarget = [matchedLoc.street, zipCity].filter(Boolean).join(', ') ||
                          [locName, zipCity].filter(Boolean).join(', ') ||
                          ortName;
      } else if (typeof evt.location === 'string') {
        ort             = evt.location.trim();
        ortName         = ort;
        transportTarget = ort;
      } else if (evt.location && typeof evt.location === 'object') {
        const locObjName = getI18n(evt.location.name);
        const locCity    = getI18n(evt.location.city);
        const locZip     = String(evt.location.zip || evt.location.postalCode || '').trim();
        const locStreet  = getI18n(evt.location.address || evt.location.street);
        const zipCity    = [locZip, locCity].filter(Boolean).join(' ');

        ortName         = locAlias || locObjName || zipCity || '';
        ort             = [locObjName || locAlias, locStreet, zipCity].filter(Boolean).join(', ') || '–';
        transportTarget = [locStreet, zipCity].filter(Boolean).join(', ') || [ortName, zipCity].filter(Boolean).join(', ') || ort;
      } else if (locAlias) {
        ort             = locAlias;
        ortName         = locAlias;
        transportTarget = locAlias;
      } else if (evt.locationName) {
        ort             = getI18n(evt.locationName);
        ortName         = ort;
        transportTarget = ort;
      } else if (evt.ort) {
        ort             = getI18n(evt.ort);
        ortName         = ort;
        transportTarget = ort;
      }

      // Start- & Endzeit (ev.begin / ev.end bevorzugt)
      const rawBegin = evt.begin || evt.startDate || evt.datum || evt.date_start || '';
      const rawEnd   = evt.end   || evt.endDate   || '';

      // Kategorie
      const rawKat = (evt.category && typeof evt.category === 'object' ? getI18n(evt.category.name || evt.category.title || evt.category) : evt.category) ||
                     (evt.rubric && typeof evt.rubric === 'object' ? getI18n(evt.rubric.name || evt.rubric.title || evt.rubric) : evt.rubric) ||
                     evt.kategorie || '';

      // Ticketpreis (ev.lowestTicketPrice bevorzugt)
      const preis = formatEventfrogPrice(evt);

      // Veranstalter
      const organizer = getI18n(evt.organizerName) ||
                        (evt.organizer && getI18n(evt.organizer.name)) ||
                        getI18n(evt.veranstalter) ||
                        '';

      // Kurzbeschreibung & Detailbeschreibung (ev.shortDescription?.de, ev.descriptionAsHTML?.de)
      const shortDesc = (evt.shortDescription && (evt.shortDescription.de || evt.shortDescription.en)) ||
                        getI18n(evt.shortDescription) ||
                        '';
      const descHtml  = (evt.descriptionAsHTML && (evt.descriptionAsHTML.de || evt.descriptionAsHTML.en)) ||
                        getI18n(evt.descriptionAsHTML) ||
                        '';
      const descText  = getI18n(evt.description) ||
                        shortDesc ||
                        getI18n(evt.beschreibung) ||
                        '';

      // Event-Bild aus emblemToShow.url auslesen & HTTPS erzwingen (Mixed Content auf GitHub Pages verhindern)
      const rawUrl = (evt.emblemToShow && evt.emblemToShow.url) ||
                     evt.imageUrl ||
                     (evt.image && (typeof evt.image === 'string' ? evt.image : evt.image.url)) ||
                     (Array.isArray(evt.images) && evt.images.length > 0 && (typeof evt.images[0] === 'string' ? evt.images[0] : evt.images[0].url)) ||
                     evt.bild ||
                     '';
      const cleanImgUrl = rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';

      // Direkte Eventfrog-Links (ev.url / ev.presaleLink)
      const eventUrl    = normalizeEventUrl(getI18n(evt.url) || evt.eventUrl || '');
      const presaleLink = normalizeEventUrl(getI18n(evt.presaleLink) || evt.ticketUrl || '');

      // Abgesagte Events erkennen
      const isCancelled = evt.cancelled === true || evt.status === 'cancelled' || evt.isCancelled === true;

      return {
        id:               evt.id || evt.eventId || ('ef-' + i),
        title:            eventTitle,
        date:             formatDatumBereich(rawBegin, rawEnd),
        location:         ort,
        locationName:     ortName || ort,
        transportTarget:  transportTarget || ortName || ort,
        lat:              eventLat,
        lng:              eventLng,
        category:         mappeKategorie(rawKat + ' ' + eventTitle + ' ' + shortDesc),
        price:            preis,
        organizer:        organizer,
        minAge:           evt.minAge || evt.mindestalter || null,
        shortDescription: shortDesc,
        descriptionHtml:  descHtml,
        description:      descText,
        imageUrl:         cleanImgUrl,
        url:              eventUrl,
        presaleLink:      presaleLink,
        distance:         distanzWert,
        distanceNum:      distanzNum,
        hasOwnCoords:     hasOwnCoords,
        cancelled:        isCancelled
      };
    });

    // Filtern: Abgesagte Events entfernen, Kategorie prüfen, Distanz mit Puffer prüfen
    const verarbeitet = gemappt
      .filter(function (evt) {
        if (evt.cancelled) return false;

        const passtKat = category === 'all' || evt.category === category;
        if (!passtKat) return false;

        const passtRad = evt.hasOwnCoords ? (evt.distanceNum <= radius * 1.25) : true;
        return passtRad;
      })
      .sort(function (a, b) {
        return a.distanceNum - b.distanceNum;
      });

    if (verarbeitet.length === 0) {
      console.info('[fetchEventfrog] Keine Events nach Filter. Versuche Fallback auf Open Data BS...');
      fetchOpenDataBS(lat, lng, radius, category);
      return;
    }

    appState.events       = verarbeitet;
    appState.lastSearchAt = new Date().toISOString();
    saveStateToStorage(appState);

    toggleLoading(false);
    zeigeDatenquellenBadge('eventfrog');
    renderEvents(verarbeitet);
  }

  // 3. AJAX-Aufruf über eigenen Cloudflare Worker als CORS-Proxy
  const ajaxOptions = {
    url: 'https://blbs-event-proxy.mianizzda.workers.dev/?url=' + encodeURIComponent(targetUrl),
    method: 'GET',
    dataType: 'json',
    beforeSend: function () {
      toggleLoading(true);
      $('#alertBox').addClass('d-none');
    },

    success: function (response) {
      // Verarbeite das zurückgegebene Array aus response.events
      const rohdaten = response && response.events ? response.events : [];

      console.log('[fetchEventfrog] Empfangene rohe Events von Eventfrog (response.events.length):', rohdaten.length);
      if (rohdaten.length > 0) {
        console.log('[fetchEventfrog] Erstes Event-Objekt zur Feldnamen-Kontrolle:', rohdaten[0]);
      }

      if (!Array.isArray(rohdaten) || rohdaten.length === 0) {
        console.info('[fetchEventfrog] Eventfrog lieferte keine Events in response.events. Wechsle zu Open Data BS Fallback...');
        wirdWeiterGeladen = true;
        fetchOpenDataBS(lat, lng, radius, category);
        return;
      }

      // Alle eindeutigen locationIds aus den Events sammeln
      const uniqueLocationIds = [];
      const seenLocationIds   = new Set();

      rohdaten.forEach(function (evt) {
        const ids = Array.isArray(evt.locationIds)
          ? evt.locationIds
          : (evt.locationId ? [evt.locationId] : []);
        ids.forEach(function (rawId) {
          if (rawId === undefined || rawId === null) return;
          const idStr = String(rawId).trim();
          if (idStr && !seenLocationIds.has(idStr)) {
            seenLocationIds.add(idStr);
            uniqueLocationIds.push(idStr);
          }
        });
      });

      if (uniqueLocationIds.length > 0) {
        wirdWeiterGeladen = true;
        fetchEventfrogLocations(uniqueLocationIds, function (locationsById) {
          verarbeiteEventfrogEvents(rohdaten, locationsById);
        });
      } else {
        verarbeiteEventfrogEvents(rohdaten, {});
      }
    },

    // error: Automatischer Fallback auf Open Data BS bei jedem Fehler (C8, C14)
    error: function (xhr, status, fehler) {
      console.info(
        '[fetchEventfrog] Anfrage fehlgeschlagen (HTTP ' + (xhr.status || status) + ': ' + fehler + '). ' +
        'Wechsle automatisch zu Open Data Basel-Stadt (Fallback)...'
      );
      wirdWeiterGeladen = true;
      showAlert(
        '<i class="bi bi-info-circle me-2"></i>' +
        'Eventfrog-API nicht erreichbar (HTTP ' + (xhr.status || status) + '). ' +
        'Automatisch umgeschaltet auf <strong>Open Data Basel-Stadt</strong>.',
        'info'
      );
      fetchOpenDataBS(lat, lng, radius, category);
    },

    complete: function () {
      if (!wirdWeiterGeladen) {
        toggleLoading(false);
      }
    }
  };

  // Optionalen Authorization-Header nur mitsenden, wenn CONFIG.EVENTFROG_API_KEY vorhanden ist;
  // fehlt der Key (z. B. auf GitHub Pages), ergänzt der Cloudflare Worker den Key serverseitig.
  if (apiKey) {
    ajaxOptions.headers = {
      'Authorization': 'Bearer ' + apiKey
    };
  }

  $.ajax(ajaxOptions);
}

/**
 * Pfad B: Open Data Basel-Stadt (automatischer schlüsselloser Fallback für GitHub Pages)
 * Endpunkt: Dataset 100074 ("Veranstaltungen mit potenziellem Einfluss auf Veloverkehr")
 * liefert echte Events (Art Basel, Basler Herbstmesse, Messen, Festivals etc.) mit geo_point_2d.
 */
function fetchOpenDataBS(searchLat, searchLng, radius, category) {
  console.log('[fetchEvents] Rufe Open Data Basel-Stadt ab (https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records)...');

  // Primärer Endpunkt: Dataset 100074 (echte Veranstaltungen & Messen von BS mit geo_point_2d)
  const primaryUrl = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records';
  // Sekundärer Fallback (falls 100074 temporär nicht erreichbar sein sollte)
  const secondaryUrl = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100073/records';

  function ladeDataset(apiUrl, istZweiterVersuch) {
    $.ajax({
      url: apiUrl,
      method: 'GET',
      dataType: 'json',
      data: {
        limit: 100
      },

      beforeSend: function () {
        toggleLoading(true);
      },

      success: function (antwort) {
        const rohdaten = antwort.results || [];

        // Struktur eines echten Datensatzes zur Kontrolle in der Browser-Console ausgeben
        if (rohdaten.length > 0) {
          console.log('[fetchOpenDataBS] Echter Datensatz von ' + apiUrl + ' zur Strukturkontrolle:', rohdaten[0]);
        }

        // Falls das primäre Dataset leer ist, sekundäres versuchen
        if (rohdaten.length === 0 && !istZweiterVersuch) {
          console.warn('[fetchOpenDataBS] Keine Datensätze in 100074, versuche 100073...');
          ladeDataset(secondaryUrl, true);
          return;
        }

        if (rohdaten.length === 0) {
          showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events in der Open Data BS-Datenbank gefunden.',
            'warning'
          );
          return;
        }

        // Mappen in dasselbe einheitliche Event-Format mit echten individuellen Werten
        const gemappt = [];

        rohdaten.forEach(function (eintrag, i) {
          // 1. Geokoordinaten sauber aus geo_point_2d (OpenDataSoft v2.1) auslesen
          let eventLat = null;
          let eventLng = null;

          if (eintrag.geo_point_2d && typeof eintrag.geo_point_2d === 'object') {
            eventLat = parseFloat(eintrag.geo_point_2d.lat);
            eventLng = parseFloat(eintrag.geo_point_2d.lon);
          } else if (eintrag.geocoordinates && typeof eintrag.geocoordinates === 'object') {
            eventLat = parseFloat(eintrag.geocoordinates.lat);
            eventLng = parseFloat(eintrag.geocoordinates.lon);
          } else if (eintrag.latitude && eintrag.longitude) {
            eventLat = parseFloat(eintrag.latitude);
            eventLng = parseFloat(eintrag.longitude);
          }

          // Niemals eine feste Fallback-Koordinate für alle Events klonen!
          // Einträge ohne individuelle Geodaten überspringen.
          if (!eventLat || !eventLng || isNaN(eventLat) || isNaN(eventLng) || (eventLat === 0 && eventLng === 0)) {
            return;
          }

          // 2. Titel (data.bs.ch nutzt "name", "titel" oder "bezeichnung")
          const titel = (
            eintrag.name ||
            eintrag.titel ||
            eintrag.title ||
            eintrag.bezeichnung ||
            eintrag.veranstaltung_name ||
            ''
          ).trim();

          if (!titel || titel.toLowerCase() === 'unbekannter event') {
            return;
          }

          // 3. Datum (tag_datum, datum_von, datum_bis, datum)
          let datumText = '–';
          if (eintrag.datum_von && eintrag.datum_bis && eintrag.datum_von !== eintrag.datum_bis) {
            datumText = formatDatum(eintrag.datum_von) + ' bis ' + formatDatum(eintrag.datum_bis);
          } else {
            const rawDate = eintrag.datum_von ||
                            eintrag.tag_datum ||
                            eintrag.datum ||
                            eintrag.beginn ||
                            eintrag.datum_start ||
                            eintrag.start_datum ||
                            '';
            datumText = formatDatum(rawDate);
          }

          // 4. Ort / Adresse zusammenstellen
          let strasse = (eintrag.strasse_name_kanton || eintrag.strasse || '').trim();
          if (eintrag.eingang_hausnummer) {
            strasse += ' ' + String(eintrag.eingang_hausnummer).trim();
          }

          let ortText = eintrag.ort || eintrag.veranstaltungsort || '';
          if (!ortText && strasse) {
            ortText = strasse + (eintrag.wohnviertel_name ? ' (' + eintrag.wohnviertel_name + ')' : ', Basel');
          } else if (!ortText) {
            ortText = eintrag.gemeinde_name ? eintrag.gemeinde_name : 'Basel-Stadt';
          }

          const ortName = eintrag.ort || strasse || eintrag.gemeinde_name || 'Basel';

          // 5. Kategorie ermitteln
          const rawKat = (
            eintrag.kategorie_name ||
            eintrag.kategorie_beschreibung ||
            eintrag.kategorie ||
            eintrag.category ||
            eintrag.veranstaltungsart ||
            eintrag.bemerkung ||
            ''
          );
          const kategorieMapped = mappeKategorie(rawKat + ' ' + titel);

          // 6. Beschreibung
          const beschreibung = (
            eintrag.beschreibung ||
            eintrag.description ||
            eintrag.kategorie_beschreibung ||
            eintrag.veranstaltung_bemerkung ||
            eintrag.info_text_html ||
            eintrag.bemerkung ||
            'Öffentliche Veranstaltung im Kanton Basel-Stadt.'
          ).trim();

          // 7. Bild (HTTPS erzwingen)
          const bildUrl = enforceHttpsUrl(
            eintrag.bild_url || eintrag.image_url || eintrag.bild || eintrag.image || ''
          );

          // 8. Eindeutige ID
          const id = eintrag.termin_key ||
                     eintrag.veranstaltung_key ||
                     eintrag.code ||
                     eintrag.id ||
                     ('bs-' + i);

          // 9. Individuelle Distanz für jedes einzelne Event berechnen
          const distanz = calculateDistance(searchLat, searchLng, eventLat, eventLng);

          gemappt.push({
            id:           id,
            title:        titel,
            date:         datumText,
            location:     ortText,
            locationName: ortName,
            lat:          eventLat,
            lng:          eventLng,
            category:     kategorieMapped,
            price:        eintrag.eintrittspreise || eintrag.eintrittspreis || 'k. A.',
            minAge:       eintrag.mindestalter || null,
            description:  beschreibung,
            imageUrl:     bildUrl,
            distance:     distanz
          });
        });

        // 10. Duplikate entfernen (anhand von Titel + Ort deduplizieren)
        const gesehen = new Set();
        const dedupliziert = [];

        gemappt.forEach(function (evt) {
          const schluessel = (evt.title + '|' + evt.location).toLowerCase().trim();
          if (!gesehen.has(schluessel)) {
            gesehen.add(schluessel);
            dedupliziert.push(evt);
          }
        });

        // 11. Nach Radius und Kategorie filtern, nach Distanz aufsteigend sortieren
        const verarbeitet = dedupliziert
          .filter(function (evt) {
            const passtKat = category === 'all' || evt.category === category;
            const passtRad = evt.distance <= radius;
            return passtKat && passtRad;
          })
          .sort(function (a, b) { return a.distance - b.distance; });

        appState.events       = verarbeitet;
        appState.lastSearchAt = new Date().toISOString();
        saveStateToStorage(appState);

        if (verarbeitet.length === 0) {
          showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events im Umkreis von ' + radius + ' km in BS gefunden. Bitte Radius vergrössern (z. B. auf 20 km oder 30 km).',
            'warning'
          );
          return;
        }

        // Datenquellen-Badge für Open Data BS anzeigen
        zeigeDatenquellenBadge('opendata-bs');
        renderEvents(verarbeitet);
      },

      error: function (xhr, status, fehler) {
        console.error('[fetchOpenDataBS] Fehler bei Abruf von ' + apiUrl + ':', status, fehler);
        if (!istZweiterVersuch) {
          console.warn('[fetchOpenDataBS] Primäres Dataset fehlgeschlagen, versuche sekundäres Dataset...');
          ladeDataset(secondaryUrl, true);
        } else {
          showAlert(
            '<i class="bi bi-exclamation-triangle me-2"></i>' +
            'Events konnten nicht geladen werden (HTTP ' + (xhr.status || status) + '). ' +
            'Bitte Internetverbindung prüfen.',
            'danger'
          );
        }
      },

      complete: function () {
        toggleLoading(false);
      }
    });
  }

  // Start des Ladevorgangs
  ladeDataset(primaryUrl, false);
}

/**
 * Vereinheitlicht Kategorienamen auf interne Kennungen:
 * 'markets' | 'concerts' | 'culture' | 'all'
 *
 * @param {string} kategorie
 * @returns {string}
 */
function mappeKategorie(kategorie) {
  const k = String(kategorie || '').toLowerCase();
  if (/markt|dorf|fest|messe|weihnacht|herbstmesse|fasnacht|chilbi|flohmarkt/i.test(k)) return 'markets';
  if (/konzert|musik|party|club|dj|unterhaltung|session|festival|openair|gig|show/i.test(k)) return 'concerts';
  if (/kultur|theater|museum|familie|kinder|ausstellung|art basel|buchbasel|oper|kino|literatur|vortrag|sport|fussball|spiel|turnier/i.test(k)) return 'culture';
  return 'all';
}


// ===========================================================================
// FUNKTION: calculateDistance – Haversine-Formel – C10
// ===========================================================================

/**
 * Berechnet die Luftlinien-Distanz zwischen zwei WGS84-Punkten in km (Haversine).
 *
 * @param {number} lat1 – Breitengrad 1.
 * @param {number} lon1 – Längengrad 1.
 * @param {number} lat2 – Breitengrad 2.
 * @param {number} lon2 – Längengrad 2.
 * @returns {number} Distanz in km (auf 1 Nachkommastelle gerundet).
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Erdradius in Kilometern

  function rad(deg) {
    return deg * (Math.PI / 180);
  }

  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}


// ===========================================================================
// FUNKTION: renderEvents – DOM-Rendering & Animationen – C2, C5, C17
// ===========================================================================

/**
 * Rendert die Bootstrap-5-Cards in #eventsContainer und blendet sie
 * per jQuery .fadeIn(300) animiert ein.
 *
 * @param {Array<Object>} events – Liste der anzuzeigenden Event-Objekte.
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

  $('#resultsCount').text(events.length);

  events.forEach(function (evt, index) {
    const titel      = evt.title    || 'Unbekannter Event';
    const datum      = evt.date     || '–';
    const ort        = evt.location || '–';
    const kategorie  = evt.category || 'all';
    const distanz    = typeof evt.distance === 'number' ? evt.distance + ' km' : (evt.distance || '–');
    const bildUrl     = enforceHttpsUrl(evt.imageUrl || '');
    const kurzInfo   = evt.shortDescription || '';
    const preisInfo  = evt.price && evt.price !== 'k. A.' ? evt.price : '';
    const linkUrl    = evt.url || evt.presaleLink || '';
    const istGemerkt = appState.bookmarks.indexOf(String(evt.id)) !== -1;

    // Kurzbeschreibung für Card kompakt kürzen
    const kurzText = kurzInfo.length > 110 ? kurzInfo.substring(0, 107).trim() + ' …' : kurzInfo;

    // Farb-Klassen für Kategorie
    const badgeFarbe = {
      markets:  'bg-success',
      concerts: 'bg-danger',
      culture:  'bg-info text-dark',
      all:      'bg-secondary'
    }[kategorie] || 'bg-secondary';

    const kategorieLabel = {
      markets:  'Märkte & Dorffeste',
      concerts: 'Konzerte & Party',
      culture:  'Kultur & Familie',
      all:      'Allgemein'
    }[kategorie] || kategorie;

    // Passendes Kategorie-Icon als Platzhalter (ohne kaputtes <img>)
    const kategorieIcon = getKategorieIcon(kategorie);

    // Responsive Card erzeugen (col-md-6 col-lg-4)
    const $card = $(
      '<div class="col-12 col-md-6 col-lg-4">' +
        '<div class="card h-100 shadow-sm event-card" ' +
             'data-event-index="' + index + '" role="button" tabindex="0" ' +
             'aria-label="Event: ' + esc(titel) + '">' +

          // Bild (HTTPS erzwungen, referrerpolicy="no-referrer" + zweistufiger onerror-Fallback über Proxy)
          '<div class="card-img-top d-flex align-items-center justify-content-center bg-light border-bottom overflow-hidden" style="height:160px;">' +
            (bildUrl
              ? '<img referrerpolicy="no-referrer" src="' + esc(bildUrl) + '" ' +
                'data-original-src="' + esc(bildUrl) + '" class="w-100 h-100" ' +
                'style="object-fit:cover;" alt="' + esc(titel) + '" ' +
                'onerror="handleEventImageError(this, \'' + kategorieIcon + '\');">'
              : '<i class="bi ' + kategorieIcon + '" style="font-size:3rem;"></i>') +
          '</div>' +

          '<div class="card-body d-flex flex-column">' +

            // Badges
            '<div class="d-flex justify-content-between align-items-start gap-1 mb-2">' +
              '<span class="badge ' + badgeFarbe + '">' + esc(kategorieLabel) + '</span>' +
              '<span class="badge bg-light text-dark border">' +
                '<i class="bi bi-signpost-split me-1"></i>' + esc(distanz) +
              '</span>' +
            '</div>' +

            // Titel
            '<h3 class="card-title h6 mb-2">' + esc(titel) + '</h3>' +

            // Optionale Kurzbeschreibung
            (kurzText
              ? '<p class="card-text small text-secondary mb-2">' + esc(kurzText) + '</p>'
              : '') +

            // Datum, Ort & optional Preis
            '<ul class="list-unstyled small text-muted mb-0 mt-auto">' +
              '<li class="mb-1"><i class="bi bi-calendar3 me-1 text-primary"></i>' + esc(datum) + '</li>' +
              '<li class="' + (preisInfo ? 'mb-1' : '') + '"><i class="bi bi-geo-alt me-1 text-primary"></i>' + esc(ort) + '</li>' +
              (preisInfo
                ? '<li><i class="bi bi-ticket-perforated me-1 text-primary"></i>' + esc(preisInfo) + '</li>'
                : '') +
            '</ul>' +

          '</div>' +

          // Footer mit Aktionen
          '<div class="card-footer d-flex gap-2 justify-content-end">' +
            // Merken-Button
            '<button class="btn btn-outline-secondary btn-sm bookmark-card-btn" ' +
                    'data-event-index="' + index + '" type="button" ' +
                    'title="' + (istGemerkt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen') + '">' +
              '<i class="bi ' + (istGemerkt ? 'bi-bookmark-fill' : 'bi-bookmark') + '"></i>' +
            '</button>' +
            // Optionaler direkter Eventfrog-Link
            (linkUrl
              ? '<a href="' + esc(linkUrl) + '" target="_blank" rel="noopener noreferrer" ' +
                   'class="btn btn-outline-success btn-sm" title="Auf Eventfrog öffnen">' +
                  '<i class="bi bi-box-arrow-up-right"></i>' +
                '</a>'
              : '') +
            // Details & ÖV-Anreise Button
            '<button class="btn btn-primary btn-sm show-detail-btn" ' +
                    'data-event-index="' + index + '" type="button">' +
              '<i class="bi bi-train-front me-1"></i>Details &amp; ÖV-Anreise' +
            '</button>' +
          '</div>' +

        '</div>' +
      '</div>'
    ).hide();

    $container.append($card);
    $card.delay(index * 60).fadeIn(300);
  });

  // Ergebnis-Sektion animiert anzeigen (C17)
  $('#resultsSection').removeClass('d-none').hide().fadeIn(300);

  // -------------------------------------------------------------------------
  // Event Delegation für Buttons & Cards
  // -------------------------------------------------------------------------

  // Details-Button
  $container.off('click.details').on('click.details', '.show-detail-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    showEventDetails(appState.events[idx]);
  });

  // Merken-Button auf Card
  $container.off('click.merken').on('click.merken', '.bookmark-card-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    const evt = appState.events[idx];
    if (!evt) return;
    toggleBookmark(evt);
    const $icon = $(this).find('i');
    const istJetzt = appState.bookmarks.indexOf(String(evt.id)) !== -1;
    $icon.toggleClass('bi-bookmark', !istJetzt).toggleClass('bi-bookmark-fill', istJetzt);
    $(this).attr('title', istJetzt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen');
  });

  // Klick auf die Card
  $container.off('click.card').on('click.card', '.event-card', function (e) {
    if ($(e.target).closest('button, a').length) return;
    const idx = parseInt($(this).data('event-index'), 10);
    showEventDetails(appState.events[idx]);
  });

  // Tastaturbedienung für Cards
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
 * Füllt die Detail-Sektion (#detailSection) und blendet sie per .slideDown(300) ein.
 * Startet gleichzeitig die ÖV-Abfrage per fetchTransportConnections().
 *
 * @param {Object} eventObj
 */
function showEventDetails(eventObj) {
  if (!eventObj) return;

  appState.currentEvent = eventObj;

  $('#detailTitle').html(
    '<i class="bi bi-calendar2-event me-2"></i>' + esc(eventObj.title || 'Event-Details')
  );

  // Event-Bild in der Detailansicht (HTTPS, referrerpolicy="no-referrer" & zweistufiger Proxy-Fallback)
  const cleanImgUrl    = enforceHttpsUrl(eventObj.imageUrl || '');
  const kategorieIcon  = getKategorieIcon(eventObj.category || 'all');
  const $detailImgWrap = $('#detailImageWrap');

  if (cleanImgUrl) {
    $detailImgWrap
      .html(
        '<img id="detailImage" referrerpolicy="no-referrer" ' +
        'src="' + esc(cleanImgUrl) + '" ' +
        'data-original-src="' + esc(cleanImgUrl) + '" ' +
        'alt="' + esc(eventObj.title || 'Event-Bild') + '" ' +
        'class="w-100" style="max-height: 260px; object-fit: cover;" ' +
        'onerror="handleEventImageError(this, \'' + kategorieIcon + '\');">'
      )
      .removeClass('d-none');
  } else {
    $detailImgWrap.empty().addClass('d-none');
  }

  $('#detailDate').text(eventObj.date        || '–');
  $('#detailLocation').text(eventObj.location || '–');
  $('#detailDistance').text(
    typeof eventObj.distance === 'number'
      ? eventObj.distance + ' km Luftlinie'
      : (eventObj.distance || '–')
  );

  // Veranstalter (nur einblenden, wenn vorhanden)
  if (eventObj.organizer) {
    $('#detailOrganizer').text(eventObj.organizer).removeClass('d-none');
    $('#detailOrganizerLabel').removeClass('d-none');
  } else {
    $('#detailOrganizer').text('–').addClass('d-none');
    $('#detailOrganizerLabel').addClass('d-none');
  }

  $('#detailPrice').text(eventObj.price || 'k. A.');
  $('#detailAge').text(
    eventObj.minAge ? 'Ab ' + eventObj.minAge + ' Jahren' : 'Keine Altersbeschränkung'
  );

  // Kurzbeschreibung & Detailbeschreibung (inkl. descriptionAsHTML)
  const $shortDesc = $('#detailShortDescription');
  const cleanFullHtml = eventObj.descriptionHtml ? sanitizeHtml(eventObj.descriptionHtml) : '';

  if (eventObj.shortDescription) {
    $shortDesc.text(eventObj.shortDescription).removeClass('d-none');
  } else {
    $shortDesc.text('').addClass('d-none');
  }

  if (cleanFullHtml) {
    $('#detailDescription').html(cleanFullHtml);
  } else {
    $('#detailDescription').text(
      eventObj.description && eventObj.description !== eventObj.shortDescription
        ? eventObj.description
        : (eventObj.shortDescription ? '' : 'Keine Beschreibung vorhanden.')
    );
  }

  // Direkte Eventfrog- & Vorverkaufs-Links
  let linksHtml = '';
  if (eventObj.url) {
    linksHtml +=
      '<a href="' + esc(eventObj.url) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="btn btn-success btn-sm me-2 mb-1">' +
      '<i class="bi bi-box-arrow-up-right me-1"></i>Auf Eventfrog ansehen</a>';
  }
  if (eventObj.presaleLink && eventObj.presaleLink !== eventObj.url) {
    linksHtml +=
      '<a href="' + esc(eventObj.presaleLink) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="btn btn-outline-primary btn-sm mb-1">' +
      '<i class="bi bi-ticket-perforated me-1"></i>Tickets / Vorverkauf</a>';
  }

  if (linksHtml) {
    $('#detailLinks').html(linksHtml).removeClass('d-none');
    $('#detailLinksLabel').removeClass('d-none');
  } else {
    $('#detailLinks').empty().addClass('d-none');
    $('#detailLinksLabel').addClass('d-none');
  }

  updateBookmarkButton(eventObj.id);

  // Umschalten zur Detail-Sektion mit .slideDown(300) (C17)
  $('#resultsSection').fadeOut(200, function () {
    $(this).addClass('d-none').css('display', '');
    $('#detailSection').removeClass('d-none').hide().slideDown(300);
    $('html, body').animate({ scrollTop: $('#detailSection').offset().top - 80 }, 400);
  });

  // ÖV-Verbindungen abfragen (API 3 – mit genauer Adresse/Ortschaft)
  const vonOrt  = appState.locationLabel || appState.lastQuery || 'Basel';
  const nachOrt = eventObj.transportTarget || eventObj.locationName || eventObj.location || '';

  if (nachOrt && nachOrt !== vonOrt) {
    fetchTransportConnections(vonOrt, nachOrt);
  } else {
    $('#transportList').html(
      '<p class="text-muted mb-0">' +
      '<i class="bi bi-info-circle me-1"></i>' +
      'Start- und Zielort sind identisch oder kein Zielort für ÖV verfügbar.' +
      '</p>'
    );
  }
}


// ===========================================================================
// FUNKTION: fetchTransportConnections – API 3 (transport.opendata.ch) – C6, C7, C8, C18
// ===========================================================================

/**
 * Lädt die nächsten 4 ÖV-Verbindungen und rendert sie als saubere Bootstrap-Tabelle.
 *
 * API: GET https://transport.opendata.ch/v1/connections
 * Parameter: { from: fromLocation, to: toLocation, limit: 4 }
 *
 * @param {string} fromLocation – Startort.
 * @param {string} toLocation   – Zielort.
 */
function fetchTransportConnections(fromLocation, toLocation) {
  const $liste   = $('#transportList');
  const $spinner = $('#transportSpinner');

  $spinner.removeClass('d-none');
  $liste.empty();

  $.ajax({
    url: 'https://transport.opendata.ch/v1/connections',
    method: 'GET',
    dataType: 'json',
    data: {
      from:  fromLocation,
      to:    toLocation,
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
          'Keine ÖV-Verbindungen von «' + esc(fromLocation) + '» nach «' + esc(toLocation) + '» gefunden.' +
          '</p>'
        );
        return;
      }

      // Tabelle aufbauen
      let html =
        '<p class="small text-muted mb-2">' +
        '<i class="bi bi-geo-alt me-1"></i>' + esc(fromLocation) +
        ' <i class="bi bi-arrow-right mx-1"></i> ' + esc(toLocation) +
        '</p>' +
        '<table class="table table-sm table-hover table-striped align-middle mb-0" ' +
        'aria-label="ÖV-Verbindungen">' +
        '<thead class="table-success">' +
        '<tr>' +
          '<th scope="col"><i class="bi bi-clock me-1"></i>Abfahrt</th>' +
          '<th scope="col"><i class="bi bi-clock-history me-1"></i>Ankunft</th>' +
          '<th scope="col"><i class="bi bi-hourglass-split me-1"></i>Dauer</th>' +
          '<th scope="col"><i class="bi bi-arrow-left-right me-1"></i>Umstiege</th>' +
          '<th scope="col"><i class="bi bi-sign-stop me-1"></i>Gleis</th>' +
        '</tr>' +
        '</thead><tbody>';

      verbindungen.forEach(function (conn) {
        const abfahrt  = formatZeit(conn.from && conn.from.departure);
        const ankunft  = formatZeit(conn.to   && conn.to.arrival);
        const dauer    = formatDauer(conn.duration);
        const umstiege = typeof conn.transfers === 'number' ? conn.transfers : '–';
        const gleis    = esc((conn.from && conn.from.platform) || '–');

        html +=
          '<tr>' +
            '<td><strong>' + abfahrt + '</strong></td>' +
            '<td>' + ankunft + '</td>' +
            '<td>' + dauer + '</td>' +
            '<td class="text-center">' + umstiege + '</td>' +
            '<td class="text-center">' + gleis + '</td>' +
          '</tr>';
      });

      html += '</tbody></table>';

      $liste.hide().html(html).fadeIn(300);
    },

    error: function (xhr, status, fehler) {
      console.error('[fetchTransportConnections] Fehler:', status, fehler);
      $liste.html(
        '<p class="text-danger mb-0">' +
        '<i class="bi bi-exclamation-triangle me-1"></i>' +
        'ÖV-Verbindungen konnten nicht geladen werden (HTTP ' + (xhr.status || status) + ').' +
        '</p>'
      );
    },

    complete: function () {
      $spinner.addClass('d-none');
    }
  });
}

function formatZeit(iso) {
  if (!iso) return '–';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return iso;
  }
}

function formatDauer(dauerStr) {
  if (!dauerStr) return '–';
  const m = dauerStr.match(/(\d+)d(\d+):(\d+)/);
  if (m) {
    const h   = parseInt(m[1], 10) * 24 + parseInt(m[2], 10);
    const min = parseInt(m[3], 10);
    return h > 0 ? h + 'h ' + min + 'min' : min + 'min';
  }
  return dauerStr;
}


// ===========================================================================
// FUNKTIONEN: Merkliste (Bookmarks) – C11, C16
// ===========================================================================

/**
 * Schaltet den Merklistenstatus eines Events um (Hinzufügen / Entfernen).
 *
 * @param {Object} eventObj
 */
function toggleBookmark(eventObj) {
  if (!eventObj || eventObj.id === undefined) return;

  const idStr = String(eventObj.id);
  const idx   = appState.bookmarks.indexOf(idStr);

  if (idx === -1) {
    appState.bookmarks.push(idStr);
    showAlert(
      '<i class="bi bi-bookmark-check me-2"></i>«' + esc(eventObj.title || 'Event') +
      '» wurde zur Merkliste hinzugefügt.',
      'success'
    );
  } else {
    appState.bookmarks.splice(idx, 1);
    showAlert(
      '<i class="bi bi-bookmark-x me-2"></i>«' + esc(eventObj.title || 'Event') +
      '» wurde von der Merkliste entfernt.',
      'info'
    );
  }

  saveStateToStorage(appState);
  updateBookmarkBadge();
  updateBookmarkButton(eventObj.id);
}

/**
 * Aktualisiert das Aussehen des Merken-Buttons in der Detail-Sektion.
 *
 * @param {string|number} eventId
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
 * Zeigt die Merkliste in einem responsiven Bootstrap-Modal an.
 */
function showBookmarkModal() {
  $('#bookmarkModal').remove();

  const gemerkte = appState.bookmarks;
  let modalBody  = '';

  if (gemerkte.length === 0) {
    modalBody =
      '<p class="text-muted text-center py-4">' +
      '<i class="bi bi-bookmark-x me-2 fs-4"></i><br>Noch keine Events gemerkt.' +
      '</p>';
  } else {
    modalBody = '<ul class="list-group list-group-flush">';
    gemerkte.forEach(function (id) {
      const gefundenerEvt = appState.events.find(function (e) { return String(e.id) === id; });
      const name  = gefundenerEvt ? esc(gefundenerEvt.title) : 'Event-ID: ' + esc(id);
      const datum = gefundenerEvt ? esc(gefundenerEvt.date)  : '–';
      modalBody +=
        '<li class="list-group-item d-flex justify-content-between align-items-center">' +
          '<div>' +
            '<strong>' + name + '</strong><br>' +
            '<small class="text-muted"><i class="bi bi-calendar3 me-1"></i>' + datum + '</small>' +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger remove-bookmark-btn" ' +
                  'data-id="' + esc(id) + '" title="Von Merkliste entfernen">' +
            '<i class="bi bi-trash3"></i>' +
          '</button>' +
        '</li>';
    });
    modalBody += '</ul>';
  }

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
              ? '<button type="button" id="clearBookmarksBtn" ' +
                'class="btn btn-outline-danger btn-sm">' +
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

  // Einzelnes Event aus Merkliste löschen
  $modal.on('click', '.remove-bookmark-btn', function () {
    const id  = String($(this).data('id'));
    const idx = appState.bookmarks.indexOf(id);
    if (idx !== -1) { appState.bookmarks.splice(idx, 1); }
    saveStateToStorage(appState);
    updateBookmarkBadge();
    bootstrap.Modal.getInstance($modal[0]).hide();
    setTimeout(showBookmarkModal, 350);
  });

  // Gesamte Merkliste leeren
  $modal.on('click', '#clearBookmarksBtn', function () {
    appState.bookmarks = [];
    saveStateToStorage(appState);
    updateBookmarkBadge();
    bootstrap.Modal.getInstance($modal[0]).hide();
    showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
  });

  const bsModal = new bootstrap.Modal($modal[0]);
  bsModal.show();

  $modal[0].addEventListener('hidden.bs.modal', function () {
    $modal.remove();
  });
}
