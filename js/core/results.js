// ================================================================
// [C5] [C17] Treffer übernehmen und Suchzustand sichern
// LERNRELEVANZ: HOCH
// Beide Quellen enden bei onEventsLoaded. Ein Set speichert jeden Tag nur
// einmal. filter behält passende Einträge. Erst danach speichern wir den
// Zustand und aktualisieren die Ansicht.
// ================================================================

import { appState } from './state.js';
import { fillMissingBookmarkDetails, saveStateToStorage } from './storage.js';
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

  fillMissingBookmarkDetails(appState, events);
  saveStateToStorage(appState);

  showLoading(false);
  updateDatasourceBadge(source);
  applyFiltersAndSort();
}

// [C7] Die sortierte Liste bestimmt Anzeige und spätere Klickziele.
// Kategorie, Datum und Uhrzeit wurden bereits beim API-Abruf geprüft.
export function applyFiltersAndSort() {
  const tagStats = computeTagStats(appState.events);
  const filtered = filterEventsByTags(appState.events, appState.activeTags);
  const sorted   = sortEvents(filtered, appState.sortBy);

  appState.displayedEvents = sorted;

  renderTagFilters(tagStats, appState.activeTags);
  updateResultsMeta(sorted.length, appState.events.length, appState.sortBy);
  const bookmarkIds = appState.bookmarks.map(bookmark => bookmark.id);
  renderEvents(sorted, bookmarkIds, appState.activeTags.length > 0, !appState.currentEvent);
}
