// ================================================================
// [HILFSFUNKTION] [C5] Basler Datensätze vereinheitlichen
// LERNRELEVANZ: MITTEL
// forEach besucht jeden Datensatz. Ein return innerhalb des Callbacks
// überspringt nur diesen Eintrag. Eine Map gruppiert Einträge nach
// Titel und Ort, auf der Karte zusätzlich nach Startzeit.
// ================================================================

import { isInsideBlBsBbox, calculateDistance } from '../extras/distance.js';
import { buildUnifiedTags, guessCategory } from '../extras/tags.js';
import {
  enforceHttpsUrl,
  parseTimestampMs,
  readEventDate,
  readEventStartTime,
  formatDate
} from './format.js';
import { parseNumericPrice } from './prices.js';

export function normalizeBaselEvents(records, searchLat, searchLng, radius, mode) {
  const events = [];

  records.forEach(function (record, i) {
    let eventLat = null;
    let eventLng = null;

    if (record.geo_point_2d && typeof record.geo_point_2d === 'object') {
      eventLat = parseFloat(record.geo_point_2d.lat);
      eventLng = parseFloat(record.geo_point_2d.lon);
    } else if (record.geocoordinates && typeof record.geocoordinates === 'object') {
      eventLat = parseFloat(record.geocoordinates.lat);
      eventLng = parseFloat(record.geocoordinates.lon);
    } else if (record.latitude && record.longitude) {
      eventLat = parseFloat(record.latitude);
      eventLng = parseFloat(record.longitude);
    }

    const hasOwnCoords = Boolean(eventLat && eventLng) && Number.isFinite(eventLat) && Number.isFinite(eventLng);
    if (!hasOwnCoords && mode !== 'bookmarks') return;

    const titel = (
      record.name ||
      record.titel ||
      record.title ||
      record.bezeichnung ||
      record.veranstaltung_name ||
      ''
    ).trim();

    if (!titel || titel.toLowerCase() === 'unbekannter event') {
      return;
    }

    const rawBegin = record.datum_von ||
                     record.tag_datum ||
                     record.datum ||
                     record.beginn ||
                     record.datum_start ||
                     record.start_datum ||
                     '';
    const rawEnd = record.datum_bis || '';

    let dateText = '–';
    if (record.datum_von && record.datum_bis && record.datum_von !== record.datum_bis) {
      dateText = formatDate(record.datum_von) + ' bis ' + formatDate(record.datum_bis);
    } else {
      dateText = formatDate(rawBegin);
    }

    const beginTimestamp = parseTimestampMs(rawBegin);
    const endTimestamp   = parseTimestampMs(rawEnd);

    let strasse = (record.strasse_name_kanton || record.strasse || '').trim();
    if (record.eingang_hausnummer) {
      strasse += ' ' + String(record.eingang_hausnummer).trim();
    }

    let address = record.ort || record.veranstaltungsort || '';
    if (!address && strasse) {
      address = strasse + (record.wohnviertel_name ? ' (' + record.wohnviertel_name + ')' : ', Basel');
    } else if (!address) {
      address = record.gemeinde_name ? record.gemeinde_name : 'Basel-Stadt';
    }

    const placeName = record.ort || strasse || record.gemeinde_name || 'Basel';

    const categoryText = (
      record.kategorie_name ||
      record.kategorie_beschreibung ||
      record.kategorie ||
      record.category ||
      record.veranstaltungsart ||
      record.bemerkung ||
      ''
    );
    const category = guessCategory(categoryText + ' ' + titel);

    const beschreibung = (
      record.beschreibung ||
      record.description ||
      record.kategorie_beschreibung ||
      record.veranstaltung_bemerkung ||
      record.info_text_html ||
      record.bemerkung ||
      'Öffentliche Veranstaltung im Kanton Basel-Stadt.'
    ).trim();

    const imageUrl = enforceHttpsUrl(
      record.bild_url || record.image_url || record.bild || record.image || ''
    );

    const id = record.termin_key ||
               record.veranstaltung_key ||
               record.code ||
               record.id ||
               ('bs-' + i);

    const hasSearchLocation = Number.isFinite(searchLat) && Number.isFinite(searchLng);
    const distanceKm      = hasOwnCoords && hasSearchLocation ? calculateDistance(searchLat, searchLng, eventLat, eventLng) : null;
    const price    = record.eintrittspreise || record.eintrittspreis || 'k. A.';
    const priceNumeric = parseNumericPrice(price, false);

    const baseTags = [];
    if (record.kategorie_name) baseTags.push(String(record.kategorie_name).trim());
    if (record.veranstaltungsart) baseTags.push(String(record.veranstaltungsart).trim());

    const tags = buildUnifiedTags(baseTags, {
      beginTimestamp: beginTimestamp,
      endTimestamp:   endTimestamp,
      priceNumeric:   priceNumeric,
      priceText:      price
    });

    events.push({
      id:              id,
      title:           titel,
      date:            dateText,
      beginTimestamp:  beginTimestamp,
      scheduledDays: record.tag_datum ? [readEventDate(record.tag_datum)] : null,
      startDate: readEventDate(rawBegin),
      endDate: readEventDate(rawEnd),
      startTime:       readEventStartTime(rawBegin, beginTimestamp),
      endTime:         readEventStartTime(rawEnd, endTimestamp),
      location:        address,
      locationName:    placeName,
      venueName:       placeName || address,
      transportTarget: [strasse, 'Basel'].filter(Boolean).join(', ') || placeName,
      lat:             eventLat,
      lng:             eventLng,
      hasOwnCoords:    hasOwnCoords,
      category:        category,
      tags:            tags,
      price:           price,
      priceNumeric:    priceNumeric,
      minAge:          record.mindestalter || null,
      description:     beschreibung,
      imageUrl:        imageUrl,
      distance:        distanceKm,
      distanceKm:      distanceKm
    });
  });

  if (mode === 'bookmarks') return events;
  // Ein mehrtägiger Anlass kann pro Tag eine eigene Zeile haben.
  // Die Karte zeigt ihn einmal und behält alle Termine für den Datumsfilter.
  const uniqueEvents = new Map();
  for (const event of events) {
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
