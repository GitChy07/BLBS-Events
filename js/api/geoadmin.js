// ================================================================
// [C9] [C10] [C14] Ort über GeoAdmin suchen
// LERNRELEVANZ: HOCH
// $.ajax sendet die data-Felder als GET-Parameter. jQuery liest JSON und ruft
// später success oder error auf. Auch HTTP 200 kann eine leere Liste
// liefern. parseGeoAdminLocation lässt nur BL und BS zu, darum ist keine
// weitere Kantonspriorisierung nötig.
// ================================================================

import { stripHtmlTags } from '../helpers/format.js';

/**
 * Prüft, ob ein Kanton-Code BL oder BS ist (case-insensitive).
 *
 * @param {string} kanton
 * @returns {boolean}
 */
function isBlBsKanton(kanton) {
  const k = String(kanton || '').trim().toUpperCase();
  return k === 'BL' || k === 'BS';
}

/**
 * Parst ein GeoAdmin-SearchServer-Ergebnis in ein sauberes Vorschlagsobjekt.
 * Gibt null zurück, wenn der Ort nicht in BL oder BS liegt.
 *
 * @param {Object} res
 * @returns {Object|null}
 */
function parseGeoAdminLocation(res) {
  if (!res || !res.attrs) return null;
  const attrs = res.attrs;
  const lat   = parseFloat(attrs.lat);
  const lon   = parseFloat(attrs.lon);
  if (isNaN(lat) || isNaN(lon)) return null;

  const cleanLabel  = stripHtmlTags(attrs.label || attrs.detail || '');
  // Der reguläre Ausdruck sucht zwei Grossbuchstaben in Klammern, etwa (BL).
  const kantonMatch = cleanLabel.match(/\(([A-Z]{2})\)/);
  const plzMatch    = cleanLabel.match(/\b(\d{4})\b/);
  const kanton      = kantonMatch ? kantonMatch[1] : '';

  // Nur BL und BS zulassen
  if (!isBlBsKanton(kanton)) return null;

  return {
    label:  cleanLabel,
    plz:    plzMatch ? plzMatch[1] : '',
    kanton: kanton,
    origin: attrs.origin || '',
    lat:    lat,
    lon:    lon
  };
}

// [C9] Dieselbe Anfrage dient der Suche und den Vorschlägen.
// onSuccess und onError sind Funktionen, die der Aufrufer mitgibt.
export function requestLocations(query, onSuccess, onError) {
  return $.ajax({
    url: 'https://api3.geo.admin.ch/rest/services/api/SearchServer',
    method: 'GET',
    timeout: 15000,
    dataType: 'json',
    data: {
      searchText: query,
      type: 'locations',
      origins: 'gg25,zipcode',
      limit: 8
    },
    success: function (antwort) {
      // map wandelt jeden Eintrag um. filter(Boolean) entfernt hier null.
      const results = antwort?.results || [];
      const locations = results.map(parseGeoAdminLocation).filter(Boolean);
      onSuccess(locations);
    },
    error: onError
  });
}
