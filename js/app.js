/**
 * BLBS-Events – app.js
 * Modul-133-Projektarbeit
 *
 * Reine Daten-, API- und Business-Logik-Schicht (ohne direkte DOM-Manipulation).
 * Sämtliche visuelle Darstellung und DOM-Events liegen gekapselt in js/ui.js (window.BLBS_UI).
 *
 * Verwendete APIs:
 *   API 1  – Ortssuche / Autocomplete: https://api3.geo.admin.ch/rest/services/api/SearchServer
 *   API 2a – Events & Locations:       https://api.eventfrog.net/public/v1/events & /locations (via Cloudflare Worker)
 *   API 2b – Fallback:                 https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records (Open Data BS)
 *   API 3  – ÖV-Fahrplan:              https://transport.opendata.ch/v1/connections
 *
 * @version 2.0.0 – UI-Trennung (ui.js), Live-Autocomplete, 1-km-Radius, Auto-Tags & Multi-Sortierung
 */

'use strict';

// ===========================================================================
// SICHERER API-KEY-ZUGRIFF (C14: Sicherheit / Konfiguration)
// ===========================================================================

/**
 * Ermittelt optional den lokalen Eventfrog-API-Key aus js/config.js.
 * Auf GitHub Pages ohne js/config.js wird "" zurückgegeben; der Cloudflare Worker
 * ergänzt dort den Key automatisch serverseitig.
 *
 * @returns {string}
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

let apiKey = getApiKey();
let autocompleteXhr = null;

const WORKER_PROXY_URL = 'https://blbs-event-proxy.mianizzda.workers.dev/?url=';
const STORAGE_KEY      = 'blbsEventsState';
const SMART_TAG_ORDER  = ['Heute', 'Abends', 'Wochenende', 'Gratis'];

// ===========================================================================
// GLOBALER ZUSTAND (State)
// ===========================================================================

/**
 * Bounding-Box für Kanton Basel-Stadt (BS) und Basel-Landschaft (BL).
 * Events ausserhalb dieser Box werden grundsätzlich ausgefiltert.
 */
const BLBS_BBOX = {
  latMin:  47.33,
  latMax:  47.60,
  lngMin:   7.32,
  lngMax:   7.96
};

let appState = {
  lastQuery:        '',
  searchLat:        null,
  searchLng:        null,
  locationLabel:    '',
  radius:           10,
  category:         'all',
  earliestTime:     '',
  sortBy:           'date-asc',
  activeTags:       [],
  lastSearchAt:     null,
  activeDatasource: '',
  events:           [],
  displayedEvents:  [],
  currentEvent:     null,
  bookmarks:        []
};

// ===========================================================================
// DOCUMENT READY & INITIALISIERUNG
// ===========================================================================

$(document).ready(function () {
  initApp();
});

/**
 * Verbindet UI-Callbacks mit der Anwendungslogik und stellt den letzten State wieder her.
 */
function initApp() {
  apiKey = getApiKey();

  const gespeicherterState = loadStateFromStorage();
  if (gespeicherterState) {
    appState = Object.assign(appState, gespeicherterState, {
      events:          [],
      displayedEvents: [],
      currentEvent:    null,
      activeTags:      []
    });
  }

  // Gespeicherte Sucheinstellungen validieren.
  appState.radius = clampRadius(appState.radius);
  appState.earliestTime = normalizeStartTime(appState.earliestTime);
  if (!appState.sortBy) {
    appState.sortBy = 'date-asc';
  }

  BLBS_UI.init({
    onSearchSubmit:          handleSearchSubmit,
    onAutocompleteQuery:     fetchAutocompleteLocations,
    onAutocompleteSelect:    handleAutocompleteSelect,
    onRadiusChange:          handleRadiusChange,
    onTagToggle:             handleTagToggle,
    onResetTags:             handleResetTags,
    onSortChange:            handleSortChange,
    onSelectEvent:           handleSelectEvent,
    onToggleBookmarkEvent:   handleToggleBookmarkByIndex,
    onToggleCurrentBookmark: handleToggleCurrentBookmark,
    onOpenBookmarks:         handleOpenBookmarks,
    onRemoveBookmark:        handleRemoveBookmark,
    onClearBookmarks:        handleClearBookmarks
  });

  BLBS_UI.setFormValues({
    query:    appState.lastQuery,
    radius:   appState.radius,
    category: appState.category,
    earliestTime: appState.earliestTime,
    sortBy:   appState.sortBy
  });
  BLBS_UI.updateBookmarkBadge(appState.bookmarks.length);
  $(document).on('blbs:openMapEvent', function (_, event) {
    const hasSearchLocation = Number.isFinite(appState.searchLat) && Number.isFinite(appState.searchLng);
    const distanceKm = hasSearchLocation
      ? calculateDistance(appState.searchLat, appState.searchLng, event.lat, event.lng) : null;
    bootstrap.Tab.getOrCreateInstance(document.getElementById('eventsTab')).show();
    showSelectedEvent({ ...event, distanceKm, distance: distanceKm });
  });

  console.log(
    '[BLBS-Events] Initialisiert. Lokaler API-Key:',
    apiKey ? 'Vorhanden (wird optional mitgesendet)' : 'Nicht vorhanden (Cloudflare Worker ergänzt Key serverseitig)'
  );

  // Letzte Suche automatisch wiederholen
  if (appState.lastQuery && appState.searchLat && appState.searchLng) {
    console.log('[BLBS-Events] Letzte Suche wird automatisch wiederholt:', appState.lastQuery);
    fetchEvents(appState.searchLat, appState.searchLng, appState.radius, appState.category);
  }
}

// ===========================================================================
// STATE-PERSISTENZ (localStorage)
// ===========================================================================

