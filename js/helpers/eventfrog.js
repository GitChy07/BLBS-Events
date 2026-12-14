// ================================================================
// [HILFSFUNKTION] [C5] Eventfrog-Daten vereinheitlichen
// LERNRELEVANZ: MITTEL
// map erzeugt für jedes Rohobjekt ein Anzeigeobjekt. Der Index i liefert bei
// fehlender ID eine Ersatznummer. Die Karte benötigt echte Koordinaten. Die
// Liste lässt auch Events ohne genaue Position zu.
// ================================================================

import { isInsideBlBsBbox, calculateDistance } from '../extras/distance.js';
import { extractEventfrogTags, buildUnifiedTags, mappeKategorie } from '../extras/tags.js';
import {
  getI18n,
  enforceHttpsUrl,
  normalizeEventUrl,
  parseTimestampMs,
  readEventDate,
  readEventStartTime,
  formatDatumBereich
} from './format.js';
import { parseNumericPrice, formatEventfrogPrice } from './prices.js';

// Eventfrog liefert je nach Event eine oder mehrere Orts-IDs.
export function getLocationIds(evt) {
  if (Array.isArray(evt.locationIds)) return evt.locationIds;
  if (evt.locationId) return [evt.locationId];
  return [];
}

// Die nachgeladene Adresse hat Vorrang vor den Ortsfeldern im Event.
function readVenue(evt, locationsById, lat, lng, radius) {
  const eventLocIds = getLocationIds(evt);

  let matchedLoc = null;
  for (let idx = 0; idx < eventLocIds.length; idx++) {
    const lid = String(eventLocIds[idx] || '').trim();
    if (lid && locationsById[lid]) {
      matchedLoc = locationsById[lid];
      break;
    }
  }

  let rawLat = NaN;
  let rawLng = NaN;

  if (matchedLoc && matchedLoc.lat !== null && matchedLoc.lng !== null) {
    rawLat = matchedLoc.lat;
    rawLng = matchedLoc.lng;
  } else {
    rawLat = parseFloat(evt.lat ?? evt.location?.lat ?? evt.latitude ?? 0);
    rawLng = parseFloat(evt.lng ?? evt.location?.lng ?? evt.longitude ?? 0);
  }

  const hasOwnCoords = !isNaN(rawLat) && !isNaN(rawLng) && (rawLat !== 0 || rawLng !== 0);

  let eventLat    = rawLat;
  let eventLng    = rawLng;
  let distanzWert = null;
  let distanceKm  = null;

  if (hasOwnCoords) {
    if (Number.isFinite(lat) && Number.isFinite(lng)) distanceKm = calculateDistance(lat, lng, eventLat, eventLng);
    distanzWert = distanceKm;
  } else {
    eventLat    = lat;
    eventLng    = lng;
    if (radius > 0) distanzWert = 'Im Umkreis (< ' + radius + ' km)';
  }

  const locAlias = getI18n(evt.locationAlias);
  let ort             = '–';
  let ortName         = '';
  let venueName       = '';
  let transportTarget = '';

  if (matchedLoc) {
    const locName   = matchedLoc.name || locAlias;
    const zipCity   = [matchedLoc.zip, matchedLoc.city].filter(Boolean).join(' ');
    ort             = [locName, matchedLoc.street, zipCity].filter(Boolean).join(', ') || '–';
    ortName         = locName || zipCity || ort;
    venueName       = matchedLoc.name || locAlias || zipCity || '';
    transportTarget = [matchedLoc.street, zipCity].filter(Boolean).join(', ') ||
                      [locName, zipCity].filter(Boolean).join(', ') ||
                      ortName;
  } else if (typeof evt.location === 'string') {
    ort             = evt.location.trim();
    ortName         = ort;
    venueName       = ort;
    transportTarget = ort;
  } else if (evt.location && typeof evt.location === 'object') {
    const locObjName = getI18n(evt.location.name);
    const locCity    = getI18n(evt.location.city);
    const locZip     = String(evt.location.zip || evt.location.postalCode || '').trim();
    const locStreet  = getI18n(evt.location.address || evt.location.street);
    const zipCity    = [locZip, locCity].filter(Boolean).join(' ');

    ortName         = locAlias || locObjName || zipCity || '';
    ort             = [locObjName || locAlias, locStreet, zipCity].filter(Boolean).join(', ') || '–';
    venueName       = locObjName || locAlias || locCity || '';
    transportTarget = [locStreet, zipCity].filter(Boolean).join(', ') || [ortName, zipCity].filter(Boolean).join(', ') || ort;
  } else if (locAlias || evt.locationName || evt.ort) {
    ort = locAlias || getI18n(evt.locationName || evt.ort);
    ortName = ort;
    venueName = ort;
    transportTarget = ort;
  }

  return {
    location: ort,
    locationName: ortName || ort,
    venueName: venueName || ortName || ort,
    transportTarget: transportTarget || ortName || ort,
    lat: eventLat,
    lng: eventLng,
    distance: distanzWert,
    distanceKm: distanceKm,
    hasOwnCoords: hasOwnCoords
  };
}

