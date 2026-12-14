// ================================================================
// [C9] [C10] [C11] [C14] Open Data Basel-Stadt
// LERNRELEVANZ: HOCH
// Die Liste wechselt bei Ausfall oder fehlenden Eventfrog-Treffern
// hierher. Die Karte fragt beide Quellen von Anfang an ab.
// Nur Termine mit Koordinaten erlauben eine Distanzberechnung.
// ================================================================

import { onEventsLoaded } from '../core/results.js';
import { normalizeBaselEvents } from '../helpers/basel.js';
import { filterEventsByOptions } from '../extras/filters.js';
import { todayInZurich } from '../helpers/format.js';
import { loadRemainingEventPages } from '../helpers/pagination.js';
import { showLoading, showAlert } from '../views/status.js';

export const BASEL_EVENTS_URL = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records';

export function fetchOpenDataBS(search, regionalDone) {
  const { searchLat, searchLng, radius, eventDate } = search;
  // [C9] Einzelner Veranstaltungstag für die Suche, sonst alle Tage ab heute.
  const dateFilter = eventDate
    ? "tag_datum = date'" + eventDate + "'"
    : "tag_datum >= date'" + todayInZurich() + "'";
  const url = BASEL_EVENTS_URL;
  const params = {
    limit: 100,
    where: dateFilter + " AND geo_point_2d IS NOT NULL",
    order_by: 'tag_datum, termin_key'
  };

  // Der optionale Callback gibt die Ergebnisse an die Karte zurück.
  const forMap = typeof regionalDone === 'function';
  if (!forMap) showLoading(true);

  $.ajax({
    url: url,
    method: 'GET',
    dataType: 'json',
    timeout: 15000,
    data: params,
    success: async function (antwort) {
      let rohdaten = antwort?.results || [];
      let incomplete = false;

      // [EXTRA] Bei weiteren Seiten überspringt offset bereits gelesene Zeilen.
      if (forMap) {
        const batch = await loadRemainingEventPages(antwort, 'results', 'total_count', function (page) {
          const offset = (page - 1) * params.limit;
          return $.ajax({
            url: url,
            dataType: 'json',
            timeout: 15000,
            data: { ...params, offset }
          });
        });
        rohdaten = batch.items;
        incomplete = batch.incomplete;
      }

      const events = normalizeBaselEvents(rohdaten, searchLat, searchLng, radius, forMap ? 'map' : 'list');
      if (forMap) {
        regionalDone({ events: events, source: 'Open Data Basel-Stadt', failed: incomplete });
        return;
      }

      const matches = filterEventsByOptions(events, search);
      // [C11] Keine Daten und keine passenden Daten sind zwei verschiedene Fälle.
      if (rohdaten.length === 0) {
        showAlert('Keine Events mit Standort in Open Data Basel-Stadt gefunden.', 'warning');
      } else if (matches.length === 0) {
        showAlert('Keine Events im Umkreis von ' + radius + ' km in BS gefunden. Bitte Radius, Kategorie, Datum oder Uhrzeit anpassen.', 'warning');
      } else {
        onEventsLoaded(matches, 'opendata-bs');
      }
    },
    error: function (xhr, status) {
      if (forMap) {
        regionalDone({ events: [], source: 'Open Data Basel-Stadt', failed: true });
        return;
      }
      showAlert('Events konnten nicht geladen werden (' + (xhr.status || status) + '). Bitte Internetverbindung prüfen.', 'danger');
    },
    complete: function () {
      if (!forMap) showLoading(false);
    }
  });
}