function saveStateToStorage(state) {
  try {
    const zuSpeichern = Object.assign({}, state, {
      events:          [],
      displayedEvents: [],
      currentEvent:    null
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(zuSpeichern));
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', err);
  }
}

function loadStateFromStorage() {
  try {
    const roh = localStorage.getItem(STORAGE_KEY);
    return roh ? JSON.parse(roh) : null;
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', err);
    return null;
  }
}

function clampRadius(val) {
  const n = parseInt(val, 10);
  if (isNaN(n)) return 10;
  return Math.min(50, Math.max(1, n));
}

// ===========================================================================
// UI-CALLBACK-HANDLER (Trennung UI <-> Logik)
// ===========================================================================

function updateSearchOptions({ radius, category, earliestTime }) {
  appState.radius     = clampRadius(radius);
  appState.category   = category || 'all';
  appState.earliestTime = normalizeStartTime(earliestTime);
}

function handleSearchSubmit(query, options) {
  apiKey = getApiKey();
  updateSearchOptions(options);
  appState.lastQuery  = query;
  appState.activeTags = [];

  BLBS_UI.resetViews();
  searchLocation(query);
}

function handleAutocompleteSelect(suggestion, options) {
  if (!suggestion || isNaN(suggestion.lat) || isNaN(suggestion.lon)) return;

  apiKey = getApiKey();
  updateSearchOptions(options);

  appState.lastQuery     = suggestion.label;
  appState.locationLabel = suggestion.label;
  appState.searchLat     = suggestion.lat;
  appState.searchLng     = suggestion.lon;
  appState.activeTags    = [];
  appState.lastSearchAt  = new Date().toISOString();

  saveStateToStorage(appState);
  BLBS_UI.resetViews();

  console.log('[Autocomplete] Direktauswahl:', suggestion.label, '→ lat:', suggestion.lat, 'lon:', suggestion.lon);
  fetchEvents(suggestion.lat, suggestion.lon, appState.radius, appState.category);
}

function handleRadiusChange(newRadius) {
  const r = clampRadius(newRadius);
  appState.radius = r;
  saveStateToStorage(appState);

  if (appState.searchLat !== null && appState.searchLng !== null) {
    BLBS_UI.hideAlert();
    fetchEvents(appState.searchLat, appState.searchLng, appState.radius, appState.category);
  }
}

function handleTagToggle(tag) {
  const targetLower = String(tag || '').toLowerCase();
  const idx = appState.activeTags.findIndex(function (t) {
    return t.toLowerCase() === targetLower;
  });

  if (idx === -1) {
    appState.activeTags.push(tag);
  } else {
    appState.activeTags.splice(idx, 1);
  }

  applyFiltersAndSort();
}

function handleResetTags() {
  appState.activeTags = [];
  applyFiltersAndSort();
}

function handleSortChange(sortKey) {
  appState.sortBy = sortKey || 'date-asc';
  saveStateToStorage(appState);
  applyFiltersAndSort();
}

function handleSelectEvent(displayedIndex) {
  const evt = appState.displayedEvents[displayedIndex];
  if (evt) showSelectedEvent(evt);
}

function showSelectedEvent(evt) {
  appState.currentEvent = evt;
  const isBookmarked    = appState.bookmarks.indexOf(String(evt.id)) !== -1;

  BLBS_UI.showEventDetails(evt, isBookmarked);

  const vonOrt  = appState.locationLabel || appState.lastQuery || 'Basel';
  const nachOrt = evt.transportTarget || evt.locationName || evt.location || '';

  if (nachOrt && nachOrt !== vonOrt) {
    fetchTransportConnections(vonOrt, nachOrt);
  } else {
    BLBS_UI.renderTransportMessage(
      '<i class="bi bi-info-circle me-1"></i>Start- und Zielort sind identisch oder kein Zielort für ÖV verfügbar.'
    );
  }
}

function handleToggleBookmarkByIndex(displayedIndex) {
  const evt = appState.displayedEvents[displayedIndex];
  if (!evt) return;
  const istJetzt = toggleBookmarkState(evt);
  BLBS_UI.updateCardBookmarkState(displayedIndex, istJetzt);
}

function handleToggleCurrentBookmark() {
  if (!appState.currentEvent) return;
  const istJetzt = toggleBookmarkState(appState.currentEvent);
  BLBS_UI.updateBookmarkButton(istJetzt);
}

function handleOpenBookmarks() {
  const items = appState.bookmarks.map(function (id) {
    const found = appState.events.find(function (e) { return String(e.id) === id; });
    return {
      id:    id,
      title: found ? found.title : 'Event-ID: ' + id,
      date:  found ? found.date  : '–'
    };
  });
  BLBS_UI.showBookmarkModal(items);
}

function handleRemoveBookmark(id) {
  const idx = appState.bookmarks.indexOf(String(id));
  if (idx !== -1) {
    appState.bookmarks.splice(idx, 1);
    saveStateToStorage(appState);
    BLBS_UI.updateBookmarkBadge(appState.bookmarks.length);
    if (appState.currentEvent && String(appState.currentEvent.id) === String(id)) {
      BLBS_UI.updateBookmarkButton(false);
    }
    applyFiltersAndSort();
  }
  setTimeout(handleOpenBookmarks, 320);
}

function handleClearBookmarks() {
  appState.bookmarks = [];
  saveStateToStorage(appState);
  BLBS_UI.updateBookmarkBadge(0);
  BLBS_UI.updateBookmarkButton(false);
  applyFiltersAndSort();
  BLBS_UI.showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
}

function toggleBookmarkState(eventObj) {
  const idStr = String(eventObj.id);
  const idx   = appState.bookmarks.indexOf(idStr);
  let added   = false;

  if (idx === -1) {
    appState.bookmarks.push(idStr);
    added = true;
    BLBS_UI.showAlert(
      '<i class="bi bi-bookmark-check me-2"></i>«' + BLBS_UI.esc(eventObj.title || 'Event') +
      '» wurde zur Merkliste hinzugefügt.',
      'success'
    );
  } else {
    appState.bookmarks.splice(idx, 1);
    BLBS_UI.showAlert(
      '<i class="bi bi-bookmark-x me-2"></i>«' + BLBS_UI.esc(eventObj.title || 'Event') +
      '» wurde von der Merkliste entfernt.',
      'info'
    );
  }

  saveStateToStorage(appState);
  BLBS_UI.updateBookmarkBadge(appState.bookmarks.length);
  return added;
}

// ===========================================================================
// DATEN- & FORMATIERUNGS-HELFER (ohne DOM-Zugriff)
// ===========================================================================

function stripHtmlTags(rawText) {
  return String(rawText || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getI18n(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') {
    return String(val.de || val.en || val.fr || val.it || Object.values(val)[0] || '').trim();
  }
  return String(val).trim();
}

function enforceHttpsUrl(rawUrl) {
  return rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';
}

function normalizeEventUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return 'https://eventfrog.ch' + s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function parseTimestampMs(isoOrDate) {
  if (!isoOrDate) return null;
  const ms = Date.parse(String(isoOrDate));
  return Number.isFinite(ms) ? ms : null;
}

function normalizeStartTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '';
}

function eventTimeZone(value) {
  // Zeitstempel mit Offset auf Schweizer Ortszeit umrechnen. Ohne Offset
  // gibt die Quelle bereits die lokale Uhrzeit an.
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? { timeZone: 'Europe/Zurich' } : {};
}

function readEventStartTime(rawStart, timestamp) {
  const match = String(rawStart).match(/[T ](\d{2}:\d{2})/i);
  if (!match || timestamp === null) return '';
  const zone = eventTimeZone(rawStart);
  if (!zone.timeZone) return normalizeStartTime(match[1]);
  return new Date(timestamp).toLocaleTimeString('de-CH', {
    ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
}

function formatDatum(isoString) {
  if (!isoString) return '–';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
      return d.toLocaleDateString('de-CH', { timeZone: 'UTC' });
    }
    return d.toLocaleString('de-CH', {
      ...eventTimeZone(isoString),
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
  } catch (e) {
    return String(isoString);
  }
}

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

    const sameDay = start.toLocaleDateString('de-CH', eventTimeZone(beginIso)) ===
                    end.toLocaleDateString('de-CH', eventTimeZone(endIso));
    const endTime = readEventStartTime(endIso, end.getTime());

    if (sameDay && endTime) {
      return formatDatum(beginIso) + ' – ' + endTime + ' Uhr';
    }

    return formatDatum(beginIso) + ' bis ' + formatDatum(endIso);
  } catch (e) {
    return formatDatum(beginIso);
  }
}

/**
 * Parst einen Preis in eine sortierbare Zahl (0 = gratis, Betrag = Zahl, null = unbekannt).
 *
 * @param {*} raw
 * @param {boolean} [isFreeFlag=false]
 * @returns {number|null}
 */
function parseNumericPrice(raw, isFreeFlag) {
  if (isFreeFlag === true) return 0;
  if (raw === undefined || raw === null || raw === '') return null;

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw === 'object') {
    const objNum = raw.amount ?? raw.value ?? raw.price;
    if (objNum !== undefined && objNum !== null && Number.isFinite(Number(objNum))) {
      return Number(objNum);
    }
    raw = getI18n(raw);
  }

  const str = String(raw).trim();
  if (!str || /^k\.?\s*a\.?$/i.test(str)) return null;
  if (/gratis|kostenlos|frei(er)?\s*eintritt|free/i.test(str)) return 0;

  const match = str.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const parsed = parseFloat(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function formatEventfrogPrice(evt, priceNumeric) {
  if (!evt) return 'k. A.';
  if (priceNumeric === 0) return 'Kostenlos';

  const raw = evt.lowestTicketPrice !== undefined && evt.lowestTicketPrice !== null
    ? evt.lowestTicketPrice
    : (evt.price ?? evt.preis ?? evt.ticketPrice);

  if (raw === undefined || raw === null || raw === '') return 'k. A.';

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return 'ab CHF ' + raw.toFixed(2);
  }

  if (typeof raw === 'object') {
    const numVal = raw.amount ?? raw.value ?? raw.price;
    const curr   = raw.currency || 'CHF';
    if (numVal !== undefined && numVal !== null && Number.isFinite(Number(numVal))) {
      const n = Number(numVal);
      return n === 0 ? 'Kostenlos' : 'ab ' + curr + ' ' + n.toFixed(2);
    }
    return getI18n(raw) || 'k. A.';
  }

  return String(raw).trim() || 'k. A.';
}

/**
 * Extrahiert mehrsprachige Event-Tags aus Eventfrog-Feldern
 * (categories, rubrics, tags, genre, category, rubric).
 *
 * @param {Object} evt
 * @returns {Array<string>}
 */
function extractEventfrogTags(evt) {
  const tags = [];
  const quellen = [evt.categories, evt.rubrics, evt.tags, evt.genre, evt.category, evt.rubric];

  function addTagText(txt) {
    const clean = String(txt || '').trim();
    if (clean && clean.length <= 40) {
      tags.push(clean);
    }
  }

  function resolveEntry(entry) {
    if (!entry) return;
    if (Array.isArray(entry)) {
      entry.forEach(resolveEntry);
      return;
    }
    if (typeof entry === 'string') {
      entry.split(',').forEach(addTagText);
      return;
    }
    if (typeof entry === 'object') {
      const resolved =
        entry.de ||
        entry.en ||
        (entry.name && (entry.name.de || entry.name.en || entry.name)) ||
        (entry.title && (entry.title.de || entry.title.en || entry.title)) ||
        getI18n(entry.label) ||
        getI18n(entry);
      if (typeof resolved === 'string') {
        addTagText(resolved);
      }
    }
  }

  quellen.forEach(resolveEntry);
  return tags;
}

/**
 * Ergänzt smarte Auto-Tags ("Gratis", "Heute", "Wochenende", "Abends") und dedupliziert.
 *
 * @param {Array<string>} baseTags
 * @param {{beginTimestamp: number|null, endTimestamp: number|null, priceNumeric: number|null, priceText: string}} meta
 * @returns {Array<string>}
 */
function buildUnifiedTags(baseTags, meta) {
  const seen   = new Set();
  const result = [];

  function pushUnique(tagName) {
    const clean = String(tagName || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  (baseTags || []).forEach(pushUnique);

  // Auto-Tag 1: Gratis
  if (meta.priceNumeric === 0 || /gratis|kostenlos|frei(er)?\s*eintritt/i.test(meta.priceText || '')) {
    pushUnique('Gratis');
  }

  if (meta.beginTimestamp !== null) {
    const start = new Date(meta.beginTimestamp);
    const end   = meta.endTimestamp !== null ? new Date(meta.endTimestamp) : start;
    const now   = new Date();

    // Auto-Tag 2: Heute (beginnt heute oder läuft heute)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const todayEnd   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    if (start.getTime() <= todayEnd && end.getTime() >= todayStart) {
      pushUnique('Heute');
    }

    // Auto-Tag 3: Wochenende (Freitag ab 17:00 Uhr bis Sonntag)
    const startDay  = start.getDay(); // 0 = So, 5 = Fr, 6 = Sa
    const startHour = start.getHours();
    const startsOnWeekend = startDay === 6 || startDay === 0 || (startDay === 5 && startHour >= 17);
    if (startsOnWeekend) {
      pushUnique('Wochenende');
    }

    // Auto-Tag 4: Abends (Startzeit ab 18:00 Uhr)
    if (startHour >= 18) {
      pushUnique('Abends');
    }
  }

  return result;
}

// ===========================================================================
// API 1: SWISS GEOADMIN – AUTOCOMPLETE & ORTSSUCHE
// ===========================================================================

/**
 * Prüft, ob ein Kanton-Code BL oder BS ist (case-insensitive).
 *
 * @param {string} kanton
 * @returns {boolean}
 */
function isBlBsKanton(kanton) {
  const k = String(kanton || '').trim().toUpperCase();
  return k === 'BL' || k === 'BS';
}

/**
 * Prüft, ob Koordinaten innerhalb der BL/BS-Bounding-Box liegen.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {boolean}
 */
function isInsideBlBsBbox(lat, lng) {
  return (
    typeof lat === 'number' && Number.isFinite(lat) &&
    typeof lng === 'number' && Number.isFinite(lng) &&
    lat >= BLBS_BBOX.latMin && lat <= BLBS_BBOX.latMax &&
    lng >= BLBS_BBOX.lngMin && lng <= BLBS_BBOX.lngMax
  );
}

/**
 * Parst ein GeoAdmin-SearchServer-Ergebnis in ein sauberes Vorschlagsobjekt.
 * Gibt null zurück, wenn der Ort nicht in BL oder BS liegt.
 *
 * @param {Object} res
 * @returns {Object|null}
 */
function parseGeoAdminLocation(res) {
  if (!res || !res.attrs) return null;
  const attrs = res.attrs;
  const lat   = parseFloat(attrs.lat);
  const lon   = parseFloat(attrs.lon);
  if (isNaN(lat) || isNaN(lon)) return null;

  const cleanLabel  = stripHtmlTags(attrs.label || attrs.detail || '');
  const kantonMatch = cleanLabel.match(/\(([A-Z]{2})\)/);
  const plzMatch    = cleanLabel.match(/\b(\d{4})\b/);
  const kanton      = kantonMatch ? kantonMatch[1] : '';

  // Nur BL und BS zulassen
  if (!isBlBsKanton(kanton)) return null;

  return {
    label:  cleanLabel,
    plz:    plzMatch ? plzMatch[1] : '',
    kanton: kanton,
    origin: attrs.origin || '',
    lat:    lat,
    lon:    lon
  };
}

/**
 * Asynchrones Live-Autocomplete gegen api3.geo.admin.ch (origins=gg25,zipcode&limit=8),
 * priorisiert Treffer aus Baselland (BL) und Basel-Stadt (BS) ganz oben.
 *
 * @param {string} query
 */
function fetchAutocompleteLocations(query) {
  if (autocompleteXhr && autocompleteXhr.readyState !== 4) {
    autocompleteXhr.abort();
  }

  autocompleteXhr = $.ajax({
    url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
    method: 'GET',
    dataType: 'json',
    data: {
      searchText: query,
      type:       'locations',
      origins:    'gg25,zipcode',
      limit:      8
    },
    success: function (antwort) {
      const results = (antwort && antwort.results) || [];
      const parsed  = results.map(parseGeoAdminLocation).filter(Boolean);

      // Treffer aus BL und BS priorisieren (stabile Sortierung)
      parsed.sort(function (a, b) {
        const aPrio = (a.kanton === 'BL' || a.kanton === 'BS') ? 0 : 1;
        const bPrio = (b.kanton === 'BL' || b.kanton === 'BS') ? 0 : 1;
        return aPrio - bPrio;
      });

      BLBS_UI.renderAutocompleteSuggestions(parsed);
    },
    error: function (xhr, status) {
      if (status !== 'abort') {
        console.warn('[Autocomplete] GeoAdmin-Abfrage fehlgeschlagen:', status);
        BLBS_UI.closeAutocomplete();
      }
    }
  });
}

/**
 * Fallback-Ortssuche beim Absenden des Suchformulars ohne Klick im Autocomplete.
 *
 * @param {string} query
 */
function searchLocation(query) {
  BLBS_UI.hideAlert();

  $.ajax({
    url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
    method: 'GET',
    dataType: 'json',
    data: {
      searchText: query,
      type:       'locations',
      origins:    'gg25,zipcode',
      limit:      8
    },
    beforeSend: function () {
      BLBS_UI.showLoading(true);
    },
    success: function (antwort) {
      const results = (antwort && antwort.results) || [];
      const parsed  = results.map(parseGeoAdminLocation).filter(Boolean);

      if (parsed.length === 0) {
        BLBS_UI.showLoading(false);
        BLBS_UI.showAlert(
          '<i class="bi bi-geo-alt me-2"></i>' +
          'Ort «' + BLBS_UI.esc(query) + '» liegt nicht in Kanton Basel-Stadt (BS) oder Basel-Landschaft (BL). ' +
          'Bitte wähle einen Ort im Kanton Basel-Stadt (BS) oder Basel-Landschaft (BL).',
          'warning'
        );
        return;
      }

      // BL/BS-Treffer werden durch parseGeoAdminLocation bereits priorisiert/gefiltert;
      // stabiler Tie-Breaker nach Kantonsreihenfolge
      parsed.sort(function (a, b) {
        const aPrio = (a.kanton === 'BL' || a.kanton === 'BS') ? 0 : 1;
        const bPrio = (b.kanton === 'BL' || b.kanton === 'BS') ? 0 : 1;
        return aPrio - bPrio;
      });

      const best = parsed[0];
      appState.searchLat     = best.lat;
      appState.searchLng     = best.lon;
      appState.locationLabel = best.label;
      appState.lastSearchAt  = new Date().toISOString();

      console.log('[searchLocation] Ort gefunden:', best.label, '→ lat:', best.lat, 'lon:', best.lon);
      fetchEvents(best.lat, best.lon, appState.radius, appState.category);
    },
    error: function (xhr, status, fehler) {
      console.error('[searchLocation] Fehler:', status, fehler);
      BLBS_UI.showLoading(false);
      BLBS_UI.showAlert(
        '<i class="bi bi-exclamation-triangle me-2"></i>' +
        'Fehler bei der Ortssuche (' + (xhr.status || status) + '). Bitte Internetverbindung prüfen.',
        'danger'
      );
    }
  });
}

// ===========================================================================
// API 2: EVENTFROG (VIA CLOUDFLARE WORKER) & FALLBACK OPEN DATA BS
// ===========================================================================

function fetchEvents(lat, lng, radius, category) {
  apiKey = getApiKey();
  fetchEventfrog(lat, lng, radius, category);
}

function loadRegionalEvents() {
  const region = [47.47, 7.64, 32, 'all'];
  return Promise.all([
    new Promise(resolve => fetchEventfrog(...region, resolve)),
    new Promise(resolve => fetchOpenDataBS(...region, resolve))
  ]);
}

async function loadRemainingEventPages(first, itemsKey, totalKey, requestPage) {
  const items = Array.isArray(first?.[itemsKey]) ? [...first[itemsKey]] : [];
  const total = Number(first?.[totalKey]);
  for (let page = 2; items.length < total; page++) {
    try {
      const response = await requestPage(page);
      if (!Array.isArray(response?.[itemsKey]) || !response[itemsKey].length) {
        return { items, incomplete: true };
      }
      items.push(...response[itemsKey]);
    } catch (error) {
      return { items, incomplete: true };
    }
  }
  return { items, incomplete: !Array.isArray(first?.[itemsKey]) };
}

/**
 * Lädt Location-Details (/public/v1/locations) als Batch-Request (max. 100 IDs pro Aufruf)
 * über den Cloudflare Worker Proxy und liefert eine Lookup-Map (locationsById).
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
      url: WORKER_PROXY_URL + encodeURIComponent(locationsUrl),
      method: 'GET',
      dataType: 'json',
      timeout: 15000,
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
      ajaxOpts.headers = { 'Authorization': 'Bearer ' + apiKey };
    }

    $.ajax(ajaxOpts);
  });
}

function fetchEventfrog(lat, lng, radius, category, regionalDone) {
  const today     = new Date().toISOString().split('T')[0];
  const pageSize = regionalDone ? 1000 : 100;
  const targetUrl = 'https://api.eventfrog.net/public/v1/events?lat=' + lat + '&lng=' + lng + '&r=' + radius + '&perPage=' + pageSize + '&from=' + today;

  console.log('[fetchEvents] Rufe Eventfrog-API via Cloudflare Worker Proxy ab:', targetUrl);

  let wirdWeiterGeladen = false;
  let regionalIncomplete = false;

  function verarbeiteEventfrogEvents(rohdaten, locationsById) {
    const gemappt = rohdaten.map(function (evt, i) {
      const eventTitle = (evt.title && (evt.title.de || evt.title.en)) ||
                         getI18n(evt.title) ||
                         getI18n(evt.name) ||
                         getI18n(evt.bezeichnung) ||
                         'Unbekannter Event';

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

      let rawLat = NaN;
      let rawLng = NaN;

      if (matchedLoc && matchedLoc.lat !== null && matchedLoc.lng !== null) {
        rawLat = matchedLoc.lat;
        rawLng = matchedLoc.lng;
      } else {
        rawLat = parseFloat(evt.lat ?? (evt.location && evt.location.lat) ?? evt.latitude ?? 0);
        rawLng = parseFloat(evt.lng ?? (evt.location && evt.location.lng) ?? evt.longitude ?? 0);
      }

      const hasOwnCoords = !isNaN(rawLat) && !isNaN(rawLng) && (rawLat !== 0 || rawLng !== 0);

      let eventLat    = rawLat;
      let eventLng    = rawLng;
      let distanzWert = null;
      let distanceKm  = null;

      if (hasOwnCoords) {
        distanceKm  = calculateDistance(lat, lng, eventLat, eventLng);
        distanzWert = distanceKm;
      } else {
        eventLat    = lat;
        eventLng    = lng;
        distanceKm  = null;
        distanzWert = 'Im Umkreis (< ' + radius + ' km)';
      }

      const locAlias = getI18n(evt.locationAlias);
      let ort             = '–';
      let ortName         = '';
      let venueName       = '';
      let transportTarget = '';

      if (matchedLoc) {
        const locName   = matchedLoc.name || locAlias;
        const zipCity   = [matchedLoc.zip, matchedLoc.city].filter(Boolean).join(' ');
        ort             = [locName, matchedLoc.street, zipCity].filter(Boolean).join(', ') || '–';
        ortName         = locName || zipCity || ort;
        venueName       = matchedLoc.name || locAlias || zipCity || '';
        transportTarget = [matchedLoc.street, zipCity].filter(Boolean).join(', ') ||
                          [locName, zipCity].filter(Boolean).join(', ') ||
                          ortName;
      } else if (typeof evt.location === 'string') {
        ort             = evt.location.trim();
        ortName         = ort;
        venueName       = ort;
        transportTarget = ort;
      } else if (evt.location && typeof evt.location === 'object') {
        const locObjName = getI18n(evt.location.name);
        const locCity    = getI18n(evt.location.city);
        const locZip     = String(evt.location.zip || evt.location.postalCode || '').trim();
        const locStreet  = getI18n(evt.location.address || evt.location.street);
        const zipCity    = [locZip, locCity].filter(Boolean).join(' ');

        ortName         = locAlias || locObjName || zipCity || '';
        ort             = [locObjName || locAlias, locStreet, zipCity].filter(Boolean).join(', ') || '–';
        venueName       = locObjName || locAlias || locCity || '';
        transportTarget = [locStreet, zipCity].filter(Boolean).join(', ') || [ortName, zipCity].filter(Boolean).join(', ') || ort;
      } else if (locAlias) {
        ort             = locAlias;
        ortName         = locAlias;
        venueName       = locAlias;
        transportTarget = locAlias;
      } else if (evt.locationName) {
        ort             = getI18n(evt.locationName);
        ortName         = ort;
        venueName       = ort;
        transportTarget = ort;
      } else if (evt.ort) {
        ort             = getI18n(evt.ort);
        ortName         = ort;
        venueName       = ort;
        transportTarget = ort;
      }

      const rawBegin       = evt.begin || evt.startDate || evt.datum || evt.date_start || '';
      const rawEnd         = evt.end   || evt.endDate   || '';
      const beginTimestamp = parseTimestampMs(rawBegin);
      const endTimestamp   = parseTimestampMs(rawEnd);

      const rawPriceInput = evt.lowestTicketPrice !== undefined && evt.lowestTicketPrice !== null
        ? evt.lowestTicketPrice
        : (evt.price ?? evt.preis ?? evt.ticketPrice);
      const priceNumeric = parseNumericPrice(rawPriceInput, evt.isFree === true);
      const preis        = formatEventfrogPrice(evt, priceNumeric);

      const organizer = getI18n(evt.organizerName) ||
                        (evt.organizer && getI18n(evt.organizer.name)) ||
                        getI18n(evt.veranstalter) ||
                        '';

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

      const rawUrl = (evt.emblemToShow && evt.emblemToShow.url) ||
                     evt.imageUrl ||
                     (evt.image && (typeof evt.image === 'string' ? evt.image : evt.image.url)) ||
                     (Array.isArray(evt.images) && evt.images.length > 0 && (typeof evt.images[0] === 'string' ? evt.images[0] : evt.images[0].url)) ||
                     evt.bild ||
                     '';
      const cleanImgUrl = rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';

      const eventUrl    = normalizeEventUrl(getI18n(evt.url) || evt.eventUrl || '');
      const presaleLink = normalizeEventUrl(getI18n(evt.presaleLink) || evt.ticketUrl || '');

      const isCancelled = evt.cancelled === true || evt.status === 'cancelled' || evt.isCancelled === true;

      const rawTags   = extractEventfrogTags(evt);
      const tags      = buildUnifiedTags(rawTags, {
        beginTimestamp: beginTimestamp,
        endTimestamp:   endTimestamp,
        priceNumeric:   priceNumeric,
        priceText:      preis
      });

      const rawKatText = rawTags.join(' ') + ' ' + eventTitle + ' ' + shortDesc;

      return {
        id:               evt.id || evt.eventId || ('ef-' + i),
        title:            eventTitle,
        date:             formatDatumBereich(rawBegin, rawEnd),
        beginTimestamp:   beginTimestamp,
        startTime:        readEventStartTime(rawBegin, beginTimestamp),
        location:         ort,
        locationName:     ortName || ort,
        venueName:        venueName || ortName || ort,
        transportTarget:  transportTarget || ortName || ort,
        lat:              eventLat,
        lng:              eventLng,
        category:         mappeKategorie(rawKatText),
        tags:             tags,
        price:            preis,
        priceNumeric:     priceNumeric,
        organizer:        organizer,
        minAge:           evt.minAge || evt.mindestalter || null,
        shortDescription: shortDesc,
        descriptionHtml:  descHtml,
        description:      descText,
        imageUrl:         cleanImgUrl,
        url:              eventUrl,
        presaleLink:      presaleLink,
        distance:         distanzWert,
        distanceKm:       distanceKm,
        hasOwnCoords:     hasOwnCoords,
        cancelled:        isCancelled
      };
    });

    const verarbeitet = gemappt.filter(function (evt) {
      if (evt.cancelled) return false;
      if (regionalDone) return evt.hasOwnCoords;

      const passtKat = category === 'all' || evt.category === category;
      if (!passtKat) return false;

      // Bounding-Box BL/BS: Events ausserhalb der Region herausfiltern
      if (evt.hasOwnCoords && evt.distanceKm !== null) {
        if (!isInsideBlBsBbox(evt.lat, evt.lng)) return false;
        return evt.distanceKm <= radius * 1.25;
      }
      return true;
    });

    if (regionalDone) {
      regionalDone({ events: verarbeitet, source: 'Eventfrog', failed: regionalIncomplete });
      return;
    }
    if (verarbeitet.length === 0) {
      console.info('[fetchEventfrog] Keine Events nach Filter. Versuche Fallback auf Open Data BS...');
      fetchOpenDataBS(lat, lng, radius, category);
      return;
    }

    onEventsLoaded(verarbeitet, 'eventfrog');
  }

  const ajaxOptions = {
    url: WORKER_PROXY_URL + encodeURIComponent(targetUrl),
    method: 'GET',
    dataType: 'json',
    timeout: 15000,
    beforeSend: function () {
      if (regionalDone) return;
      BLBS_UI.showLoading(true);
      BLBS_UI.hideAlert();
    },
    success: async function (response) {
      let rohdaten = response && response.events ? response.events : [];
      if (regionalDone) {
        const batch = await loadRemainingEventPages(response, 'events', 'totalNumberOfResources',
          page => $.ajax({
            url: WORKER_PROXY_URL + encodeURIComponent(targetUrl + '&page=' + page),
            dataType: 'json', timeout: 15000, headers: ajaxOptions.headers
          }));
        rohdaten = batch.items;
        regionalIncomplete = batch.incomplete;
        if (!rohdaten.length) {
          regionalDone({ events: [], source: 'Eventfrog', failed: regionalIncomplete });
          return;
        }
      }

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
    error: function (xhr, status, fehler) {
      if (regionalDone) {
        regionalDone({ events: [], source: 'Eventfrog', failed: true });
        return;
      }
      console.info(
        '[fetchEventfrog] Anfrage fehlgeschlagen (HTTP ' + (xhr.status || status) + ': ' + fehler + '). ' +
        'Wechsle automatisch zu Open Data Basel-Stadt (Fallback)...'
      );
      wirdWeiterGeladen = true;
      BLBS_UI.showAlert(
        '<i class="bi bi-info-circle me-2"></i>' +
        'Eventfrog-API nicht erreichbar (HTTP ' + (xhr.status || status) + '). ' +
        'Automatisch umgeschaltet auf <strong>Open Data Basel-Stadt</strong>.',
        'info'
      );
      fetchOpenDataBS(lat, lng, radius, category);
    },
    complete: function () {
      if (!regionalDone && !wirdWeiterGeladen) {
        BLBS_UI.showLoading(false);
      }
    }
  };

  if (apiKey) {
    ajaxOptions.headers = { 'Authorization': 'Bearer ' + apiKey };
  }

  $.ajax(ajaxOptions);
}

/**
 * Pfad B: Open Data Basel-Stadt Fallback (Dataset 100074) mit einheitlichen Sortierfeldern & Auto-Tags.
 */
function fetchOpenDataBS(searchLat, searchLng, radius, category, regionalDone) {
  console.log('[fetchEvents] Rufe Open Data Basel-Stadt ab (https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records)...');

  const primaryUrl   = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records';
  const secondaryUrl = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100073/records';
  const params = { limit: 100 };
  if (regionalDone) {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
    params.where = "datum_von >= date'" + today + "' OR datum_bis >= date'" + today + "'";
    params.order_by = 'tag_datum, termin_key';
  }

  function ladeDataset(apiUrl, istZweiterVersuch) {
    $.ajax({
      url: apiUrl,
      method: 'GET',
      dataType: 'json',
      timeout: 15000,
      data: params,
      beforeSend: function () {
        if (!regionalDone) BLBS_UI.showLoading(true);
      },
      success: async function (antwort) {
        let rohdaten = (antwort && antwort.results) || [];
        let regionalIncomplete = false;
        if (regionalDone) {
          const batch = await loadRemainingEventPages(antwort, 'results', 'total_count', page => $.ajax({
            url: apiUrl, dataType: 'json', timeout: 15000, data: { ...params, offset: (page - 1) * params.limit }
          }));
          rohdaten = batch.items;
          regionalIncomplete = batch.incomplete;
          // Für die Kartenübersicht ist nur 100074 ein Veranstaltungsdatensatz.
          istZweiterVersuch = true;
        }

        if (rohdaten.length > 0) {
          console.log('[fetchOpenDataBS] Echter Datensatz von ' + apiUrl + ' zur Strukturkontrolle:', rohdaten[0]);
        }

        if (rohdaten.length === 0 && !istZweiterVersuch) {
          console.warn('[fetchOpenDataBS] Keine Datensätze in 100074, versuche 100073...');
          ladeDataset(secondaryUrl, true);
          return;
        }

        if (rohdaten.length === 0) {
          if (regionalDone) {
            regionalDone({ events: [], source: 'Open Data Basel-Stadt', failed: regionalIncomplete });
            return;
          }
          BLBS_UI.showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events in der Open Data BS-Datenbank gefunden.',
            'warning'
          );
          return;
        }

        const gemappt = [];

        rohdaten.forEach(function (eintrag, i) {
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

          if (!eventLat || !eventLng || isNaN(eventLat) || isNaN(eventLng) || (eventLat === 0 && eventLng === 0)) {
            return;
          }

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

          const rawBegin = eintrag.datum_von ||
                           eintrag.tag_datum ||
                           eintrag.datum ||
                           eintrag.beginn ||
                           eintrag.datum_start ||
                           eintrag.start_datum ||
                           '';
          const rawEnd = eintrag.datum_bis || '';

          let datumText = '–';
          if (eintrag.datum_von && eintrag.datum_bis && eintrag.datum_von !== eintrag.datum_bis) {
            datumText = formatDatum(eintrag.datum_von) + ' bis ' + formatDatum(eintrag.datum_bis);
          } else {
            datumText = formatDatum(rawBegin);
          }

          const beginTimestamp = parseTimestampMs(rawBegin);
          const endTimestamp   = parseTimestampMs(rawEnd);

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

          const beschreibung = (
            eintrag.beschreibung ||
            eintrag.description ||
            eintrag.kategorie_beschreibung ||
            eintrag.veranstaltung_bemerkung ||
            eintrag.info_text_html ||
            eintrag.bemerkung ||
            'Öffentliche Veranstaltung im Kanton Basel-Stadt.'
          ).trim();

          const bildUrl = enforceHttpsUrl(
            eintrag.bild_url || eintrag.image_url || eintrag.bild || eintrag.image || ''
          );

          const id = eintrag.termin_key ||
                     eintrag.veranstaltung_key ||
                     eintrag.code ||
                     eintrag.id ||
                     ('bs-' + i);

          const distanz      = calculateDistance(searchLat, searchLng, eventLat, eventLng);
          const preisText    = eintrag.eintrittspreise || eintrag.eintrittspreis || 'k. A.';
          const priceNumeric = parseNumericPrice(preisText, false);

          const baseTags = [];
          if (eintrag.kategorie_name) baseTags.push(String(eintrag.kategorie_name).trim());
          if (eintrag.veranstaltungsart) baseTags.push(String(eintrag.veranstaltungsart).trim());

          const tags = buildUnifiedTags(baseTags, {
            beginTimestamp: beginTimestamp,
            endTimestamp:   endTimestamp,
            priceNumeric:   priceNumeric,
            priceText:      preisText
          });

          gemappt.push({
            id:              id,
            title:           titel,
            date:            datumText,
            beginTimestamp:  beginTimestamp,
            startTime:       readEventStartTime(rawBegin, beginTimestamp),
            location:        ortText,
            locationName:    ortName,
            venueName:       ortName || ortText,
            transportTarget: [strasse, 'Basel'].filter(Boolean).join(', ') || ortName,
            lat:             eventLat,
            lng:             eventLng,
            category:        kategorieMapped,
            tags:            tags,
            price:           preisText,
            priceNumeric:    priceNumeric,
            minAge:          eintrag.mindestalter || null,
            description:     beschreibung,
            imageUrl:        bildUrl,
            distance:        distanz,
            distanceKm:      distanz
          });
        });

        const gesehen      = new Set();
        const dedupliziert = [];

        gemappt.forEach(function (evt) {
          const schluessel = (evt.title + '|' + evt.location +
            (regionalDone ? '|' + evt.beginTimestamp : '')).toLowerCase().trim();
          if (!gesehen.has(schluessel)) {
            gesehen.add(schluessel);
            dedupliziert.push(evt);
          }
        });

        const verarbeitet = dedupliziert.filter(function (evt) {
          if (regionalDone) return true;
          if (!isInsideBlBsBbox(evt.lat, evt.lng)) return false;
          const passtKat = category === 'all' || evt.category === category;
          const passtRad = evt.distanceKm <= radius;
          return passtKat && passtRad;
        });

        if (regionalDone) {
          regionalDone({ events: verarbeitet, source: 'Open Data Basel-Stadt', failed: regionalIncomplete });
          return;
        }
        if (verarbeitet.length === 0) {
          BLBS_UI.showAlert(
            '<i class="bi bi-search me-2"></i>' +
            'Keine Events im Umkreis von ' + radius + ' km in BS gefunden. Bitte Radius vergrössern.',
            'warning'
          );
          return;
        }

        onEventsLoaded(verarbeitet, 'opendata-bs');
      },
      error: function (xhr, status, fehler) {
        console.error('[fetchOpenDataBS] Fehler bei Abruf von ' + apiUrl + ':', status, fehler);
        if (regionalDone) {
          regionalDone({ events: [], source: 'Open Data Basel-Stadt', failed: true });
        } else if (!istZweiterVersuch) {
          console.warn('[fetchOpenDataBS] Primäres Dataset fehlgeschlagen, versuche sekundäres Dataset...');
          ladeDataset(secondaryUrl, true);
        } else {
          BLBS_UI.showAlert(
            '<i class="bi bi-exclamation-triangle me-2"></i>' +
            'Events konnten nicht geladen werden (HTTP ' + (xhr.status || status) + '). ' +
            'Bitte Internetverbindung prüfen.',
            'danger'
          );
        }
      },
      complete: function () {
        if (!regionalDone) BLBS_UI.showLoading(false);
      }
    });
  }

  ladeDataset(primaryUrl, false);
}

/**
 * Zentraler Einstiegspunkt nach dem Laden neuer Basis-Events aus einer Datenquelle.
 *
 * @param {Array<Object>} events
 * @param {'eventfrog'|'opendata-bs'} source
 */
function onEventsLoaded(events, source) {
  appState.events           = events;
  appState.activeDatasource = source;
  appState.lastSearchAt     = new Date().toISOString();

  // Nicht mehr vorhandene aktive Tags sauber bereinigen
  const verfuegbareTags = new Set();
  events.forEach(function (evt) {
    (evt.tags || []).forEach(function (t) { verfuegbareTags.add(t.toLowerCase()); });
  });
  appState.activeTags = appState.activeTags.filter(function (t) {
    return verfuegbareTags.has(t.toLowerCase());
  });

  saveStateToStorage(appState);

  BLBS_UI.showLoading(false);
  BLBS_UI.updateDatasourceBadge(source);
  applyFiltersAndSort();
}

// ===========================================================================
// TAG-STATISTIKEN, TAG-FILTERUNG & MULTI-SORTIERUNG
// ===========================================================================

/**
 * Zählt alle eindeutigen Tags über alle aktuell geladenen Basis-Events.
 *
 * @param {Array<Object>} events
 * @returns {Array<{tag: string, count: number}>}
 */
function computeTagStats(events) {
  const counts = new Map();

  (events || []).forEach(function (evt) {
    const seenInEvent = new Set();
    (evt.tags || []).forEach(function (tag) {
      const clean = String(tag || '').trim();
      const key   = clean.toLowerCase();
      if (!clean || seenInEvent.has(key)) return;
      seenInEvent.add(key);

      if (counts.has(key)) {
        counts.get(key).count += 1;
      } else {
        counts.set(key, { tag: clean, count: 1 });
      }
    });
  });

  return Array.from(counts.values()).sort(function (a, b) {
    const aSmartIdx = SMART_TAG_ORDER.indexOf(a.tag);
    const bSmartIdx = SMART_TAG_ORDER.indexOf(b.tag);
    if (aSmartIdx !== -1 && bSmartIdx !== -1) return aSmartIdx - bSmartIdx;
    if (aSmartIdx !== -1) return -1;
    if (bSmartIdx !== -1) return 1;
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag, 'de-CH', { sensitivity: 'base' });
  });
}

