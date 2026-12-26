// ================================================================
// [C5] Detailauswahl und ÖV-Ziel
// LERNRELEVANZ: HOCH
// Ein Klick auf eine Karte liefert ihren Platz in der sichtbaren Liste.
// Karte und Merkliste haben das Event schon und öffnen es direkt.
// ================================================================

import { fetchTransportConnections } from '../api/transport.js';
import { calculateDistance } from '../extras/distance.js';
import { appState } from './state.js';
import { showEventDetails } from '../views/details.js';
import { renderTransportMessage } from '../views/transport.js';

export function openResultDetails(index) {
  // [C1] Nach dem Sortieren kann Platz 0 ein anderes Event sein.
  // Darum gilt der Kartenindex nur für die aktuell angezeigte Liste.
  const event = appState.displayedEvents[index];
  if (event) openEventDetails(event);
}

export function openDetailsFromMapOrBookmark(event) {
  const { searchLat, searchLng } = appState;
  const hasCoordinates = event.hasOwnCoords !== false &&
    [searchLat, searchLng, event.lat, event.lng].every(Number.isFinite);
  const distanceKm = hasCoordinates ? calculateDistance(searchLat, searchLng, event.lat, event.lng) : null;
  bootstrap.Tab.getOrCreateInstance(document.getElementById('eventsTab')).show();
  openEventDetails({ ...event, distanceKm, distance: distanceKm });
}

function openEventDetails(event) {
  appState.currentEvent = event;
  const isBookmarked = appState.bookmarks.some(bookmark => bookmark.id === String(event.id));

  showEventDetails(event, isBookmarked);

  const from = appState.locationLabel || appState.lastQuery || 'Basel';
  const to = event.transportTarget || event.locationName || event.location || '';

  if (to && to !== from) {
    fetchTransportConnections(from, to);
  } else {
    renderTransportMessage(
      '<i class="bi bi-info-circle me-1"></i>Start- und Zielort sind identisch oder kein Zielort für ÖV verfügbar.'
    );
  }
}
