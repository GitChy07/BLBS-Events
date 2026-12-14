import { loadBaselEventsById } from './basel.js';
import { loadEventfrogEventsById } from './eventfrog.js';

// Ältere Einträge speichern nur die ID. Kurze IDs können auch Basler Termin-IDs sein.
export async function loadLegacyBookmarks(ids) {
  const eventfrogIds = ids.filter(id => /^\d{1,19}$/.test(id));
  const baselIds = ids.filter(id => /^\d{1,10}$/.test(id));
  const requests = [];

  for (let i = 0; i < eventfrogIds.length; i += 100) {
    requests.push(loadEventfrogEventsById(eventfrogIds.slice(i, i + 100)));
  }
  for (let i = 0; i < baselIds.length; i += 100) {
    requests.push(loadBaselEventsById(baselIds.slice(i, i + 100)));
  }

  const responses = await Promise.allSettled(requests);
  return responses.flatMap(response => response.status === 'fulfilled' ? response.value : []);
}