/**
 * Filtert Events nach aktiven Tags (Mehrfachauswahl als UND-Verknüpfung).
 *
 * @param {Array<Object>} events
 * @param {Array<string>} activeTags
 * @returns {Array<Object>}
 */
function filterEventsByTags(events, activeTags) {
  if (!Array.isArray(activeTags) || activeTags.length === 0) {
    return events.slice();
  }

  const requiredLower = activeTags.map(function (t) { return t.toLowerCase(); });
  return events.filter(function (evt) {
    const evtTagsLower = (evt.tags || []).map(function (t) { return t.toLowerCase(); });
    return requiredLower.every(function (req) {
      return evtTagsLower.indexOf(req) !== -1;
    });
  });
}

/**
 * Vergleicht zwei nullable Zahlenwerte; null landet immer am Ende.
 *
 * @param {number|null} aVal
 * @param {number|null} bVal
 * @param {boolean} descending
 * @returns {number}
 */
function compareNullableNumbers(aVal, bVal, descending) {
  const aValid = typeof aVal === 'number' && Number.isFinite(aVal);
  const bValid = typeof bVal === 'number' && Number.isFinite(bVal);

  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return descending ? (bVal - aVal) : (aVal - bVal);
}

/**
 * Sortiert ein Event-Array anhand aller 9 unterstützten Sortiermodi.
 *
 * @param {Array<Object>} events
 * @param {string} sortBy
 * @returns {Array<Object>}
 */
