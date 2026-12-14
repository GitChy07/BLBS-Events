// ================================================================
// [EXTRA] [C6] [C9] [C11] [C14] Karte beim ersten Tabwechsel laden
// LERNRELEVANZ: NIEDRIG
// Bootstrap meldet den sichtbaren Tab. Promise.all startet mit drei Anfragen,
// liefert die Antworten in Eingabereihenfolge und scheitert bei einem
// Fehler. catch zeigt dann eine Meldung. finally setzt den Ladestatus immer
// zurück. Die Karte lädt ihre Events unabhängig von der Liste.
// ================================================================

import { appState } from '../../core/state.js';
import { fillMissingBookmarkDetails, saveStateToStorage } from '../../core/storage.js';
import { filterEventsByOptions } from '../filters.js';
import { loadRegionalEvents } from '../../api/regional.js';
import { findCanton, closestBoundaryPoint } from './geometry.js';
import { closeMapPin, createEventPin } from './pins.js';
import { buildStyle } from './style.js';

const maplibre = window.maplibregl;

const baseStyleUrl = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json';

const overviewPadding = 30;
const $status = $('#mapStatus');
const $overview = $('#mapOverviewBtn');
const $coordinates = $('#mapCoordinates');
const mapContainer = document.getElementById('eventMap');
let assets;
let map;
let loading = false;
let events = [];
let renderPins;

let regionalLoading = false;
let regionalLoaded = false;
let regionalWarning = '';

// [EXTRA] [C6] [C7] [C14] [C17] [C18] Filter für die ganze Region.
// Die Optionen stammen aus der Suche. Die Auswahl bleibt je Ansicht getrennt.
export function initMapFilters() {
  const filters = appState.mapFilters;
  $('#mapCategory').append($('#categorySelect option').clone()).val(filters.category);
  $('#mapDate').val(filters.eventDate);
  $('#mapEarliestTime').val(filters.earliestTime);

  $('#mapFilters').on('change', 'select, input', updateMapFilters);
  $('#resetMapFilters').on('click', function () {
    $('#mapCategory').val('all');
    $('#mapDate, #mapEarliestTime').val('');
    updateMapFilters();
  });
}

function updateMapFilters() {
  if (!document.getElementById('mapDate').reportValidity()) return;
  appState.mapFilters = {
    category: $('#mapCategory').val(),
    eventDate: $('#mapDate').val(),
    earliestTime: $('#mapEarliestTime').val()
  };
  saveStateToStorage(appState);
  // Während die Karte lädt, gibt es noch keine Funktion für die Marker.
  // Der erste Aufruf nach dem Laden verwendet bereits die neue Auswahl.
  renderPins?.();
}

