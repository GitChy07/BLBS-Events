// ================================================================
// [EXTRA] [C5] Tags kombinieren und Treffer sortieren
// LERNRELEVANZ: NIEDRIG
// every verlangt alle gewählten Tags. sort vergleicht je zwei Werte, ein
// negatives Ergebnis setzt den ersten vor den zweiten. Sortieren braucht
// keine neue Anfrage.
// ================================================================

import { SMART_TAG_ORDER } from '../core/state.js';

// ================================================================
// [C5] Gemeinsame Filter für die Suche und die Karte
// LERNRELEVANZ: HOCH
// filter erstellt ein neues Array. Jeder aktive Filter muss passen.
// Ein frühes return false schliesst nur das gerade geprüfte Event aus.
// ================================================================
export function filterEventsByOptions(events, { category, eventDate, earliestTime }) {
  return events.filter(function (event) {
    if (category && category !== 'all' && event.category !== category) return false;

    if (eventDate) {
      // Basel-Stadt liefert einzelne Veranstaltungstage, auch mit Pausen.
      if (event.scheduledDays) {
        if (!event.scheduledDays.includes(eventDate)) return false;
      } else {
        // Bei einem durchgehenden Event zählen auch Tage zwischen Start und Ende.
        const lastDay = event.endDate || event.startDate;
        if (!event.startDate || eventDate < event.startDate || eventDate > lastDay) return false;
      }
    }

    // HH:MM ist direkt vergleichbar. Ohne bekannte Startzeit kann ein Event
    // eine vorgegebene Mindestzeit nicht nachweislich erfüllen.
    if (earliestTime && (!event.startTime || event.startTime < earliestTime)) return false;
    return true;
  });
}

/**
 * Zählt alle eindeutigen Tags über alle aktuell geladenen Basis-Events.
 *
 * @param {Array<Object>} events
 * @returns {Array<{tag: string, count: number}>}
 */
export function countTags(events) {
  const counts = new Map();

  for (const event of events || []) {
    const seenInEvent = new Set();
    for (const tag of event.tags || []) {
      const label = String(tag || '').trim();
      const key = label.toLowerCase();
      if (!label || seenInEvent.has(key)) continue;
      seenInEvent.add(key);

      if (!counts.has(key)) counts.set(key, { tag: label, count: 0 });
      counts.get(key).count++;
    }
  }

  return Array.from(counts.values()).sort(function (a, b) {
    const priorityA = SMART_TAG_ORDER.indexOf(a.tag);
    const priorityB = SMART_TAG_ORDER.indexOf(b.tag);
    if (priorityA !== priorityB) {
      if (priorityA === -1) return 1;
      if (priorityB === -1) return -1;
      return priorityA - priorityB;
    }
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag, 'de-CH', { sensitivity: 'base' });
  });
}

/**
 * Filtert Events nach aktiven Tags (Mehrfachauswahl als UND-Verknüpfung).
 *
 * @param {Array<Object>} events
 * @param {Array<string>} activeTags
 * @returns {Array<Object>}
 */
export function filterEventsByTags(events, activeTags) {
  if (!Array.isArray(activeTags) || activeTags.length === 0) {
    return events.slice();
  }

  const wantedTags = activeTags.map(tag => tag.toLowerCase());
  return events.filter(function (event) {
    const eventTags = (event.tags || []).map(tag => tag.toLowerCase());
    return wantedTags.every(tag => eventTags.includes(tag));
  });
}

/**
 * Vergleicht zwei nullable Zahlenwerte; null landet immer am Ende.
 *
 * @param {number|null} aVal
 * @param {number|null} bVal
 * @param {boolean} descending
 * @returns {number}
 */
function compareNumbers(aVal, bVal, descending) {
  const aValid = typeof aVal === 'number' && Number.isFinite(aVal);
  const bValid = typeof bVal === 'number' && Number.isFinite(bVal);

  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return descending ? (bVal - aVal) : (aVal - bVal);
}

const NUMBER_SORTS = new Map([
  ['date-asc', { field: 'beginTimestamp', descending: false }],
  ['date-desc', { field: 'beginTimestamp', descending: true }],
  ['distance-asc', { field: 'distanceKm', descending: false }],
  ['distance-desc', { field: 'distanceKm', descending: true }],
  ['price-asc', { field: 'priceNumeric', descending: false }],
  ['price-desc', { field: 'priceNumeric', descending: true }]
]);

function compareText(first, second) {
  return String(first || '').localeCompare(String(second || ''), 'de-CH', { sensitivity: 'base' });
}

function compareByOrder(a, b, sortBy) {
  if (sortBy === 'title-asc') return compareText(a.title, b.title);
  if (sortBy === 'title-desc') return compareText(b.title, a.title);
  if (sortBy === 'venue-asc') {
    const firstVenue = String(a.venueName || '').trim();
    const secondVenue = String(b.venueName || '').trim();
    if (!firstVenue && !secondVenue) return 0;
    if (!firstVenue) return 1;
    if (!secondVenue) return -1;
    return compareText(firstVenue, secondVenue);
  }

  const { field, descending } = NUMBER_SORTS.get(sortBy) || NUMBER_SORTS.get('date-asc');
  return compareNumbers(a[field], b[field], descending);
}

export function sortEvents(events, sortBy) {
  return events.slice().sort(function (a, b) {
    const order = compareByOrder(a, b, sortBy);
    if (order !== 0) return order;

    // Bei Gleichstand entscheidet zuerst die Distanz und danach der Titel.
    const distanceOrder = compareNumbers(a.distanceKm, b.distanceKm, false);
    return distanceOrder || compareText(a.title, b.title);
  });
}
