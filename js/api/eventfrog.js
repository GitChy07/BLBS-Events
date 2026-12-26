// [C9] [C10] [C14] Eventfrog liefert Events und Veranstaltungsorte.
// Der Worker leitet die Anfrage an die kodierte Eventfrog-Adresse weiter.
import { apiKey, WORKER_PROXY_URL } from '../core/state.js';
import { getLocationIds, normalizeEventfrogEvents } from '../helpers/eventfrog.js';
import { readTranslatedText, todayInZurich } from '../helpers/format.js';
import { loadRemainingEventPages } from '../helpers/pagination.js';

const EVENTS_URL = 'https://api.eventfrog.net/public/v1/events';
const LOCATIONS_URL = 'https://api.eventfrog.net/public/v1/locations';

export async function loadEventfrogEvents(search, forMap = false) {
  const query = new URLSearchParams({
    lat: search.searchLat,
    lng: search.searchLng,
    r: search.radius,
    perPage: forMap ? 1000 : 100,
    from: search.eventDate || todayInZurich()
  });
  const url = EVENTS_URL + '?' + query;
  const firstPage = await requestEventfrog(url);
  const firstEvents = Array.isArray(firstPage?.events) ? firstPage.events : [];

  // Die Liste nutzt die erste Seite. Für die Karte laden wir weitere Seiten.
  const pages = forMap
    ? await loadRemainingEventPages(firstPage, 'events', 'totalNumberOfResources',
      page => requestEventfrog(url + '&page=' + page))
    : { items: firstEvents, incomplete: false };

  const { events, missingLocations } = await addEventLocations(pages.items, search, forMap ? 'map' : 'list');
  return {
    events,
    hasRecords: pages.items.length > 0,
    missingLocations,
    incomplete: pages.incomplete || missingLocations
  };
}

export async function loadEventfrogEventsById(ids) {
  const query = new URLSearchParams(ids.map(id => ['id', id]));
  const response = await requestEventfrog(EVENTS_URL + '?' + query, 10000);
  const wanted = new Set(ids);
  const records = (response.events || []).filter(event => wanted.has(String(event.id ?? event.eventId)));
  const search = { searchLat: null, searchLng: null, radius: 0 };
  const { events } = await addEventLocations(records, search, 'bookmarks');
  return events;
}

function requestEventfrog(url, timeout = 15000) {
  return $.ajax({
    url: WORKER_PROXY_URL + encodeURIComponent(url),
    method: 'GET',
    dataType: 'json',
    timeout,
    headers: apiKey ? { Authorization: 'Bearer ' + apiKey } : undefined
  });
}

async function addEventLocations(records, search, mode) {
  // Mehrere Events können denselben Veranstaltungsort haben. Ein Set entfernt doppelte IDs.
  const ids = new Set();
  for (const record of records) {
    for (const value of getLocationIds(record)) {
      const id = String(value ?? '').trim();
      if (id) ids.add(id);
    }
  }

  const { locations, incomplete } = await loadEventLocations([...ids]);
  const { searchLat, searchLng, radius } = search;
  const events = normalizeEventfrogEvents(records, locations, searchLat, searchLng, radius, mode);
  return { events, missingLocations: incomplete };
}

async function loadEventLocations(ids) {
  const requests = [];
  for (let start = 0; start < ids.length; start += 100) {
    const query = new URLSearchParams(ids.slice(start, start + 100).map(id => ['id', id]));
    requests.push(requestEventfrog(LOCATIONS_URL + '?' + query));
  }

  // Ein Ausfall soll die erfolgreichen Antworten der anderen Gruppen nicht verwerfen.
  const responses = await Promise.allSettled(requests);
  const locations = Object.create(null);
  let incomplete = false;
  for (const response of responses) {
    if (response.status === 'rejected') {
      incomplete = true;
      console.warn('[Eventfrog] Veranstaltungsorte konnten nicht geladen werden:', response.reason?.status);
      continue;
    }
    const data = response.value;
    const records = Array.isArray(data) ? data : data?.locations || data?.data || data?.items || [];
    if (records.length === 0) incomplete = true;
    for (const record of records) {
      if (!record || typeof record !== 'object') continue;
      const id = String(record.id || record.locationId || '').trim();
      if (id) locations[id] = readLocation(record, id);
    }
  }
  return { locations, incomplete };
}

function readLocation(record, id) {
  const geo = record.geo;
  const coordinates = record.coordinates;
  const lat = parseFloat(record.lat ?? record.latitude ?? geo?.lat ?? geo?.latitude ??
    coordinates?.lat ?? coordinates?.latitude);
  const lng = parseFloat(record.lng ?? record.lon ?? record.longitude ?? geo?.lng ?? geo?.lon ??
    geo?.longitude ?? coordinates?.lng ?? coordinates?.lon ?? coordinates?.longitude);
  const street = readTranslatedText(record.street || record.address || record.strasse);
  const houseNumber = record.houseNumber || record.streetNumber || record.hausnummer;

  return {
    id,
    name: readTranslatedText(record.name || record.title || record.bezeichnung),
    street: [street, houseNumber].filter(Boolean).join(' ').trim(),
    zip: String(record.zip || record.postalCode || record.plz || '').trim(),
    city: readTranslatedText(record.city || record.town || record.ort),
    lat: isNaN(lat) ? null : lat,
    lng: isNaN(lng) ? null : lng
  };
}