async function refreshRegionalEvents() {
  if (regionalLoading || regionalLoaded) return;
  regionalLoading = true;
  $('#mapEventCount').text('Events für Basel-Landschaft und Basel-Stadt werden geladen …');
  try {
    const results = await loadRegionalEvents();
    // result => result.failed ist die Kurzform von function (result) { return result.failed; }.
    const failures = results.filter(result => result.failed).map(result => result.source);
    regionalLoaded = !failures.length;
    regionalWarning = failures.length ? ' Datenlage unvollständig: ' + failures.join(', ') + '.' : '';
    const seen = new Set();
    // flatMap vereint die beiden Eventlisten. Das Set erkennt doppelte Treffer.
    events = results.flatMap(result => result.events).filter(function (event) {
      const key = [event.title, event.beginTimestamp, event.lat?.toFixed(4), event.lng?.toFixed(4)]
        .join('|').toLowerCase().trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (fillMissingBookmarkDetails(appState, events)) saveStateToStorage(appState);
  } catch (error) {
    regionalWarning = ' Die Eventdaten konnten nicht geladen werden.';
  } finally {
    regionalLoading = false;
    if (mapContainer.clientWidth) renderPins?.();
  }
}
document.getElementById('mapTab').addEventListener('hidden.bs.tab', function () {
  closeMapPin();
});

document.getElementById('mapTab').addEventListener('shown.bs.tab', async function () {
  if (map) {
    map.resize();
    renderPins?.();
    refreshRegionalEvents();
    return;
  }
  if (loading) return;
  if (!maplibre) {
    showError('Die Kartenbibliothek konnte nicht geladen werden. Lade die Seite erneut.');
    return;
  }

  loading = true;
  $status.text('Karte wird geladen …').removeClass('alert-warning d-none').addClass('alert-info');
  try {
    if (!assets) {
      assets = await Promise.all([
        loadJson('data/basel-cantons.geojson'),
        loadJson('data/basel-map-details.geojson'),
        loadJson(baseStyleUrl)
      ]);
    }
    // Bootstrap kann den Tab während des Ladens wieder ausgeblendet haben.
    if (mapContainer.clientWidth) {
      initMap(...assets);
      refreshRegionalEvents();
    }
  } catch (error) {
    console.warn('[Karte] Initialisierung fehlgeschlagen:', error);
    showError('Die Vektorkarte konnte nicht geladen werden. Prüfe die Verbindung und öffne den Kartentab erneut.');
  } finally {
    loading = false;
  }
});

function loadJson(url) {
  return $.ajax({ url: url, dataType: 'json', timeout: 15000 });
}

function showError(message) {
  $status.text(message).removeClass('alert-info d-none').addClass('alert-warning');
}

// [C7] [C15] Bei jeder Bewegung Platz und Überlappungen neu prüfen.

function setupEventPins(cantons) {
  let pins = [];

  function layoutPins() {
    const occupied = [];
    const width = mapContainer.clientWidth;
    const height = mapContainer.clientHeight;
    if (!width) return;
    pins.forEach(function (marker) {
      const { x, y } = map.project(marker.getLngLat());
      const element = marker.getElement();
      const outside = x < 0 || x > width || y < 0 || y > height;
      const compact = outside || occupied.some(point => Math.abs(point.x - x) < 152 && Math.abs(point.y - y) < 65);
      element.classList.toggle('is-compact', compact);
      element.classList.toggle('is-near-top', y < height / 2);
      element.style.setProperty('--card-shift', Math.max(125, Math.min(x, width - 125)) - x + 'px');
      element.style.setProperty('--preview-shift', Math.max(75, Math.min(x, width - 75)) - x + 'px');
      element.style.setProperty('--details-height', Math.max(0, Math.max(y, height - y) - 66) + 'px');
      if (!compact) occupied.push({ x, y });
    });
  }

  renderPins = function () {
    closeMapPin();
    pins.forEach(marker => marker.remove());
    // [C5] Erst filtern, dann nach Ort gruppieren. Sonst bleiben im
    // geöffneten Marker auch unpassende Veranstaltungen sichtbar.
    const matches = filterEventsByOptions(events, appState.mapFilters);
    const places = new Map();
    let eventCount = 0;
    matches.forEach(function (event) {
      if (event.hasOwnCoords === false || !Number.isFinite(event.lat) || !Number.isFinite(event.lng)) return;
      const position = [event.lng, event.lat];
      if (!findCanton(cantons, maplibre.MercatorCoordinate.fromLngLat(position))) return;
      const key = position.map(value => value.toFixed(5)).join(',');
      if (!places.has(key)) places.set(key, []);
      places.get(key).push(event);
      eventCount++;
    });

    pins = Array.from(places.values(), function (group) {
      const marker = new maplibre.Marker({ element: createEventPin(group) });
      marker.setLngLat([group[0].lng, group[0].lat]).addTo(map);
      // [C7] MapLibre vergibt die Rolle button. Unser Marker enthält eigene
      // Buttons und beschreibt deshalb eine Gruppe von Bedienelementen.
      marker.getElement().setAttribute('role', 'group');
      return marker;
    });
    if (regionalLoading) return;
    // [C7] Ein Marker kann mehrere Events enthalten.
    let message = '0 Events · Keine Treffer für diese Auswahl.';
    if (eventCount > 0) {
      const eventText = eventCount === 1 ? '1 Event' : eventCount + ' Events';
      const placeText = pins.length === 1 ? '1 Veranstaltungsort' : pins.length + ' Veranstaltungsorte';
      message = eventText + ' · ' + placeText;
    }
    $('#mapEventCount').text(message + regionalWarning);
    layoutPins();
  };

  map.on('moveend', layoutPins);
  map.on('resize', layoutPins);
  renderPins();
}

// [C6] [C15] ResizeObserver reagiert auf eine neue Grösse des Kartenbereichs.

function initMap(boundaries, details, baseStyle) {
  const bounds = new maplibre.LngLatBounds();
  const cantons = boundaries.features.map(function (feature) {
    // Destrukturierung liest zwei Eigenschaften des GeoJSON-Objekts.
    const { type, coordinates } = feature.geometry;
    const polygons = type === 'Polygon' ? [coordinates] : coordinates;
    return {
      name: feature.properties.name,
      polygons: polygons.map(polygon => polygon.map(ring => ring.map(function (coordinate) {
        bounds.extend(coordinate);
        return maplibre.MercatorCoordinate.fromLngLat(coordinate);
      })))
    };
  });

  map = new maplibre.Map({
    container: mapContainer,
    style: buildStyle(baseStyle, boundaries, details),
    bounds: bounds,
    fitBoundsOptions: { padding: overviewPadding },
    maxBounds: [[6.4, 46.55], [8.85, 48.35]],
    maxZoom: 18,
    maxPitch: 0,
    dragRotate: false,
    touchPitch: false,
    trackResize: false,
    renderWorldCopies: false,
    fadeDuration: 190,
    locale: { 'NavigationControl.ZoomIn': 'Vergrössern', 'NavigationControl.ZoomOut': 'Verkleinern' }
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-left');

  function fitOverview(duration) {
    map.fitBounds(bounds, { padding: overviewPadding, duration: duration });
  }

  map.setMinZoom(map.getZoom());
  $overview.prop('disabled', false).on('click', function () { fitOverview(350); });
  let width = mapContainer.clientWidth;
  let height = mapContainer.clientHeight;
  new ResizeObserver(function () {
    if (!mapContainer.clientWidth || (width === mapContainer.clientWidth && height === mapContainer.clientHeight)) return;

    const wasAtOverview = map.getZoom() <= map.getMinZoom() + 0.02;
    width = mapContainer.clientWidth;
    height = mapContainer.clientHeight;
    map.resize();
    map.setMinZoom(0);
    const overview = map.cameraForBounds(bounds, { padding: overviewPadding });
    map.setMinZoom(overview.zoom);
    if (wasAtOverview) fitOverview(0);
  }).observe(mapContainer);

  // Der Nebel bleibt sichtbar. Beim Verschieben ausserhalb des Gebiets gleitet
  // der Kartenmittelpunkt nach der Geste zurück an die nächste Kantonsgrenze.
  map.on('moveend', function (event) {
    if (event.boundaryCorrection) return;
    const location = map.getCenter();
    if (map.getZoom() <= map.getMinZoom() + 0.02) {
      const overview = map.cameraForBounds(bounds, { padding: overviewPadding });
      if (location.distanceTo(overview.center) > 10) {
        map.easeTo({ center: overview.center, duration: 220 }, { boundaryCorrection: true });
      }
      return;
    }
    const center = maplibre.MercatorCoordinate.fromLngLat(location);
    if (findCanton(cantons, center)) return;

    const point = closestBoundaryPoint(cantons, center);
    if (Math.hypot(point.x - center.x, point.y - center.y) < 1e-9) return;
    map.easeTo({ center: point.toLngLat(), duration: 220 }, { boundaryCorrection: true });
  });

  map.on('click', function ({ lngLat }) {
    closeMapPin();
    const canton = findCanton(cantons, maplibre.MercatorCoordinate.fromLngLat(lngLat));
    const features = canton ? [{
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: lngLat.toArray() }
    }] : [];
    map.getSource('selected-location')?.setData({ type: 'FeatureCollection', features: features });
    $coordinates.text(canton
      ? `${canton.name} · ${lngLat.lat.toFixed(5)}, ${lngLat.lng.toFixed(5)} (WGS84)`
      : 'Dieser Punkt liegt ausserhalb von Basel-Landschaft und Basel-Stadt.');
  });

  setupEventPins(cantons);
  map.once('load', function () { $status.addClass('d-none'); });
  map.on('error', function (event) {
    console.warn('[Karte] Darstellungsfehler:', event.error);
    if (!map.loaded()) showError('Ein Teil der Kartendaten konnte nicht geladen werden.');
  });
  map.on('idle', function () { $status.addClass('d-none'); });
}
