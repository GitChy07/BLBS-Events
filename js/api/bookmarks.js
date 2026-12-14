import { BASEL_EVENTS_URL } from './basel.js';
import { EVENTFROG_EVENTS_URL } from './eventfrog.js';
import { fetchEventfrogLocations } from './venues.js';
import { apiKey, WORKER_PROXY_URL } from '../core/state.js';
import { normalizeBaselEvents } from '../helpers/basel.js';
import { getLocationIds, normalizeEventfrogEvents } from '../helpers/eventfrog.js';
import { loadRemainingEventPages } from '../helpers/pagination.js';

export async function loadLegacyBookmarks(ids) {
  // Alte Einträge haben keine Quellenangabe. Kurze IDs können auch Basler Termin-IDs sein.
  const eventfrogIds = ids.filter(id => /^\d{1,19}$/.test(id));
  const baselIds = ids.filter(id => /^\d{1,10}$/.test(id));
  const requests = [];

  for (let i = 0; i < eventfrogIds.length; i += 100) {
    requests.push(loadEventfrogBookmarks(eventfrogIds.slice(i, i + 100)));
  }
  for (let i = 0; i < baselIds.length; i += 100) {
    requests.push(loadBaselBookmarks(baselIds.slice(i, i + 100)));
  }

  const results = await Promise.allSettled(requests);
  return results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
}

async function loadEventfrogBookmarks(ids) {
  const query = new URLSearchParams(ids.map(id => ['id', id]));
  const response = await $.ajax({
    url: WORKER_PROXY_URL + encodeURIComponent(EVENTFROG_EVENTS_URL + '?' + query),
    dataType: 'json',
    timeout: 10000,
    headers: apiKey ? { Authorization: 'Bearer ' + apiKey } : undefined
  });
  const requested = new Set(ids);
  const events = (response.events || []).filter(event => requested.has(String(event.id ?? event.eventId)));
  const locationIds = [...new Set(events.flatMap(getLocationIds))];
  const locations = locationIds.length
    ? await new Promise(resolve => fetchEventfrogLocations(locationIds, resolve))
    : {};
  return normalizeEventfrogEvents(events, locations, null, null, 0, 'bookmarks');
}

async function loadBaselBookmarks(ids) {
  const where = ids.length === 1 ? 'termin_key = ' + ids[0] : 'termin_key in (' + ids.join(',') + ')';
  const limit = 100;
  function loadPage(page) {
    return $.ajax({
      url: BASEL_EVENTS_URL,
      dataType: 'json',
      timeout: 10000,
      data: { where, limit, offset: (page - 1) * limit, order_by: 'termin_key, tag_datum' }
    });
  }
  // Basel-Stadt kann für denselben Termin mehrere Zeilen liefern.
  const first = await loadPage(1);
  const { items } = await loadRemainingEventPages(first, 'results', 'total_count', loadPage);
  return normalizeBaselEvents(items, null, null, 0, 'bookmarks');
}
