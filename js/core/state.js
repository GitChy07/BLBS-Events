// ================================================================
// [C1] [C2] Gemeinsamer Zustand der Suche
// LERNRELEVANZ: HOCH
// Alle Importe von appState zeigen auf dasselbe Objekt. const schützt die
// Bindung, einzelne Felder bleiben änderbar. events enthält alle Treffer,
// displayedEvents nur die aktuell sichtbaren in ihrer Reihenfolge. Ein
// Kartenindex gehört deshalb zu displayedEvents.
// ================================================================

function getApiKey() {
  if (
    typeof CONFIG !== 'undefined' &&
    CONFIG &&
    typeof CONFIG.EVENTFROG_API_KEY === 'string' &&
    CONFIG.EVENTFROG_API_KEY.trim() !== '' &&
    CONFIG.EVENTFROG_API_KEY !== 'DEIN_API_KEY_HIER'
  ) {
    return CONFIG.EVENTFROG_API_KEY.trim();
  }
  return '';
}

export const apiKey = getApiKey();

export const WORKER_PROXY_URL = 'https://blbs-event-proxy.mianizzda.workers.dev/?url=';
export const STORAGE_KEY      = 'blbsEventsState';
export const SMART_TAG_ORDER  = ['Heute', 'Abends', 'Wochenende', 'Gratis'];

export function defaultFilters() {
  return {
    radius: 10,
    category: 'all',
    eventDate: '',
    earliestTime: '',
    mapFilters: { category: 'all', eventDate: '', earliestTime: '' },
    sortBy: 'date-asc',
    activeTags: []
  };
}

export const appState = {
  ...defaultFilters(),
  lastQuery:        '',
  searchLat:        null,
  searchLng:        null,
  locationLabel:    '',
  lastSearchAt:     null,
  activeDatasource: '',
  events:           [],
  displayedEvents:  [],
  currentEvent:     null,
  bookmarks:        []
};
