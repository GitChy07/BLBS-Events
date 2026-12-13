// ================================================================
// [HILFSFUNKTION] [C5] Basler Datensätze vereinheitlichen
// LERNRELEVANZ: MITTEL
// forEach besucht jeden Datensatz. Ein return innerhalb des Callbacks
// überspringt nur diesen Eintrag. Das Set verhindert doppelte Einträge nach
// Titel und Ort, auf der Karte zusätzlich nach Startzeit.
// ================================================================

import { isInsideBlBsBbox, calculateDistance } from '../extras/distance.js';
import { buildUnifiedTags, mappeKategorie } from '../extras/tags.js';
import {
  enforceHttpsUrl,
  parseTimestampMs,
  readEventStartTime,
  formatDatum
} from './format.js';
import { parseNumericPrice } from './prices.js';

export function normalizeBaselEvents(rohdaten, searchLat, searchLng, radius, category, forMap) {
  const gemappt = [];

  rohdaten.forEach(function (eintrag, i) {
    let eventLat = null;
    let eventLng = null;

    if (eintrag.geo_point_2d && typeof eintrag.geo_point_2d === 'object') {
      eventLat = parseFloat(eintrag.geo_point_2d.lat);
      eventLng = parseFloat(eintrag.geo_point_2d.lon);
    } else if (eintrag.geocoordinates && typeof eintrag.geocoordinates === 'object') {
      eventLat = parseFloat(eintrag.geocoordinates.lat);
      eventLng = parseFloat(eintrag.geocoordinates.lon);
    } else if (eintrag.latitude && eintrag.longitude) {
      eventLat = parseFloat(eintrag.latitude);
      eventLng = parseFloat(eintrag.longitude);
    }

    if (!eventLat || !eventLng || isNaN(eventLat) || isNaN(eventLng) || (eventLat === 0 && eventLng === 0)) {
      return;
    }

    const titel = (
      eintrag.name ||
      eintrag.titel ||
      eintrag.title ||
      eintrag.bezeichnung ||
      eintrag.veranstaltung_name ||
      ''
    ).trim();

    if (!titel || titel.toLowerCase() === 'unbekannter event') {
      return;
    }

    const rawBegin = eintrag.datum_von ||
                     eintrag.tag_datum ||
                     eintrag.datum ||
                     eintrag.beginn ||
                     eintrag.datum_start ||
                     eintrag.start_datum ||
                     '';
    const rawEnd = eintrag.datum_bis || '';

    let datumText = '–';
    if (eintrag.datum_von && eintrag.datum_bis && eintrag.datum_von !== eintrag.datum_bis) {
      datumText = formatDatum(eintrag.datum_von) + ' bis ' + formatDatum(eintrag.datum_bis);
    } else {
      datumText = formatDatum(rawBegin);
    }

    const beginTimestamp = parseTimestampMs(rawBegin);
    const endTimestamp   = parseTimestampMs(rawEnd);

    let strasse = (eintrag.strasse_name_kanton || eintrag.strasse || '').trim();
    if (eintrag.eingang_hausnummer) {
      strasse += ' ' + String(eintrag.eingang_hausnummer).trim();
    }

    let ortText = eintrag.ort || eintrag.veranstaltungsort || '';
    if (!ortText && strasse) {
      ortText = strasse + (eintrag.wohnviertel_name ? ' (' + eintrag.wohnviertel_name + ')' : ', Basel');
    } else if (!ortText) {
      ortText = eintrag.gemeinde_name ? eintrag.gemeinde_name : 'Basel-Stadt';
    }

    const ortName = eintrag.ort || strasse || eintrag.gemeinde_name || 'Basel';

    const rawKat = (
      eintrag.kategorie_name ||
      eintrag.kategorie_beschreibung ||
      eintrag.kategorie ||
      eintrag.category ||
      eintrag.veranstaltungsart ||
      eintrag.bemerkung ||
      ''
    );
    const kategorieMapped = mappeKategorie(rawKat + ' ' + titel);

    const beschreibung = (
      eintrag.beschreibung ||
      eintrag.description ||
      eintrag.kategorie_beschreibung ||
      eintrag.veranstaltung_bemerkung ||
      eintrag.info_text_html ||
      eintrag.bemerkung ||
      'Öffentliche Veranstaltung im Kanton Basel-Stadt.'
    ).trim();

    const bildUrl = enforceHttpsUrl(
      eintrag.bild_url || eintrag.image_url || eintrag.bild || eintrag.image || ''
    );

    const id = eintrag.termin_key ||
               eintrag.veranstaltung_key ||
               eintrag.code ||
               eintrag.id ||
               ('bs-' + i);

    const distanz      = calculateDistance(searchLat, searchLng, eventLat, eventLng);
    const preisText    = eintrag.eintrittspreise || eintrag.eintrittspreis || 'k. A.';
    const priceNumeric = parseNumericPrice(preisText, false);

    const baseTags = [];
    if (eintrag.kategorie_name) baseTags.push(String(eintrag.kategorie_name).trim());
    if (eintrag.veranstaltungsart) baseTags.push(String(eintrag.veranstaltungsart).trim());

    const tags = buildUnifiedTags(baseTags, {
      beginTimestamp: beginTimestamp,
      endTimestamp:   endTimestamp,
      priceNumeric:   priceNumeric,
      priceText:      preisText
    });

    gemappt.push({
      id:              id,
      title:           titel,
      date:            datumText,
      beginTimestamp:  beginTimestamp,
      startTime:       readEventStartTime(rawBegin, beginTimestamp),
      location:        ortText,
      locationName:    ortName,
      venueName:       ortName || ortText,
      transportTarget: [strasse, 'Basel'].filter(Boolean).join(', ') || ortName,
      lat:             eventLat,
      lng:             eventLng,
      category:        kategorieMapped,
      tags:            tags,
      price:           preisText,
      priceNumeric:    priceNumeric,
      minAge:          eintrag.mindestalter || null,
      description:     beschreibung,
      imageUrl:        bildUrl,
      distance:        distanz,
      distanceKm:      distanz
    });
  });

  const gesehen      = new Set();
  const dedupliziert = [];

  gemappt.forEach(function (evt) {
    const schluessel = (evt.title + '|' + evt.location +
      (forMap ? '|' + evt.beginTimestamp : '')).toLowerCase().trim();
    if (!gesehen.has(schluessel)) {
      gesehen.add(schluessel);
      dedupliziert.push(evt);
    }
  });

  return dedupliziert.filter(function (evt) {
    if (forMap) return true;
    if (!isInsideBlBsBbox(evt.lat, evt.lng)) return false;
    const passtKat = category === 'all' || evt.category === category;
    const passtRad = evt.distanceKm <= radius;
    return passtKat && passtRad;
  });
}
