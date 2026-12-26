// ================================================================
// [HILFSFUNKTION] [C5] Texte, Links und Datumswerte
// LERNRELEVANZ: MITTEL
// Beide Datenquellen liefern unterschiedliche Feldformen. readTranslatedText wählt eine
// Sprache. Für die Sortierung brauchen wir einen Zeitstempel, für die
// Anzeige ein lesbares Datum. ...zone kopiert die Optionen für die
// Zeitzone.
// ================================================================

export function stripHtmlTags(rawText) {
  return String(rawText || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function readTranslatedText(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') {
    return String(val.de || val.en || val.fr || val.it || Object.values(val)[0] || '').trim();
  }
  return String(val).trim();
}

export function enforceHttpsUrl(rawUrl) {
  return rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';
}

export function normalizeEventUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return 'https://eventfrog.ch' + s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

// Beide APIs erwarten JJJJ-MM-TT. sv-SE liefert diese Schreibweise,
// Europe/Zurich bestimmt den Tag, auch kurz nach Schweizer Mitternacht.
export function todayInZurich(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
}

export function parseTimestampMs(isoOrDate) {
  if (!isoOrDate) return null;
  const ms = Date.parse(String(isoOrDate));
  return Number.isFinite(ms) ? ms : null;
}

export function normalizeStartTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '';
}

function eventTimeZone(value) {
  // Zeitstempel mit Offset auf Schweizer Ortszeit umrechnen. Ohne Offset
  // gibt die Quelle bereits die lokale Uhrzeit an.
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? { timeZone: 'Europe/Zurich' } : {};
}

// [C5] Ein Datumsfeld liefert JJJJ-MM-TT. Auch die API-Daten brauchen
// dieses Format. Bei einem UTC-Zeitstempel kann es in Basel bereits morgen sein.
const swissDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' });

export function readEventDate(rawDate) {
  if (!rawDate || !Number.isFinite(Date.parse(rawDate))) return '';
  if (eventTimeZone(rawDate).timeZone) return swissDate.format(new Date(rawDate));
  // Ohne Zeitzone steht das lokale Datum bereits am Anfang des ISO-Texts.
  return String(rawDate).slice(0, 10);
}

export function readEventStartTime(rawStart, timestamp) {
  const match = String(rawStart).match(/[T ](\d{2}:\d{2})/i);
  if (!match || timestamp === null) return '';
  const zone = eventTimeZone(rawStart);
  if (!zone.timeZone) return normalizeStartTime(match[1]);
  return new Date(timestamp).toLocaleTimeString('de-CH', {
    ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
}

export function formatDate(isoString) {
  if (!isoString) return '–';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
      return d.toLocaleDateString('de-CH', { timeZone: 'UTC' });
    }
    return d.toLocaleString('de-CH', {
      ...eventTimeZone(isoString),
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
  } catch (e) {
    return String(isoString);
  }
}

export function formatDateRange(beginIso, endIso) {
  if (!beginIso && !endIso) return '–';
  if (!beginIso) return formatDate(endIso);
  if (!endIso) return formatDate(beginIso);

  try {
    const start = new Date(beginIso);
    const end   = new Date(endIso);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return formatDate(beginIso);
    }

    const sameDay = start.toLocaleDateString('de-CH', eventTimeZone(beginIso)) ===
                    end.toLocaleDateString('de-CH', eventTimeZone(endIso));
    const endTime = readEventStartTime(endIso, end.getTime());

    if (sameDay && endTime) {
      return formatDate(beginIso) + ' – ' + endTime + ' Uhr';
    }

    return formatDate(beginIso) + ' bis ' + formatDate(endIso);
  } catch (e) {
    return formatDate(beginIso);
  }
}
