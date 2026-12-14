// ================================================================
// [HILFSFUNKTION] [C5] Basler Datensätze vereinheitlichen
// LERNRELEVANZ: MITTEL
// forEach besucht jeden Datensatz. Ein return innerhalb des Callbacks
// überspringt nur diesen Eintrag. Eine Map gruppiert Einträge nach
// Titel und Ort, auf der Karte zusätzlich nach Startzeit.
// ================================================================

import { isInsideBlBsBbox, calculateDistance } from '../extras/distance.js';
import { buildUnifiedTags, mappeKategorie } from '../extras/tags.js';
import {
  enforceHttpsUrl,
  parseTimestampMs,
  readEventDate,
  readEventStartTime,
  formatDatum
} from './format.js';
import { parseNumericPrice } from './prices.js';

export function normalizeBaselEvents(rohdaten, searchLat, searchLng, radius, mode) {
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

    const hasOwnCoords = Boolean(eventLat && eventLng) && Number.isFinite(eventLat) && Number.isFinite(eventLng);
    if (!hasOwnCoords && mode !== 'bookmarks') return;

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

    const hasSearchLocation = Number.isFinite(searchLat) && Number.isFinite(searchLng);
    const distanz      = hasOwnCoords && hasSearchLocation ? calculateDistance(searchLat, searchLng, eventLat, eventLng) : null;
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
      scheduledDays: eintrag.tag_datum ? [readEventDate(eintrag.tag_datum)] : null,
      startDate: readEventDate(rawBegin),
      endDate: readEventDate(rawEnd),
      startTime:       readEventStartTime(rawBegin, beginTimestamp),
      endTime:         readEventStartTime(rawEnd, endTimestamp),
      location:        ortText,
      locationName:    ortName,
      venueName:       ortName || ortText,
      transportTarget: [strasse, 'Basel'].filter(Boolean).join(', ') || ortName,
      lat:             eventLat,
      lng:             eventLng,
      hasOwnCoords:    hasOwnCoords,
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

  if (mode === 'bookmarks') return gemappt;
  // Ein mehrtägiger Anlass kann pro Tag eine eigene Zeile haben.
  // Die Karte zeigt ihn einmal und behält alle Termine für den Datumsfilter.
  const uniqueEvents = new Map();
  for (const event of gemappt) {
    let key = event.title + '|' + event.location;
    if (mode === 'map') key += '|' + event.beginTimestamp;
    key = key.toLowerCase().trim();

    const existing = uniqueEvents.get(key);
    if (!existing) {
      uniqueEvents.set(key, event);
    } else if (existing.scheduledDays && event.scheduledDays) {
      existing.scheduledDays.push(...event.scheduledDays);
    }
  }

  return Array.from(uniqueEvents.values()).filter(function (evt) {
    if (mode === 'map') return true;
    if (!isInsideBlBsBbox(evt.lat, evt.lng)) return false;
    return evt.distanceKm <= radius;
  });
}
