// ================================================================
// [C9] [C10] [C11] [C14] Eventfrog über den Cloudflare Worker
// LERNRELEVANZ: HOCH
// encodeURIComponent verpackt die Zieladresse als einen Parameter. Der Worker
// leitet die Anfrage weiter. Bei leerer Liste oder Fehler übernimmt Basel-
// Stadt. regionalDone ist nur bei der Karte gesetzt. Deren Ergebnisse
// fliessen separat zurück.
// ================================================================

import { fetchOpenDataBS } from './basel.js';
import { fetchEventfrogLocations } from './venues.js';
import { onEventsLoaded } from '../core/results.js';
import { apiKey, WORKER_PROXY_URL } from '../core/state.js';
import { getLocationIds, normalizeEventfrogEvents } from '../helpers/eventfrog.js';
import { filterEventsByOptions } from '../extras/filters.js';
import { todayInZurich } from '../helpers/format.js';
import { loadRemainingEventPages } from '../helpers/pagination.js';
import { showLoading, showAlert, hideAlert } from '../views/status.js';

export const EVENTFROG_EVENTS_URL = 'https://api.eventfrog.net/public/v1/events';

export function fetchEventfrog(search, regionalDone) {
  const { searchLat, searchLng, radius, category, eventDate, earliestTime } = search;
  // Wir behalten die Eingaben dieser Anfrage auch für einen möglichen Fallback.
  const options = { searchLat, searchLng, radius, category, eventDate, earliestTime };
  const pageSize = regionalDone ? 1000 : 100;
  const query = new URLSearchParams({
    lat: searchLat,
    lng: searchLng,
    r: radius,
    perPage: pageSize,
    // [C9] Bei späteren Terminen beginnen die ersten 100 Treffer am gewählten Tag.
    from: eventDate || todayInZurich()
  });
  const targetUrl = EVENTFROG_EVENTS_URL + '?' + query.toString();

  let wirdWeiterGeladen = false;
  let regionalIncomplete = false;

  function verarbeiteEventfrogEvents(rohdaten, locationsById) {
    const mode = regionalDone ? 'map' : 'list';
    const events = normalizeEventfrogEvents(rohdaten, locationsById, searchLat, searchLng, radius, mode);

    if (regionalDone) {
      regionalDone({ events: events, source: 'Eventfrog', failed: regionalIncomplete });
      return;
    }
    const matches = filterEventsByOptions(events, options);
    if (matches.length === 0) {
      console.info('[fetchEventfrog] Keine Events nach Filter. Versuche Fallback auf Open Data BS...');
      wirdWeiterGeladen = true;
      showAlert('Keine passenden Eventfrog-Treffer. Suche in Open Data Basel-Stadt.', 'info');
      fetchOpenDataBS(options);
      return;
    }

    onEventsLoaded(matches, 'eventfrog');
  }

  // [C9] [C10] Die API-Adresse ist ein Parameter des Workers. Ohne Kodierung
  // würde der Worker die &-Zeichen als eigene Parametergrenzen lesen.
  const ajaxOptions = {
    url: WORKER_PROXY_URL + encodeURIComponent(targetUrl),
    method: 'GET',
    dataType: 'json',
    timeout: 15000,
    beforeSend: function () {
      if (regionalDone) return;
      showLoading(true);
      hideAlert();
    },
    // [C9] Für die Karte laden wir weitere Seiten. Die Liste nutzt die erste Seite.
    success: async function (response) {
      let rohdaten = response && response.events ? response.events : [];
      if (regionalDone) {
        const batch = await loadRemainingEventPages(response, 'events', 'totalNumberOfResources',
          page => $.ajax({
            url: WORKER_PROXY_URL + encodeURIComponent(targetUrl + '&page=' + page),
            dataType: 'json', timeout: 15000, headers: ajaxOptions.headers
          }));
        rohdaten = batch.items;
        regionalIncomplete = batch.incomplete;
        if (!rohdaten.length) {
          regionalDone({ events: [], source: 'Eventfrog', failed: regionalIncomplete });
          return;
        }
      }

      if (!Array.isArray(rohdaten) || rohdaten.length === 0) {
        console.info('[fetchEventfrog] Eventfrog lieferte keine Events in response.events. Wechsle zu Open Data BS Fallback...');
        wirdWeiterGeladen = true;
        showAlert('Eventfrog liefert keine Events. Suche in Open Data Basel-Stadt.', 'info');
        fetchOpenDataBS(options);
        return;
      }

      // Manche Events verweisen auf denselben Veranstaltungsort.
      // Das Set verhindert doppelte Anfragen für dieselbe ID.
      const uniqueLocationIds = [];
      const seenLocationIds   = new Set();

      rohdaten.forEach(function (evt) {
        const ids = getLocationIds(evt);
        ids.forEach(function (rawId) {
          if (rawId === undefined || rawId === null) return;
          const idStr = String(rawId).trim();
          if (idStr && !seenLocationIds.has(idStr)) {
            seenLocationIds.add(idStr);
            uniqueLocationIds.push(idStr);
          }
        });
      });

      if (uniqueLocationIds.length > 0) {
        wirdWeiterGeladen = true;
        fetchEventfrogLocations(uniqueLocationIds, function (locationsById, incomplete) {
          if (incomplete && regionalDone) regionalIncomplete = true;
          if (incomplete && !regionalDone) {
            showAlert('Einige Veranstaltungsorte konnten nicht geladen werden.', 'warning');
          }
          verarbeiteEventfrogEvents(rohdaten, locationsById);
        });
      } else {
        verarbeiteEventfrogEvents(rohdaten, {});
      }
    },
    // [C11] Die Karte meldet unvollständige Daten. Die Liste startet den Ersatzabruf.
    error: function (xhr, status, fehler) {
      if (regionalDone) {
        regionalDone({ events: [], source: 'Eventfrog', failed: true });
        return;
      }
      console.info(
        '[fetchEventfrog] Anfrage fehlgeschlagen (HTTP ' + (xhr.status || status) + ': ' + fehler + '). ' +
        'Wechsle automatisch zu Open Data Basel-Stadt (Fallback)...'
      );
      wirdWeiterGeladen = true;
      showAlert(
        '<i class="bi bi-info-circle me-2"></i>' +
        'Eventfrog-API nicht erreichbar (HTTP ' + (xhr.status || status) + '). ' +
        'Automatisch umgeschaltet auf <strong>Open Data Basel-Stadt</strong>.',
        'info'
      );
      fetchOpenDataBS(options);
    },
    complete: function () {
      if (!regionalDone && !wirdWeiterGeladen) {
        showLoading(false);
      }
    }
  };

  if (apiKey) {
    ajaxOptions.headers = { 'Authorization': 'Bearer ' + apiKey };
  }

  $.ajax(ajaxOptions);
}
