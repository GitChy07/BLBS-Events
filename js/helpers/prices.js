// ================================================================
// [HILFSFUNKTION] [C5] Preise
// LERNRELEVANZ: MITTEL
// parseNumericPrice liefert einen Vergleichswert oder null.
// formatEventfrogPrice erstellt den Text für die Karte. Ein unbekannter
// Preis ist etwas anderes als gratis.
// ================================================================

import { readTranslatedText } from './format.js';

/**
 * Parst einen Preis in eine sortierbare Zahl (0 = gratis, Betrag = Zahl, null = unbekannt).
 *
 * @param {*} raw
 * @param {boolean} [isFreeFlag=false]
 * @returns {number|null}
 */
export function parseNumericPrice(raw, isFreeFlag) {
  if (isFreeFlag === true) return 0;
  if (raw === undefined || raw === null || raw === '') return null;

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw === 'object') {
    const objNum = raw.amount ?? raw.value ?? raw.price;
    if (objNum !== undefined && objNum !== null && Number.isFinite(Number(objNum))) {
      return Number(objNum);
    }
    raw = readTranslatedText(raw);
  }

  const str = String(raw).trim();
  if (!str || /^k\.?\s*a\.?$/i.test(str)) return null;
  if (/gratis|kostenlos|frei(er)?\s*eintritt|free/i.test(str)) return 0;

  const match = str.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const parsed = parseFloat(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

export function formatEventfrogPrice(evt, priceNumeric) {
  if (!evt) return 'k. A.';
  if (priceNumeric === 0) return 'Kostenlos';

  const raw = evt.lowestTicketPrice ?? evt.price ?? evt.preis ?? evt.ticketPrice;

  if (raw === undefined || raw === null || raw === '') return 'k. A.';

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return 'ab CHF ' + raw.toFixed(2);
  }

  if (typeof raw === 'object') {
    const numVal = raw.amount ?? raw.value ?? raw.price;
    const curr   = raw.currency || 'CHF';
    if (numVal !== undefined && numVal !== null && Number.isFinite(Number(numVal))) {
      const n = Number(numVal);
      return n === 0 ? 'Kostenlos' : 'ab ' + curr + ' ' + n.toFixed(2);
    }
    return readTranslatedText(raw) || 'k. A.';
  }

  return String(raw).trim() || 'k. A.';
}
