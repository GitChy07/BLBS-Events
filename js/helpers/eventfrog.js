// ================================================================
// [HILFSFUNKTION] [C5] Eventfrog-Daten vereinheitlichen
// LERNRELEVANZ: MITTEL
// map erzeugt für jedes Rohobjekt ein Anzeigeobjekt. Der Index i liefert bei
// fehlender ID eine Ersatznummer. Die Karte benötigt echte Koordinaten. Die
// Liste lässt auch Events ohne genaue Position zu.
// ================================================================

import { isInsideBlBsBbox, calculateDistance } from '../extras/distance.js';
import { extractEventfrogTags, buildUnifiedTags, guessCategory } from '../extras/tags.js';
import {
  readTranslatedText,
  enforceHttpsUrl,
  normalizeEventUrl,
  parseTimestampMs,
  readEventDate,
  readEventStartTime,
  formatDateRange
} from './format.js';
import { parseNumericPrice, formatEventfrogPrice } from './prices.js';

// Eventfrog liefert je nach Event eine oder mehrere Orts-IDs.
export function getLocationIds(record) {
  if (Array.isArray(record.locationIds)) return record.locationIds;
  if (record.locationId) return [record.locationId];
  return [];
}

// Die nachgeladene Adresse hat Vorrang vor den Ortsfeldern im Event.
function readVenue(record, locationsById, searchLat, searchLng, radius) {
  let venue;
  for (const value of getLocationIds(record)) {
    const id = String(value || '').trim();
    if (!id || !locationsById[id]) continue;
    venue = locationsById[id];
    break;
  }

  const hasVenueCoords = venue && venue.lat !== null && venue.lng !== null;
  const lat = hasVenueCoords ? venue.lat : parseFloat(record.lat ?? record.location?.lat ?? record.latitude ?? 0);
  const lng = hasVenueCoords ? venue.lng : parseFloat(record.lng ?? record.location?.lng ?? record.longitude ?? 0);
  const hasOwnCoords = !isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0);
  const hasSearchCoords = Number.isFinite(searchLat) && Number.isFinite(searchLng);
  const distanceKm = hasOwnCoords && hasSearchCoords ? calculateDistance(searchLat, searchLng, lat, lng) : null;
  const distance = !hasOwnCoords && radius > 0 ? 'Im Umkreis (< ' + radius + ' km)' : distanceKm;

  return {
    ...readVenueAddress(record, venue),
    lat: hasOwnCoords ? lat : searchLat,
    lng: hasOwnCoords ? lng : searchLng,
    distance,
    distanceKm,
    hasOwnCoords
  };
}

function readVenueAddress(record, venue) {
  const alias = readTranslatedText(record.locationAlias);
  if (venue) {
    const name = venue.name || alias;
    const city = [venue.zip, venue.city].filter(Boolean).join(' ');
    const address = [name, venue.street, city].filter(Boolean).join(', ') || '–';
    const locationName = name || city || address;
    return {
      location: address,
      locationName,
      venueName: locationName,
      transportTarget: [venue.street, city].filter(Boolean).join(', ') || locationName
    };
  }

  const place = record.location;
  if (place && typeof place === 'object') {
    const name = readTranslatedText(place.name);
    const city = readTranslatedText(place.city);
    const zip = String(place.zip || place.postalCode || '').trim();
    const street = readTranslatedText(place.address || place.street);
    const zipCity = [zip, city].filter(Boolean).join(' ');
    const address = [name || alias, street, zipCity].filter(Boolean).join(', ') || '–';
    const locationName = alias || name || zipCity || address;
    return {
      location: address,
      locationName,
      venueName: name || alias || city || locationName,
      transportTarget: [street, zipCity].filter(Boolean).join(', ') || locationName
    };
  }

  let label = '–';
  if (typeof place === 'string') {
    label = place.trim();
  } else if (alias || record.locationName || record.ort) {
    label = alias || readTranslatedText(record.locationName || record.ort);
  }
  return { location: label, locationName: label, venueName: label, transportTarget: label };
}

function readImageUrl(image) {
  if (typeof image === 'string') return image;
  return image?.url || '';
}

