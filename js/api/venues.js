// ================================================================
// [HILFSFUNKTION] [C9] [C14] Eventfrog-Orte in Gruppen laden
// LERNRELEVANZ: MITTEL
// Pro Anfrage gehen höchstens 100 IDs an den Worker. ?? nimmt den Ersatzwert
// nur bei null oder undefined. complete zählt auch fehlgeschlagene
// Anfragen. Wenn pending null erreicht, erhält der Callback alle
// verfügbaren Orte.
// ================================================================

import { apiKey, WORKER_PROXY_URL } from '../core/state.js';
import { getI18n } from '../helpers/format.js';

export function fetchEventfrogLocations(locationIds, callback) {
  if (!Array.isArray(locationIds) || locationIds.length === 0) {
    callback({});
    return;
  }

  const MAX_IDS_PER_CALL = 100;
  const chunks = [];
  for (let i = 0; i < locationIds.length; i += MAX_IDS_PER_CALL) {
    chunks.push(locationIds.slice(i, i + MAX_IDS_PER_CALL));
  }

  const locationsById = {};
  let pending         = chunks.length;
  let incomplete = false;

  chunks.forEach(function (chunk) {
    const queryParams = chunk.map(function (id) {
      return 'id=' + encodeURIComponent(id);
    }).join('&');

    const locationsUrl = 'https://api.eventfrog.net/public/v1/locations?' + queryParams;

    const ajaxOpts = {
      url: WORKER_PROXY_URL + encodeURIComponent(locationsUrl),
      method: 'GET',
      dataType: 'json',
      timeout: 15000,
      success: function (locResponse) {
        const locs = Array.isArray(locResponse)
          ? locResponse
          : (locResponse && (locResponse.locations || locResponse.data || locResponse.items || [])) || [];

        if (locs.length === 0) incomplete = true;

        locs.forEach(function (loc) {
          if (!loc || typeof loc !== 'object') return;
          const locId = String(loc.id || loc.locationId || '').trim();
          if (!locId) return;

          const rawLat = parseFloat(
            loc.lat ?? loc.latitude ??
            (loc.geo && (loc.geo.lat ?? loc.geo.latitude)) ??
            (loc.coordinates && (loc.coordinates.lat ?? loc.coordinates.latitude)) ??
            NaN
          );
          const rawLng = parseFloat(
            loc.lng ?? loc.lon ?? loc.longitude ??
            (loc.geo && (loc.geo.lng ?? loc.geo.lon ?? loc.geo.longitude)) ??
            (loc.coordinates && (loc.coordinates.lng ?? loc.coordinates.lon ?? loc.coordinates.longitude)) ??
            NaN
          );

          const streetBase = getI18n(loc.street || loc.address || loc.strasse);
          const streetNum  = loc.houseNumber || loc.streetNumber || loc.hausnummer || '';
          const street     = [streetBase, streetNum].filter(Boolean).join(' ').trim();

          locationsById[locId] = {
            id:     locId,
            name:   getI18n(loc.name || loc.title || loc.bezeichnung),
            street: street,
            zip:    String(loc.zip || loc.postalCode || loc.plz || '').trim(),
            city:   getI18n(loc.city || loc.town || loc.ort),
            lat:    !isNaN(rawLat) ? rawLat : null,
            lng:    !isNaN(rawLng) ? rawLng : null
          };
        });
      },
      error: function (xhr, status, fehler) {
        incomplete = true;
        console.warn('[fetchEventfrogLocations] Location-Nachladen fehlgeschlagen (HTTP ' + (xhr.status || status) + ':', fehler + ')');
      },
      complete: function () {
        pending -= 1;
        if (pending === 0) {
          callback(locationsById, incomplete);
        }
      }
    };

    if (apiKey) {
      ajaxOpts.headers = { 'Authorization': 'Bearer ' + apiKey };
    }

    $.ajax(ajaxOpts);
  });
}