function sortEvents(events, sortBy) {
  const copy = events.slice();

  copy.sort(function (a, b) {
    let cmp = 0;

    switch (sortBy) {
      case 'date-desc':
        cmp = compareNullableNumbers(a.beginTimestamp, b.beginTimestamp, true);
        break;
      case 'distance-asc':
        cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, false);
        break;
      case 'distance-desc':
        cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, true);
        break;
      case 'price-asc':
        cmp = compareNullableNumbers(a.priceNumeric, b.priceNumeric, false);
        break;
      case 'price-desc':
        cmp = compareNullableNumbers(a.priceNumeric, b.priceNumeric, true);
        break;
      case 'title-asc':
        cmp = String(a.title || '').localeCompare(String(b.title || ''), 'de-CH', { sensitivity: 'base' });
        break;
      case 'title-desc':
        cmp = String(b.title || '').localeCompare(String(a.title || ''), 'de-CH', { sensitivity: 'base' });
        break;
      case 'venue-asc': {
        const aVenue = String(a.venueName || '').trim();
        const bVenue = String(b.venueName || '').trim();
        if (!aVenue && !bVenue) cmp = 0;
        else if (!aVenue) cmp = 1;
        else if (!bVenue) cmp = -1;
        else cmp = aVenue.localeCompare(bVenue, 'de-CH', { sensitivity: 'base' });
        break;
      }
      case 'date-asc':
      default:
        cmp = compareNullableNumbers(a.beginTimestamp, b.beginTimestamp, false);
        break;
    }

    // Stabiler Tie-Breaker über Distanz, dann Titel
    if (cmp === 0) {
      cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, false);
    }
    if (cmp === 0) {
      cmp = String(a.title || '').localeCompare(String(b.title || ''), 'de-CH', { sensitivity: 'base' });
    }
    return cmp;
  });

  return copy;
}

