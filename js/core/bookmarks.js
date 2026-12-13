// ================================================================
// [C17] Merkliste über Event-IDs
// LERNRELEVANZ: HOCH
// Die ID bleibt beim Sortieren gleich. map erzeugt pro ID einen Eintrag. find
// sucht das erste passende Event der aktuellen Suche. Fehlt es, bleibt die
// ID sichtbar.
// ================================================================

import { applyFiltersAndSort } from './results.js';
import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';
import {
  updateBookmarkBadge,
  updateBookmarkButton,
  updateCardBookmarkState,
  showBookmarkModal
} from '../views/bookmarks.js';
import { esc } from '../views/content.js';
import { showAlert } from '../views/status.js';

export function handleToggleBookmarkByIndex(displayedIndex) {
  const evt = appState.displayedEvents[displayedIndex];
  if (!evt) return;
  const istJetzt = toggleBookmarkState(evt);
  updateCardBookmarkState(displayedIndex, istJetzt);
}

export function handleToggleCurrentBookmark() {
  if (!appState.currentEvent) return;
  const istJetzt = toggleBookmarkState(appState.currentEvent);
  updateBookmarkButton(istJetzt);

  // Beim Zurückwechseln soll das Symbol auf der Karte denselben Stand zeigen.
  const index = appState.displayedEvents.findIndex(function (event) {
    return String(event.id) === String(appState.currentEvent.id);
  });
  if (index !== -1) updateCardBookmarkState(index, istJetzt);
}

export function handleOpenBookmarks() {
  const items = appState.bookmarks.map(function (id) {
    const found = appState.events.find(function (e) { return String(e.id) === id; });
    return {
      id:    id,
      title: found ? found.title : 'Event-ID: ' + id,
      date:  found ? found.date  : '–'
    };
  });
  showBookmarkModal(items, handleRemoveBookmark, handleClearBookmarks);
}

function handleRemoveBookmark(id) {
  const idx = appState.bookmarks.indexOf(String(id));
  if (idx !== -1) {
    appState.bookmarks.splice(idx, 1);
    saveStateToStorage(appState);
    updateBookmarkBadge(appState.bookmarks.length);
    if (appState.currentEvent && String(appState.currentEvent.id) === String(id)) {
      updateBookmarkButton(false);
    }
    applyFiltersAndSort();
  }
  setTimeout(handleOpenBookmarks, 320);
}

function handleClearBookmarks() {
  appState.bookmarks = [];
  saveStateToStorage(appState);
  updateBookmarkBadge(0);
  updateBookmarkButton(false);
  applyFiltersAndSort();
  showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
}

function toggleBookmarkState(eventObj) {
  const idStr = String(eventObj.id);
  const idx   = appState.bookmarks.indexOf(idStr);
  let added   = false;

  if (idx === -1) {
    appState.bookmarks.push(idStr);
    added = true;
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
  updateBookmarkBadge(appState.bookmarks.length);
  return added;
}
