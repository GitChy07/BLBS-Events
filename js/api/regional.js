// [C9] [C10] Die Karte lädt beide Eventquellen parallel für die ganze Region.
import { loadBaselEvents } from './basel.js';
import { loadEventfrogEvents } from './eventfrog.js';

export async function loadRegionalEvents() {
  const region = { searchLat: 47.47, searchLng: 7.64, radius: 32 };
  const sources = ['Eventfrog', 'Open Data Basel-Stadt'];
  const responses = await Promise.allSettled([
    loadEventfrogEvents(region, true),
    loadBaselEvents(region, true)
  ]);

  return responses.map(function (response, index) {
    const source = sources[index];
    if (response.status === 'rejected') return { source, events: [], failed: true };
    return { source, events: response.value.events, failed: response.value.incomplete };
  });
}
