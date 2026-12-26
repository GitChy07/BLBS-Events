// ================================================================
// [C17] Gemerkte Events unabhängig von den aktuellen Suchtreffern speichern
// LERNRELEVANZ: HOCH
// Die ID bleibt beim Sortieren gleich. Zum gemerkten Event gehören auch die
// Daten für die Detailansicht. Alte Einträge mit nur einer ID laden wir nach.
// ================================================================

import { loadLegacyBookmarks } from '../api/bookmarks.js';
import { openDetailsFromMapOrBookmark } from './selection.js';
import { appState } from './state.js';
import { fillMissingBookmarkDetails, saveStateToStorage } from './storage.js';
import {
  updateBookmarkBadge,
  updateBookmarkButton,
  updateCardBookmarkState,
  showBookmarkModal
} from '../views/bookmarks.js';
import { escapeHtml } from '../views/content.js';
import { showAlert } from '../views/status.js';

export function toggleResultBookmark(index) {
  const event = appState.displayedEvents[index];
  if (event) toggleBookmark(event);
}

export function toggleCurrentBookmark() {
  if (appState.currentEvent) toggleBookmark(appState.currentEvent);
}

export async function openBookmarks() {
  if (document.getElementById('bookmarkModal')) return;
  const pendingIds = new Set(appState.bookmarks
    .filter(bookmark => !bookmark.title && /^\d{1,19}$/.test(bookmark.id))
    .map(bookmark => bookmark.id));
  const updateList = showBookmarkModal(appState.bookmarks, pendingIds, {
    openItem: function (id) {
      const event = appState.bookmarks.find(bookmark => bookmark.id === id);
      if (event?.title) openDetailsFromMapOrBookmark(event);
    },
    removeItem: function (id) {
      appState.bookmarks = appState.bookmarks.filter(bookmark => bookmark.id !== id);
      saveBookmarkChanges();
      updateList(appState.bookmarks, pendingIds);
    },
    clearItems: function () {
      appState.bookmarks = [];
      saveBookmarkChanges();
      showAlert('<i class="bi bi-trash3 me-2"></i>Alle gemerkten Events wurden entfernt.', 'info');
    }
  });

  if (pendingIds.size === 0) return;
  const events = await loadLegacyBookmarks([...pendingIds]);
  if (fillMissingBookmarkDetails(appState, events)) saveStateToStorage(appState);
  pendingIds.clear();
  updateList(appState.bookmarks, pendingIds);
}

function toggleBookmark(event) {
  const id = String(event.id);
  const index = appState.bookmarks.findIndex(bookmark => bookmark.id === id);
  const title = escapeHtml(event.title || 'Event');

  if (index === -1) {
    appState.bookmarks.push({ ...event, id });
    showAlert(
      '<i class="bi bi-bookmark-check me-2"></i>«' + title +
      '» wurde zur Merkliste hinzugefügt.',
      'success'
    );
  } else {
    appState.bookmarks.splice(index, 1);
    showAlert(
      '<i class="bi bi-bookmark-x me-2"></i>«' + title +
      '» wurde von der Merkliste entfernt.',
      'info'
    );
  }

  saveBookmarkChanges();
}

function saveBookmarkChanges() {
  saveStateToStorage(appState);
  const ids = new Set(appState.bookmarks.map(bookmark => bookmark.id));
  updateBookmarkBadge(ids.size);
  if (appState.currentEvent) updateBookmarkButton(ids.has(String(appState.currentEvent.id)));
  appState.displayedEvents.forEach(function (event, index) {
    updateCardBookmarkState(index, ids.has(String(event.id)));
  });
}
