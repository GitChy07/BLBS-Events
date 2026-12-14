// ================================================================
// [C5] Detailauswahl und ÖV-Ziel
// LERNRELEVANZ: HOCH
// Ein Klick liefert den Index der sichtbaren Liste. Auch die Karte ruft
// showSelectedEvent auf. Nur bei zwei verschiedenen Orten lohnt sich eine
// Fahrplanabfrage.
// ================================================================

import { fetchTransportConnections } from '../api/transport.js';
import { calculateDistance } from '../extras/distance.js';
import { appState } from './state.js';
import { showEventDetails } from '../views/details.js';
import { renderTransportMessage } from '../views/transport.js';

export function handleSelectEvent(displayedIndex) {
  // [C1] Nach dem Sortieren kann Platz 0 ein anderes Event sein.
  // Darum gilt der Kartenindex nur für die aktuell angezeigte Liste.
  const evt = appState.displayedEvents[displayedIndex];
  if (evt) showSelectedEvent(evt);
}

export function showEventWithCurrentDistance(event) {
  const { searchLat, searchLng } = appState;
  const hasCoordinates = event.hasOwnCoords !== false &&
    [searchLat, searchLng, event.lat, event.lng].every(Number.isFinite);
  const distanceKm = hasCoordinates ? calculateDistance(searchLat, searchLng, event.lat, event.lng) : null;
  bootstrap.Tab.getOrCreateInstance(document.getElementById('eventsTab')).show();
  showSelectedEvent({ ...event, distanceKm, distance: distanceKm });
}

export function showSelectedEvent(evt) {
  appState.currentEvent = evt;
  const isBookmarked = appState.bookmarks.some(bookmark => bookmark.id === String(evt.id));

  showEventDetails(evt, isBookmarked);

  const vonOrt  = appState.locationLabel || appState.lastQuery || 'Basel';
  const nachOrt = evt.transportTarget || evt.locationName || evt.location || '';

  if (nachOrt && nachOrt !== vonOrt) {
    fetchTransportConnections(vonOrt, nachOrt);
  } else {
    renderTransportMessage(
      '<i class="bi bi-info-circle me-1"></i>Start- und Zielort sind identisch oder kein Zielort für ÖV verfügbar.'
    );
  }
}
