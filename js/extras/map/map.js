// ================================================================
// [EXTRA] [C6] [C9] [C11] [C14] Karte beim ersten Tabwechsel laden
// LERNRELEVANZ: NIEDRIG
// Wenn der Tab sichtbar wird, laden wir die Kartenbasis und danach die Events.
// Kategorie, Datum und Uhrzeit filtern die Events vor dem Zeichnen der Marker.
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
let mapData;
let map;
let loadingMap = false;
let mapEvents = [];
let drawMarkers;

let eventLoadState = 'idle';
let sourceWarning = '';

// [EXTRA] [C6] [C7] [C14] [C17] [C18] Filter für die ganze Region.
// Die Optionen stammen aus der Suche. Die Auswahl bleibt je Ansicht getrennt.
export function bindMap() {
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

  const mapTab = document.getElementById('mapTab');
  mapTab.addEventListener('shown.bs.tab', openMap);
  mapTab.addEventListener('hidden.bs.tab', closeMapPin);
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
  drawMarkers?.();
}

async function loadMapEvents() {
  if (eventLoadState !== 'idle') return;
  eventLoadState = 'loading';
  $('#mapEventCount').text('Events für Basel-Landschaft und Basel-Stadt werden geladen …');
  try {
    const results = await loadRegionalEvents();
    const failedSources = results.filter(result => result.failed).map(result => result.source);
    eventLoadState = failedSources.length ? 'idle' : 'loaded';
    sourceWarning = failedSources.length ? ' Datenlage unvollständig: ' + failedSources.join(', ') + '.' : '';
    mapEvents = removeDuplicates(results.flatMap(result => result.events));
    if (fillMissingBookmarkDetails(appState, mapEvents)) saveStateToStorage(appState);
  } catch (error) {
    eventLoadState = 'idle';
    sourceWarning = ' Die Eventdaten konnten nicht geladen werden.';
  } finally {
    if (mapContainer.clientWidth) drawMarkers?.();
  }
}

function removeDuplicates(events) {
  const seen = new Set();
  return events.filter(function (event) {
    // Zwei Quellen können dasselbe Event mit gleicher Zeit und Position liefern.
    const key = [event.title, event.beginTimestamp, event.lat?.toFixed(4), event.lng?.toFixed(4)]
      .join('|').toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function openMap() {
  if (map) {
    map.resize();
    drawMarkers?.();
    loadMapEvents();
    return;
  }
  if (loadingMap) return;
  if (!maplibre) {
    showError('Die Kartenbibliothek konnte nicht geladen werden. Lade die Seite erneut.');
    return;
  }

  loadingMap = true;
  $status.text('Karte wird geladen …').removeClass('alert-warning d-none').addClass('alert-info');
  try {
    if (!mapData) {
      mapData = await Promise.all([
        loadJson('data/basel-cantons.geojson'),
        loadJson('data/basel-map-details.geojson'),
        loadJson(baseStyleUrl)
      ]);
    }
    // Bootstrap kann den Tab während des Ladens wieder ausgeblendet haben.
    if (mapContainer.clientWidth) {
      createMap(...mapData);
      loadMapEvents();
    }
  } catch (error) {
    console.warn('[Karte] Initialisierung fehlgeschlagen:', error);
    showError('Die Vektorkarte konnte nicht geladen werden. Prüfe die Verbindung und öffne den Kartentab erneut.');
  } finally {
    loadingMap = false;
  }
}

function loadJson(url) {
  return $.ajax({ url: url, dataType: 'json', timeout: 15000 });
}

function showError(message) {
  $status.text(message).removeClass('alert-info d-none').addClass('alert-warning');
}

// [C7] [C15] Bei jeder Bewegung Platz und Überlappungen neu prüfen.

function setupMarkers(cantons) {
  let markers = [];

  function positionMarkerPreviews() {
    const occupied = [];
    const width = mapContainer.clientWidth;
    const height = mapContainer.clientHeight;
    if (!width) return;
    markers.forEach(function (marker) {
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

  drawMarkers = function () {
    closeMapPin();
    markers.forEach(marker => marker.remove());
    // [C5] Erst filtern, dann nach Ort gruppieren. Sonst bleiben im
    // geöffneten Marker auch unpassende Veranstaltungen sichtbar.
    const matches = filterEventsByOptions(mapEvents, appState.mapFilters);
    const places = new Map();
    let eventCount = 0;
    for (const event of matches) {
      if (event.hasOwnCoords === false || !Number.isFinite(event.lat) || !Number.isFinite(event.lng)) continue;
      const position = [event.lng, event.lat];
      if (!findCanton(cantons, maplibre.MercatorCoordinate.fromLngLat(position))) continue;
      const key = position.map(value => value.toFixed(5)).join(',');
      if (!places.has(key)) places.set(key, []);
      places.get(key).push(event);
      eventCount++;
    }

    markers = Array.from(places.values(), function (group) {
      const marker = new maplibre.Marker({ element: createEventPin(group) });
      marker.setLngLat([group[0].lng, group[0].lat]).addTo(map);
      // [C7] MapLibre vergibt die Rolle button. Unser Marker enthält eigene
      // Buttons und beschreibt deshalb eine Gruppe von Bedienelementen.
      marker.getElement().setAttribute('role', 'group');
      return marker;
    });
    if (eventLoadState === 'loading') return;
    // [C7] Ein Marker kann mehrere Events enthalten.
    let message = '0 Events · Keine Treffer für diese Auswahl.';
    if (eventCount > 0) {
      const eventText = eventCount === 1 ? '1 Event' : eventCount + ' Events';
      const placeText = markers.length === 1 ? '1 Veranstaltungsort' : markers.length + ' Veranstaltungsorte';
      message = eventText + ' · ' + placeText;
    }
    $('#mapEventCount').text(message + sourceWarning);
    positionMarkerPreviews();
  };

  map.on('moveend', positionMarkerPreviews);
  map.on('resize', positionMarkerPreviews);
  drawMarkers();
}

// [C6] [C15] ResizeObserver reagiert auf eine neue Grösse des Kartenbereichs.

function createMap(boundaries, details, baseStyle) {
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

  setupMarkers(cantons);
  map.once('load', function () { $status.addClass('d-none'); });
  map.on('error', function (event) {
    console.warn('[Karte] Darstellungsfehler:', event.error);
    if (!map.loaded()) showError('Ein Teil der Kartendaten konnte nicht geladen werden.');
  });
  map.on('idle', function () { $status.addClass('d-none'); });
}
