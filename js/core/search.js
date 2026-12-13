// ================================================================
// [C5] Suche steuern · [C17] Auswahl speichern
// LERNRELEVANZ: HOCH
// Das Formular übergibt Ort und Optionen. Die geschweiften Klammern im
// Parameter entpacken drei Eigenschaften des Objekts. Eine gewählte
// Empfehlung enthält bereits Koordinaten und überspringt searchLocation.
// ================================================================

import { fetchEventfrog } from '../api/eventfrog.js';
import { searchLocation } from './location.js';
import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';
import { normalizeStartTime } from '../helpers/format.js';
import { clampRadius } from '../views/form.js';
import { hideAlert, resetViews } from '../views/status.js';

function updateSearchOptions({ radius, category, earliestTime }) {
  appState.radius     = clampRadius(radius);
  appState.category   = category || 'all';
  appState.earliestTime = normalizeStartTime(earliestTime);
}

export function handleSearchSubmit(query, options) {
  updateSearchOptions(options);
  appState.activeTags = [];

  resetViews();
  searchLocation(query);
}

export function handleAutocompleteSelect(suggestion, options) {
  if (!suggestion || isNaN(suggestion.lat) || isNaN(suggestion.lon)) return;

  updateSearchOptions(options);

  appState.lastQuery     = suggestion.label;
  appState.locationLabel = suggestion.label;
  appState.searchLat     = suggestion.lat;
  appState.searchLng     = suggestion.lon;
  appState.activeTags    = [];
  appState.lastSearchAt  = new Date().toISOString();

  saveStateToStorage(appState);
  resetViews();

  fetchEventfrog(suggestion.lat, suggestion.lon, appState.radius, appState.category);
}

export function handleRadiusChange(newRadius) {
  appState.radius = clampRadius(newRadius);
  saveStateToStorage(appState);

  if (appState.searchLat !== null && appState.searchLng !== null) {
    hideAlert();
    fetchEventfrog(appState.searchLat, appState.searchLng, appState.radius, appState.category);
  }
}
