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
export function computeTagStats(events) {
  const counts = new Map();

  (events || []).forEach(function (evt) {
    const seenInEvent = new Set();
    (evt.tags || []).forEach(function (tag) {
      const clean = String(tag || '').trim();
      const key   = clean.toLowerCase();
      if (!clean || seenInEvent.has(key)) return;
      seenInEvent.add(key);

      if (counts.has(key)) {
        counts.get(key).count += 1;
      } else {
        counts.set(key, { tag: clean, count: 1 });
      }
    });
  });

  return Array.from(counts.values()).sort(function (a, b) {
    const aSmartIdx = SMART_TAG_ORDER.indexOf(a.tag);
    const bSmartIdx = SMART_TAG_ORDER.indexOf(b.tag);
    if (aSmartIdx !== -1 && bSmartIdx !== -1) return aSmartIdx - bSmartIdx;
    if (aSmartIdx !== -1) return -1;
    if (bSmartIdx !== -1) return 1;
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

  const requiredLower = activeTags.map(function (t) { return t.toLowerCase(); });
  return events.filter(function (evt) {
    const evtTagsLower = (evt.tags || []).map(function (t) { return t.toLowerCase(); });
    return requiredLower.every(function (req) {
      return evtTagsLower.indexOf(req) !== -1;
    });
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
function compareNullableNumbers(aVal, bVal, descending) {
  const aValid = typeof aVal === 'number' && Number.isFinite(aVal);
  const bValid = typeof bVal === 'number' && Number.isFinite(bVal);

  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return descending ? (bVal - aVal) : (aVal - bVal);
}

/**
 * Sortiert ein Event-Array anhand aller 9 unterstützten Sortiermodi.
 *
 * @param {Array<Object>} events
 * @param {string} sortBy
 * @returns {Array<Object>}
 */
export function sortEvents(events, sortBy) {
  const copy = events.slice();

  copy.sort(function (a, b) {
    let cmp = 0;

    switch (sortBy) {
      case 'date-desc':
        cmp = compareNullableNumbers(a.beginTimestamp, b.beginTimestamp, true);
        break;
      case 'distance-asc':
        cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, false);
        break;
      case 'distance-desc':
        cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, true);
        break;
      case 'price-asc':
        cmp = compareNullableNumbers(a.priceNumeric, b.priceNumeric, false);
        break;
      case 'price-desc':
        cmp = compareNullableNumbers(a.priceNumeric, b.priceNumeric, true);
        break;
      case 'title-asc':
        cmp = String(a.title || '').localeCompare(String(b.title || ''), 'de-CH', { sensitivity: 'base' });
        break;
      case 'title-desc':
        cmp = String(b.title || '').localeCompare(String(a.title || ''), 'de-CH', { sensitivity: 'base' });
        break;
      case 'venue-asc': {
        const aVenue = String(a.venueName || '').trim();
        const bVenue = String(b.venueName || '').trim();
        if (!aVenue && !bVenue) cmp = 0;
        else if (!aVenue) cmp = 1;
        else if (!bVenue) cmp = -1;
        else cmp = aVenue.localeCompare(bVenue, 'de-CH', { sensitivity: 'base' });
        break;
      }
      case 'date-asc':
      default:
        cmp = compareNullableNumbers(a.beginTimestamp, b.beginTimestamp, false);
        break;
    }

    // Stabiler Tie-Breaker über Distanz, dann Titel
    if (cmp === 0) {
      cmp = compareNullableNumbers(a.distanceKm, b.distanceKm, false);
    }
    if (cmp === 0) {
      cmp = String(a.title || '').localeCompare(String(b.title || ''), 'de-CH', { sensitivity: 'base' });
    }
    return cmp;
  });

  return copy;
}
