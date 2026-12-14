// [C5] [C9] [C10] [C11] [C17] Eine Suche hat zwei Schritte.
// Zuerst brauchen wir den Ort. Danach laden wir die Events und zeigen die Treffer.
import { loadBaselEvents } from '../api/basel.js';
import { loadEventfrogEvents } from '../api/eventfrog.js';
import { readLocations, requestLocations } from '../api/geoadmin.js';
import { filterEventsByOptions } from '../extras/filters.js';
import { normalizeStartTime } from '../helpers/format.js';
import { escapeHtml } from '../views/content.js';
import { clampRadius } from '../views/form.js';
import { hideAlert, resetViews, showAlert, showLoading } from '../views/status.js';
import { showSearchResults } from './results.js';
import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';

let latestSearch = 0;

export async function searchForPlace(query, options) {
  prepareSearch(options);
  const searchNumber = ++latestSearch;
  showLoading(true);

  let place;
  try {
    const response = await requestLocations(query);
    place = readLocations(response)[0];
  } catch (error) {
    if (searchNumber !== latestSearch) return;
    showLoading(false);
    showAlert('Fehler bei der Ortssuche (' + requestError(error) + '). Bitte Internetverbindung prüfen.', 'danger');
    return;
  }

  // Eine ältere Anfrage kann später antworten als die neueste Suche.
  if (searchNumber !== latestSearch) return;
  if (!place) {
    showLoading(false);
    showAlert('Keine Treffer für «' + escapeHtml(query) + '». Bitte wähle einen Ort in BL oder BS.', 'warning');
    return;
  }

  saveSearchPlace(query, place);
  await loadSearchEvents();
}

export function searchFromSuggestion(place, options) {
  if (!place || isNaN(place.lat) || isNaN(place.lon)) return;

  // Der Vorschlag enthält bereits die Koordinaten.
  prepareSearch(options);
  appState.lastSearchAt = new Date().toISOString();
  saveSearchPlace(place.label, place);
  return loadSearchEvents();
}

export function changeSearchRadius(radius) {
  appState.radius = clampRadius(radius);
  saveStateToStorage(appState);
  if (appState.searchLat !== null && appState.searchLng !== null) return loadSearchEvents();
}

export async function loadSearchEvents() {
  const searchNumber = ++latestSearch;
  const { searchLat, searchLng, radius, category, eventDate, earliestTime } = appState;
  const search = { searchLat, searchLng, radius, category, eventDate, earliestTime };
  showLoading(true);
  hideAlert();

  try {
    const first = await searchEventfrog(search);
    if (searchNumber !== latestSearch) return;
    if (first.message) showAlert(first.message, first.alertType);
    if (first.events.length > 0) {
      showSearchResults(first.events, 'eventfrog');
      return;
    }

    const basel = await loadBaselEvents(search);
    if (searchNumber !== latestSearch) return;
    const matches = filterEventsByOptions(basel.events, search);
    if (!basel.hasRecords) {
      showAlert('Keine Events mit Standort in Open Data Basel-Stadt gefunden.', 'warning');
    } else if (matches.length === 0) {
      showAlert('Keine Events im Umkreis von ' + radius + ' km in BS gefunden. Bitte Radius, Kategorie, Datum oder Uhrzeit anpassen.', 'warning');
    } else {
      showSearchResults(matches, 'opendata-bs');
    }
  } catch (error) {
    if (searchNumber === latestSearch) {
      showAlert('Events konnten nicht geladen werden (' + requestError(error) + '). Bitte Internetverbindung prüfen.', 'danger');
    }
  } finally {
    if (searchNumber === latestSearch) showLoading(false);
  }
}

async function searchEventfrog(search) {
  try {
    const result = await loadEventfrogEvents(search);
    const events = filterEventsByOptions(result.events, search);
    if (events.length > 0) {
      const message = result.missingLocations ? 'Einige Veranstaltungsorte konnten nicht geladen werden.' : '';
      return { events, message, alertType: 'warning' };
    }

    const message = result.hasRecords ? 'Keine passenden Eventfrog-Treffer.' : 'Eventfrog liefert keine Events.';
    return { events: [], message: message + ' Suche in Open Data Basel-Stadt.', alertType: 'info' };
  } catch (error) {
    return {
      events: [],
      message: '<i class="bi bi-info-circle me-2"></i>Eventfrog-API nicht erreichbar (HTTP ' +
        requestError(error) + '). Automatisch umgeschaltet auf <strong>Open Data Basel-Stadt</strong>.',
      alertType: 'info'
    };
  }
}

function prepareSearch({ radius, category, eventDate, earliestTime }) {
  appState.radius = clampRadius(radius);
  appState.category = category || 'all';
  appState.eventDate = eventDate;
  appState.earliestTime = normalizeStartTime(earliestTime);
  appState.activeTags = [];
  appState.currentEvent = null;
  resetViews();
}

function saveSearchPlace(query, place) {
  appState.lastQuery = query;
  appState.locationLabel = place.label;
  appState.searchLat = place.lat;
  appState.searchLng = place.lon;
  saveStateToStorage(appState);
}

function requestError(error) {
  return escapeHtml(error?.status || error?.statusText || 'error');
}
