// ================================================================
// [C6] [C14] [C18] Anwendung starten
// LERNRELEVANZ: HOCH
// import verbindet Module. Der Browser lädt jede Datei einmal. An ready
// übergeben wir die Funktion ohne Klammern. jQuery ruft sie auf, sobald der
// DOM bereit ist. Object.assign übernimmt gespeicherte Felder. Nach dem
// Befüllen des Formulars fragen wir die Events neu ab.
// ================================================================

import { fetchEventfrog } from '../api/eventfrog.js';
import { bindEvents } from './events.js';
import { appState } from './state.js';
import { loadStateFromStorage } from './storage.js';
import { initMapFilters } from '../extras/map/map.js';
import { normalizeStartTime, todayInZurich } from '../helpers/format.js';
import { updateBookmarkBadge } from '../views/bookmarks.js';
import { clampRadius, setFormValues } from '../views/form.js';

$(document).ready(initApp);

function initApp() {
  const saved = loadStateFromStorage();
  if (saved) {
    Object.assign(appState, saved, {
      events: [],
      displayedEvents: [],
      currentEvent: null
    });
  }

  appState.radius = clampRadius(appState.radius);
  appState.earliestTime = normalizeStartTime(appState.earliestTime);
  if (!appState.sortBy) appState.sortBy = 'date-asc';

  // [C18] Ein vergangener Filtertag soll die aktuelle Suche nicht blockieren.
  const today = todayInZurich();
  $('#eventDate, #mapDate').attr('min', today);
  if (appState.eventDate < today) appState.eventDate = '';
  if (appState.mapFilters.eventDate < today) appState.mapFilters.eventDate = '';

  bindEvents();
  initMapFilters();
  setFormValues({
    query: appState.lastQuery,
    radius: appState.radius,
    category: appState.category,
    eventDate: appState.eventDate,
    earliestTime: appState.earliestTime,
    sortBy: appState.sortBy
  });
  updateBookmarkBadge(appState.bookmarks.length);

  // [C18] Gleicher Ort, aktuelle Events. onEventsLoaded prüft alte Tags.
  if (appState.lastQuery && appState.searchLat && appState.searchLng) {
    fetchEventfrog(appState);
  }
}