export function normalizeEventfrogEvents(records, locationsById, lat, lng, radius, mode) {
  const events = records.map(function (record, i) {
    const eventTitle = (record.title && (record.title.de || record.title.en)) ||
                       readTranslatedText(record.title) ||
                       readTranslatedText(record.name) ||
                       readTranslatedText(record.bezeichnung) ||
                       'Unbekannter Event';

    const venue = readVenue(record, locationsById, lat, lng, radius);

    const rawBegin       = record.begin || record.startDate || record.datum || record.date_start || '';
    const rawEnd         = record.end   || record.endDate   || '';
    const beginTimestamp = parseTimestampMs(rawBegin);
    const endTimestamp   = parseTimestampMs(rawEnd);

    // ?? behält 0 als gültigen Preis. || würde bei 0 zum Ersatzwert wechseln.
    const rawPrice = record.lowestTicketPrice ?? record.price ?? record.preis ?? record.ticketPrice;
    const priceNumeric = parseNumericPrice(rawPrice, record.isFree === true);
    const preis        = formatEventfrogPrice(record, priceNumeric);

    const organizer = readTranslatedText(record.organizerName) ||
                      (record.organizer && readTranslatedText(record.organizer.name)) ||
                      readTranslatedText(record.veranstalter) ||
                      '';

    const shortDescription = (record.shortDescription && (record.shortDescription.de || record.shortDescription.en)) ||
                      readTranslatedText(record.shortDescription) ||
                      '';
    const descriptionHtml  = (record.descriptionAsHTML && (record.descriptionAsHTML.de || record.descriptionAsHTML.en)) ||
                      readTranslatedText(record.descriptionAsHTML) ||
                      '';
    const description  = readTranslatedText(record.description) ||
                      shortDescription ||
                      readTranslatedText(record.beschreibung) ||
                      '';

    const rawUrl = record.emblemToShow?.url ||
                   record.imageUrl ||
                   readImageUrl(record.image) ||
                   readImageUrl(record.images?.[0]) ||
                   record.bild;
    const imageUrl = enforceHttpsUrl(rawUrl);

    const eventUrl    = normalizeEventUrl(readTranslatedText(record.url) || record.eventUrl || '');
    const presaleLink = normalizeEventUrl(readTranslatedText(record.presaleLink) || record.ticketUrl || '');

    const isCancelled = record.cancelled === true || record.status === 'cancelled' || record.isCancelled === true;

    const rawTags   = extractEventfrogTags(record);
    const tags      = buildUnifiedTags(rawTags, {
      beginTimestamp: beginTimestamp,
      endTimestamp:   endTimestamp,
      priceNumeric:   priceNumeric,
      priceText:      preis
    });

    const categoryText = rawTags.join(' ') + ' ' + eventTitle + ' ' + shortDescription;

    return {
      id:               record.id || record.eventId || ('ef-' + i),
      title:            eventTitle,
      date:             formatDateRange(rawBegin, rawEnd),
      beginTimestamp:   beginTimestamp,
      startDate: readEventDate(rawBegin),
      endDate: readEventDate(rawEnd),
      startTime:        readEventStartTime(rawBegin, beginTimestamp),
      endTime:          readEventStartTime(rawEnd, endTimestamp),
      // ... übernimmt alle Ortsfelder in das gemeinsame Eventobjekt.
      ...venue,
      category:         guessCategory(categoryText),
      tags:             tags,
      price:            preis,
      priceNumeric:     priceNumeric,
      organizer:        organizer,
      minAge:           record.minAge || record.mindestalter || null,
      shortDescription: shortDescription,
      descriptionHtml:  descriptionHtml,
      description:      description,
      imageUrl:         imageUrl,
      url:              eventUrl,
      presaleLink:      presaleLink,
      cancelled:        isCancelled
    };
  });

  if (mode === 'bookmarks') return events;
  return events.filter(function (record) {
    if (record.cancelled) return false;
    if (mode === 'map') return record.hasOwnCoords;

    // Bounding-Box BL/BS: Events ausserhalb der Region herausfiltern
    if (record.hasOwnCoords && record.distanceKm !== null) {
      if (!isInsideBlBsBbox(record.lat, record.lng)) return false;
      // Die bestehende Eventfrog-Suche toleriert 25 % Abweichung beim Nachfiltern.
      return record.distanceKm <= radius * 1.25;
    }
    return true;
  });
}