/**
 * Wendet aktive Tag-Filter + aktuelle Sortierung an und aktualisiert das UI über BLBS_UI.
 */
function applyFiltersAndSort() {
  const earliestTime = appState.earliestTime;
  const timeFiltered = earliestTime
    ? appState.events.filter(evt => evt.startTime && evt.startTime >= earliestTime)
    : appState.events;
  const tagStats = computeTagStats(timeFiltered);
  const filtered = filterEventsByTags(timeFiltered, appState.activeTags);
  const sorted   = sortEvents(filtered, appState.sortBy);

  appState.displayedEvents = sorted;

  BLBS_UI.renderTagFilters(tagStats, appState.activeTags);
  BLBS_UI.updateResultsMeta(sorted.length, timeFiltered.length, appState.sortBy);
  BLBS_UI.renderEvents(sorted, appState.bookmarks, appState.activeTags.length > 0, earliestTime);
}

// ===========================================================================
// KATEGORIE-MAPPING & HAVERSINE-DISTANZBERECHNUNG
// ===========================================================================

function mappeKategorie(kategorie) {
  const k = String(kategorie || '').toLowerCase();
  if (/markt|dorf|fest|messe|weihnacht|herbstmesse|fasnacht|chilbi|flohmarkt/i.test(k)) return 'markets';
  if (/konzert|musik|party|club|dj|unterhaltung|session|festival|openair|gig|show/i.test(k)) return 'concerts';
  if (/kultur|theater|museum|familie|kinder|ausstellung|art basel|buchbasel|oper|kino|literatur|vortrag|sport|fussball|spiel|turnier/i.test(k)) return 'culture';
  return 'all';
}

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  function rad(deg) { return deg * (Math.PI / 180); }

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
// API 3: ÖV-VERBINDUNGEN (transport.opendata.ch)
// ===========================================================================