function readImageUrl(image) {
  if (typeof image === 'string') return image;
  return image?.url || '';
}

export function normalizeEventfrogEvents(rohdaten, locationsById, lat, lng, radius, mode) {
  const gemappt = rohdaten.map(function (evt, i) {
    const eventTitle = (evt.title && (evt.title.de || evt.title.en)) ||
                       getI18n(evt.title) ||
                       getI18n(evt.name) ||
                       getI18n(evt.bezeichnung) ||
                       'Unbekannter Event';

    const venue = readVenue(evt, locationsById, lat, lng, radius);

    const rawBegin       = evt.begin || evt.startDate || evt.datum || evt.date_start || '';
    const rawEnd         = evt.end   || evt.endDate   || '';
    const beginTimestamp = parseTimestampMs(rawBegin);
    const endTimestamp   = parseTimestampMs(rawEnd);

    // ?? behält 0 als gültigen Preis. || würde bei 0 zum Ersatzwert wechseln.
    const rawPriceInput = evt.lowestTicketPrice ?? evt.price ?? evt.preis ?? evt.ticketPrice;
    const priceNumeric = parseNumericPrice(rawPriceInput, evt.isFree === true);
    const preis        = formatEventfrogPrice(evt, priceNumeric);

    const organizer = getI18n(evt.organizerName) ||
                      (evt.organizer && getI18n(evt.organizer.name)) ||
                      getI18n(evt.veranstalter) ||
                      '';

    const shortDesc = (evt.shortDescription && (evt.shortDescription.de || evt.shortDescription.en)) ||
                      getI18n(evt.shortDescription) ||
                      '';
    const descHtml  = (evt.descriptionAsHTML && (evt.descriptionAsHTML.de || evt.descriptionAsHTML.en)) ||
                      getI18n(evt.descriptionAsHTML) ||
                      '';
    const descText  = getI18n(evt.description) ||
                      shortDesc ||
                      getI18n(evt.beschreibung) ||
                      '';

    const rawUrl = evt.emblemToShow?.url ||
                   evt.imageUrl ||
                   readImageUrl(evt.image) ||
                   readImageUrl(evt.images?.[0]) ||
                   evt.bild;
    const cleanImgUrl = enforceHttpsUrl(rawUrl);

    const eventUrl    = normalizeEventUrl(getI18n(evt.url) || evt.eventUrl || '');
    const presaleLink = normalizeEventUrl(getI18n(evt.presaleLink) || evt.ticketUrl || '');

    const isCancelled = evt.cancelled === true || evt.status === 'cancelled' || evt.isCancelled === true;

    const rawTags   = extractEventfrogTags(evt);
    const tags      = buildUnifiedTags(rawTags, {
      beginTimestamp: beginTimestamp,
      endTimestamp:   endTimestamp,
      priceNumeric:   priceNumeric,
      priceText:      preis
    });

    const rawKatText = rawTags.join(' ') + ' ' + eventTitle + ' ' + shortDesc;

    return {
      id:               evt.id || evt.eventId || ('ef-' + i),
      title:            eventTitle,
      date:             formatDatumBereich(rawBegin, rawEnd),
      beginTimestamp:   beginTimestamp,
      startDate: readEventDate(rawBegin),
      endDate: readEventDate(rawEnd),
      startTime:        readEventStartTime(rawBegin, beginTimestamp),
      endTime:          readEventStartTime(rawEnd, endTimestamp),
      // ... übernimmt alle Ortsfelder in das gemeinsame Eventobjekt.
      ...venue,
      category:         mappeKategorie(rawKatText),
      tags:             tags,
      price:            preis,
      priceNumeric:     priceNumeric,
      organizer:        organizer,
      minAge:           evt.minAge || evt.mindestalter || null,
      shortDescription: shortDesc,
      descriptionHtml:  descHtml,
      description:      descText,
      imageUrl:         cleanImgUrl,
      url:              eventUrl,
      presaleLink:      presaleLink,
      cancelled:        isCancelled
    };
  });

  if (mode === 'bookmarks') return gemappt;
  return gemappt.filter(function (evt) {
    if (evt.cancelled) return false;
    if (mode === 'map') return evt.hasOwnCoords;

    // Bounding-Box BL/BS: Events ausserhalb der Region herausfiltern
    if (evt.hasOwnCoords && evt.distanceKm !== null) {
      if (!isInsideBlBsBbox(evt.lat, evt.lng)) return false;
      // Die bestehende Eventfrog-Suche toleriert 25 % Abweichung beim Nachfiltern.
      return evt.distanceKm <= radius * 1.25;
    }
    return true;
  });
}
