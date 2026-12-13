// ================================================================
// [EXTRA] [C17] Filter und Sortierung behalten
// LERNRELEVANZ: NIEDRIG
// findIndex sucht den ersten Treffer und liefert sonst -1. push ergänzt ein
// Element, splice entfernt hier eines. Wir speichern die Auswahl sofort,
// auch wenn sich nur die Darstellung ändert.
// ================================================================

import { applyFiltersAndSort } from './results.js';
import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';

export function handleTagToggle(tag) {
  const targetLower = String(tag || '').toLowerCase();
  const idx = appState.activeTags.findIndex(function (t) {
    return t.toLowerCase() === targetLower;
  });

  if (idx === -1) {
    appState.activeTags.push(tag);
  } else {
    appState.activeTags.splice(idx, 1);
  }

  saveStateToStorage(appState);
  applyFiltersAndSort();
}

export function handleResetTags() {
  appState.activeTags = [];
  saveStateToStorage(appState);
  applyFiltersAndSort();
}

export function handleSortChange(sortKey) {
  appState.sortBy = sortKey || 'date-asc';
  saveStateToStorage(appState);
  applyFiltersAndSort();
}
