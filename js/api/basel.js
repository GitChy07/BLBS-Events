// [C9] [C10] [C14] Anfrage für Open Data Basel-Stadt.
// tag_datum ist der konkrete Veranstaltungstag im Datensatz.
import { normalizeBaselEvents } from '../helpers/basel.js';
import { todayInZurich } from '../helpers/format.js';
import { loadRemainingEventPages } from '../helpers/pagination.js';

const EVENTS_URL = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100074/records';

export async function loadBaselEvents(search, forMap = false) {
  const { searchLat, searchLng, radius, eventDate } = search;
  const dateFilter = eventDate
    ? "tag_datum = date'" + eventDate + "'"
    : "tag_datum >= date'" + todayInZurich() + "'";
  const params = {
    limit: 100,
    where: dateFilter + ' AND geo_point_2d IS NOT NULL',
    order_by: 'tag_datum, termin_key'
  };

  const firstPage = await requestBasel(params);
  const pages = forMap
    ? await loadRemainingEventPages(firstPage, 'results', 'total_count',
      page => requestBasel({ ...params, offset: (page - 1) * params.limit }))
    : { items: firstPage?.results || [], incomplete: false };

  return {
    events: normalizeBaselEvents(pages.items, searchLat, searchLng, radius, forMap ? 'map' : 'list'),
    hasRecords: pages.items.length > 0,
    incomplete: pages.incomplete
  };
}

export async function loadBaselEventsById(ids) {
  const where = ids.length === 1 ? 'termin_key = ' + ids[0] : 'termin_key in (' + ids.join(',') + ')';
  const params = { where, limit: 100, order_by: 'termin_key, tag_datum' };
  const loadPage = page => requestBasel({ ...params, offset: (page - 1) * params.limit }, 10000);

  // Basel-Stadt kann für denselben Termin mehrere Datensätze liefern.
  const firstPage = await loadPage(1);
  const { items } = await loadRemainingEventPages(firstPage, 'results', 'total_count', loadPage);
  return normalizeBaselEvents(items, null, null, 0, 'bookmarks');
}

function requestBasel(data, timeout = 15000) {
  return $.ajax({ url: EVENTS_URL, method: 'GET', dataType: 'json', timeout, data });
}
