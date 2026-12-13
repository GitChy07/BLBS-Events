// ================================================================
// [C5] [C17] Treffer übernehmen und Suchzustand sichern
// LERNRELEVANZ: HOCH
// Beide Quellen enden bei onEventsLoaded. Ein Set speichert jeden Tag nur
// einmal. filter behält passende Einträge. Erst danach speichern wir den
// Zustand und aktualisieren die Ansicht.
// ================================================================

import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';
import { computeTagStats, filterEventsByTags, sortEvents } from '../extras/filters.js';
import { renderEvents } from '../views/cards.js';
import { updateResultsMeta, renderTagFilters } from '../views/filters.js';
import { showLoading, updateDatasourceBadge } from '../views/status.js';

/**
 * Zentraler Einstiegspunkt nach dem Laden neuer Basis-Events aus einer Datenquelle.
 *
 * @param {Array<Object>} events
 * @param {'eventfrog'|'opendata-bs'} source
 */
export function onEventsLoaded(events, source) {
  appState.events           = events;
  appState.activeDatasource = source;
  appState.lastSearchAt     = new Date().toISOString();

  // [C18] Nach dem Neuladen bleiben nur Tags erhalten, die noch vorkommen.
  const verfuegbareTags = new Set();
  for (const event of events) {
    for (const tag of event.tags || []) {
      verfuegbareTags.add(tag.toLowerCase());
    }
  }
  appState.activeTags = appState.activeTags.filter(function (tag) {
    return verfuegbareTags.has(tag.toLowerCase());
  });

  saveStateToStorage(appState);

  showLoading(false);
  updateDatasourceBadge(source);
  applyFiltersAndSort();
}

// [C7] Die sortierte Liste bestimmt Anzeige und spätere Klickziele.
// filter behält ein Event nur, wenn seine Startzeit die Bedingung erfüllt.
export function applyFiltersAndSort() {
  const earliestTime = appState.earliestTime;
  let timeFiltered = appState.events;
  if (earliestTime) {
    timeFiltered = appState.events.filter(function (event) {
      // Beide Uhrzeiten stehen im Format HH:MM, z. B. 09:30 vor 12:15.
      return event.startTime && event.startTime >= earliestTime;
    });
  }
  const tagStats = computeTagStats(timeFiltered);
  const filtered = filterEventsByTags(timeFiltered, appState.activeTags);
  const sorted   = sortEvents(filtered, appState.sortBy);

  appState.displayedEvents = sorted;

  renderTagFilters(tagStats, appState.activeTags);
  updateResultsMeta(sorted.length, timeFiltered.length, appState.sortBy);
  renderEvents(sorted, appState.bookmarks, appState.activeTags.length > 0, earliestTime);
}
