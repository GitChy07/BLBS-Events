// ================================================================
// [C9] [C11] Von der Ortssuche zu den Events
// LERNRELEVANZ: HOCH
// Die zwei Funktionen hinter query sind Callbacks. Leere Treffer sind ein
// fachliches Ergebnis. Ein Netzwerkfehler läuft über den zweiten Callback.
// status beschreibt bei jQuery die Fehlerart, xhr.status liefert den HTTP-
// Code, falls einer vorliegt.
// ================================================================

import { fetchEventfrog } from '../api/eventfrog.js';
import { requestLocations } from '../api/geoadmin.js';
import { appState } from './state.js';
import { saveStateToStorage } from './storage.js';
import { esc } from '../views/content.js';
import { showLoading, showAlert } from '../views/status.js';

export function searchLocation(query) {
  showLoading(true);
  requestLocations(query, function (locations) {
    if (locations.length === 0) {
      showLoading(false);
      showAlert('Keine Treffer für «' + esc(query) + '». Bitte wähle einen Ort in BL oder BS.', 'warning');
      return;
    }

    const best = locations[0];
    // Erst jetzt passen Suchtext und Koordinaten sicher zusammen.
    appState.lastQuery = query;
    appState.searchLat = best.lat;
    appState.searchLng = best.lon;
    appState.locationLabel = best.label;
    saveStateToStorage(appState);
    fetchEventfrog(appState);
  }, function (xhr, status) {
    showLoading(false);
    showAlert('Fehler bei der Ortssuche (' + (xhr.status || status) + '). Bitte Internetverbindung prüfen.', 'danger');
  });
}
