// ================================================================
// [EXTRA] [C5] Kategorien und Tags
// LERNRELEVANZ: NIEDRIG
// Rohdaten und Datum liefern gemeinsame Filterbegriffe. Die inneren Funktionen
// dürfen auf die Sammlung der äusseren Funktion zugreifen. Das nennt man
// eine Closure.
// ================================================================

import { readTranslatedText } from '../helpers/format.js';

/**
 * Extrahiert mehrsprachige Event-Tags aus Eventfrog-Feldern
 * (categories, rubrics, tags, genre, category, rubric).
 *
 * @param {Object} record
 * @returns {Array<string>}
 */
export function extractEventfrogTags(record) {
  const tags = [];
  const fields = [record.categories, record.rubrics, record.tags, record.genre, record.category, record.rubric];

  function addTagText(text) {
    const clean = String(text || '').trim();
    if (clean && clean.length <= 40) {
      tags.push(clean);
    }
  }

  function resolveEntry(entry) {
    if (!entry) return;
    if (Array.isArray(entry)) {
      entry.forEach(resolveEntry);
      return;
    }
    if (typeof entry === 'string') {
      entry.split(',').forEach(addTagText);
      return;
    }
    if (typeof entry === 'object') {
      const resolved =
        entry.de ||
        entry.en ||
        (entry.name && (entry.name.de || entry.name.en || entry.name)) ||
        (entry.title && (entry.title.de || entry.title.en || entry.title)) ||
        readTranslatedText(entry.label) ||
        readTranslatedText(entry);
      if (typeof resolved === 'string') {
        addTagText(resolved);
      }
    }
  }

  fields.forEach(resolveEntry);
  return tags;
}

/**
 * Ergänzt smarte Auto-Tags ("Gratis", "Heute", "Wochenende", "Abends") und dedupliziert.
 *
 * @param {Array<string>} baseTags
 * @param {{beginTimestamp: number|null, endTimestamp: number|null, priceNumeric: number|null, priceText: string}} meta
 * @returns {Array<string>}
 */
export function buildUnifiedTags(baseTags, meta) {
  const seen   = new Set();
  const result = [];

  function pushUnique(tagName) {
    const clean = String(tagName || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  (baseTags || []).forEach(pushUnique);

  // Auto-Tag 1: Gratis
  if (meta.priceNumeric === 0 || /gratis|kostenlos|frei(er)?\s*eintritt/i.test(meta.priceText || '')) {
    pushUnique('Gratis');
  }

  if (meta.beginTimestamp !== null) {
    const start = new Date(meta.beginTimestamp);
    const end   = meta.endTimestamp !== null ? new Date(meta.endTimestamp) : start;
    const now   = new Date();

    // Auto-Tag 2: Heute (beginnt heute oder läuft heute)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const todayEnd   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    if (start.getTime() <= todayEnd && end.getTime() >= todayStart) {
      pushUnique('Heute');
    }

    // Auto-Tag 3: Wochenende (Freitag ab 17:00 Uhr bis Sonntag)
    const startDay  = start.getDay(); // 0 = So, 5 = Fr, 6 = Sa
    const startHour = start.getHours();
    const startsOnWeekend = startDay === 6 || startDay === 0 || (startDay === 5 && startHour >= 17);
    if (startsOnWeekend) {
      pushUnique('Wochenende');
    }

    // Auto-Tag 4: Abends (Startzeit ab 18:00 Uhr)
    if (startHour >= 18) {
      pushUnique('Abends');
    }
  }

  return result;
}

export function guessCategory(kategorie) {
  const k = String(kategorie || '').toLowerCase();
  if (/markt|dorf|fest|messe|weihnacht|herbstmesse|fasnacht|chilbi|flohmarkt/i.test(k)) return 'markets';
  if (/konzert|musik|party|club|dj|unterhaltung|session|festival|openair|gig|show/i.test(k)) return 'concerts';
  if (/kultur|theater|museum|familie|kinder|ausstellung|art basel|buchbasel|oper|kino|literatur|vortrag|sport|fussball|spiel|turnier/i.test(k)) return 'culture';
  return 'all';
}
