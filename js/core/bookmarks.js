// ================================================================
// [C17] Gemerkte Events unabhängig von den aktuellen Suchtreffern speichern
// LERNRELEVANZ: HOCH
// Die ID bleibt beim Sortieren gleich. Zum gemerkten Event gehören auch die
// Daten für die Detailansicht. Alte Einträge mit nur einer ID laden wir nach.
// ================================================================

import { loadLegacyBookmarks } from '../api/bookmarks.js';
import { showEventWithCurrentDistance } from './selection.js';
import { appState } from './state.js';
import { fillMissingBookmarkDetails, saveStateToStorage } from './storage.js';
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
  toggleBookmarkState(evt);
}

export function handleToggleCurrentBookmark() {
  if (!appState.currentEvent) return;
  toggleBookmarkState(appState.currentEvent);
}

export function handleOpenBookmarks() {
  if (document.getElementById('bookmarkModal')) return;
  const pendingIds = new Set(appState.bookmarks
    .filter(bookmark => !bookmark.title && /^\d{1,19}$/.test(bookmark.id))
    .map(bookmark => bookmark.id));
  const updateList = showBookmarkModal(appState.bookmarks, pendingIds, {
    openItem: function (id) {
      const event = appState.bookmarks.find(bookmark => bookmark.id === id);
      if (event?.title) showEventWithCurrentDistance(event);
    },
    removeItem: function (id) {
      appState.bookmarks = appState.bookmarks.filter(bookmark => bookmark.id !== id);
      saveBookmarks();
      updateList(appState.bookmarks, pendingIds);
    },
    clearItems: function () {
      appState.bookmarks = [];
      saveBookmarks();
      showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
    }
  });

  if (pendingIds.size === 0) return;
  loadLegacyBookmarks([...pendingIds]).then(function (events) {
    if (fillMissingBookmarkDetails(appState, events)) saveStateToStorage(appState);
    pendingIds.clear();
    updateList(appState.bookmarks, pendingIds);
  });
}

function toggleBookmarkState(eventObj) {
  const idStr = String(eventObj.id);
  const idx = appState.bookmarks.findIndex(bookmark => bookmark.id === idStr);

  if (idx === -1) {
    appState.bookmarks.push({ ...eventObj, id: idStr });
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

  saveBookmarks();
}

function saveBookmarks() {
  saveStateToStorage(appState);
  const ids = new Set(appState.bookmarks.map(bookmark => bookmark.id));
  updateBookmarkBadge(ids.size);
  if (appState.currentEvent) updateBookmarkButton(ids.has(String(appState.currentEvent.id)));
  appState.displayedEvents.forEach(function (event, index) {
    updateCardBookmarkState(index, ids.has(String(event.id)));
  });
}
