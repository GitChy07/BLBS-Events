// [C5] [C7] [C17] Suchtreffer anzeigen und die Filterauswahl behalten.
// Tags und Sortierung arbeiten mit den bereits geladenen Events.
import { appState } from './state.js';
import { fillMissingBookmarkDetails, saveStateToStorage } from './storage.js';
import { countTags, filterEventsByTags, sortEvents } from '../extras/filters.js';
import { renderEvents } from '../views/cards.js';
import { updateResultsMeta, renderTagFilters } from '../views/filters.js';
import { updateDatasourceBadge } from '../views/status.js';

export function showSearchResults(events, source) {
  appState.events = events;
  appState.activeDatasource = source;
  appState.lastSearchAt = new Date().toISOString();

  // [C18] Nach dem Neuladen bleiben Tags erhalten, wenn sie in den neuen Treffern vorkommen.
  const availableTags = new Set(events.flatMap(event => (event.tags || []).map(tag => tag.toLowerCase())));
  appState.activeTags = appState.activeTags.filter(tag => availableTags.has(tag.toLowerCase()));

  fillMissingBookmarkDetails(appState, events);
  saveStateToStorage(appState);
  updateDatasourceBadge(source);
  renderResults();
}

export function toggleTag(tag) {
  const tagName = tag.toLowerCase();
  const index = appState.activeTags.findIndex(activeTag => activeTag.toLowerCase() === tagName);
  if (index === -1) {
    appState.activeTags.push(tag);
  } else {
    appState.activeTags.splice(index, 1);
  }
  saveStateToStorage(appState);
  renderResults();
}

export function resetTags() {
  appState.activeTags = [];
  saveStateToStorage(appState);
  renderResults();
}

export function changeSortOrder(sortOrder) {
  appState.sortBy = sortOrder || 'date-asc';
  saveStateToStorage(appState);
  renderResults();
}

function renderResults() {
  const { events, activeTags, sortBy, bookmarks, currentEvent } = appState;
  const matchingEvents = filterEventsByTags(events, activeTags);
  const sortedEvents = sortEvents(matchingEvents, sortBy);
  appState.displayedEvents = sortedEvents;

  renderTagFilters(countTags(events), activeTags);
  updateResultsMeta(sortedEvents.length, events.length, sortBy);
  const bookmarkIds = bookmarks.map(bookmark => bookmark.id);
  renderEvents(sortedEvents, bookmarkIds, activeTags.length > 0, !currentEvent);
}