function fetchTransportConnections(fromLocation, toLocation) {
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
      BLBS_UI.showTransportLoading(true);
    },
    success: function (antwort) {
      const verbindungen = (antwort && antwort.connections) || [];
      const rows = verbindungen.map(function (conn) {
        return {
          abfahrt:  formatZeit(conn.from && conn.from.departure),
          ankunft:  formatZeit(conn.to   && conn.to.arrival),
          dauer:    formatDauer(conn.duration),
          umstiege: typeof conn.transfers === 'number' ? String(conn.transfers) : '–',
          gleis:    (conn.from && conn.from.platform) || '–'
        };
      });
      BLBS_UI.renderTransportConnections(fromLocation, toLocation, rows);
    },
    error: function (xhr, status, fehler) {
      console.error('[fetchTransportConnections] Fehler:', status, fehler);
      BLBS_UI.renderTransportMessage(
        '<i class="bi bi-exclamation-triangle me-1"></i>' +
        'ÖV-Verbindungen konnten nicht geladen werden (HTTP ' + (xhr.status || status) + ').',
        true
      );
    },
    complete: function () {
      BLBS_UI.showTransportLoading(false);
    }
  });
}

function formatZeit(iso) {
  if (!iso) return '–';
  try {
    return new Date(iso).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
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
