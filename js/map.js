(function ($, maplibre) {
  'use strict';

  const baseStyleUrl = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json';
  const attribution = '<a href="https://www.geo.admin.ch/de/vector-tiles-service-verfuegbare-dienste-und-daten">© swisstopo, © EDA, © BAFU, © BASPO, © SAC, © Naturfreunde Schweiz, © opentransportdata.swiss</a>';
  const zoomLevels = {
    principalTowns: 10.75, towns: 11.4, villages: 12.25, smallLocalities: 13.2, roads: 13.75, streetNames: 15
  };
  const overviewPadding = 30;
  const $status = $('#mapStatus');
  const $overview = $('#mapOverviewBtn');
  const $coordinates = $('#mapCoordinates');
  const mapContainer = document.getElementById('eventMap');
  let assets;
  let map;
  let loading = false;

  document.getElementById('mapTab').addEventListener('shown.bs.tab', async function () {
    if (map || loading) return;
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
      if (mapContainer.clientWidth) initMap(...assets);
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

  function buildStyle(base, boundaries, details) {
    const empty = { type: 'FeatureCollection', features: [] };
    const principalKinds = ['capital', 'regional-town'];
    const principalNames = details.features
      .filter(feature => principalKinds.includes(feature.properties.kind))
      .map(feature => feature.properties.name);
    const vectorSource = base.layers.find(layer => layer['source-layer'] === 'place').source;
    const kindFilter = kind => ['==', ['get', 'kind'], kind];
    const labelPaint = {
      'text-color': '#263b4d',
      'text-halo-color': '#f8faf5',
      'text-halo-width': 1.5
    };
    const outlineZoom = ['interpolate', ['linear'], ['zoom'], 10.35, 1, 11.15, 0];

    // Die Basiskarte liefert Gelände und Gewässer ohne fertige Ortsbeschriftung.
    // Orte, Strassen und Gebäude erhalten bewusst eigene Sichtbarkeitsgrenzen.
    const landscapeIds = new Set([
      'background', 'hillshade_grey', 'hillshade_yellow', 'landcover', 'water_line', 'water', 'water_outline'
    ]);
    const groundLayers = base.layers.flatMap(function (layer) {
      if (layer.id === 'background') {
        return [{ ...layer, paint: { 'background-color': '#eef2eb' } }];
      }
      if (landscapeIds.has(layer.id)) return [layer];
      if (layer['source-layer'] === 'transportation' || layer['source-layer'] === 'building') {
        return [{ ...layer, minzoom: Math.max(
          layer.minzoom || 0,
          layer['source-layer'] === 'building' ? 15 : zoomLevels.roads
        ) }];
      }
      return [];
    });

    function symbol(id, source, minzoom, field, size) {
      return {
        id: id, type: 'symbol', source: source, minzoom: minzoom,
        layout: {
          'text-field': ['get', field],
          'text-font': ['Frutiger Neue Condensed Bold'],
          'text-size': size
        },
        paint: labelPaint
      };
    }

    function labelSize(minZoom, size, closeSize) {
      return ['interpolate', ['linear'], ['zoom'], minZoom, size, 16.5, closeSize];
    }

    function placeLabels(id, minzoom, classes, size, closeSize) {
      const layer = symbol(id, vectorSource, minzoom, 'name:latin', labelSize(minzoom, size, closeSize));
      layer['source-layer'] = 'place';
      layer.filter = ['all',
        ['match', ['get', 'class'], classes, true, false],
        ['match', ['get', 'name:latin'], principalNames, false, true]
      ];
      return layer;
    }

    const districtLabels = symbol('district-labels', 'region-details', 0, 'name', 13);
    districtLabels.filter = kindFilter('district-label');
    districtLabels.maxzoom = 11.15;
    districtLabels.layout['text-allow-overlap'] = true;
    districtLabels.paint = { ...labelPaint, 'text-opacity': outlineZoom };

    const isCapital = kindFilter('capital');
    const principalTowns = symbol('principal-towns', 'region-details', zoomLevels.principalTowns, 'name',
      labelSize(zoomLevels.principalTowns, ['case', isCapital, 18, 16], ['case', isCapital, 24, 21]));
    principalTowns.filter = ['match', ['get', 'kind'], principalKinds, true, false];
    // Hauptorte haben bei Engstellen Vorrang, benachbarte Gemeinden können ausweichen.
    Object.assign(principalTowns.layout, {
      'symbol-sort-key': ['case', isCapital, 0, 1],
      'text-variable-anchor': ['center', 'top', 'bottom', 'right', 'left'],
      'text-radial-offset': 0.4,
      'text-justify': 'auto',
      'text-padding': 1
    });

    const streetNames = base.layers.find(layer => layer.id === 'transportation_label');
    const sources = {
      ...base.sources,
      'canton-borders': { type: 'geojson', data: boundaries, tolerance: 0 },
      'region-details': { type: 'geojson', data: details, tolerance: 0, attribution: attribution },
      'selected-location': { type: 'geojson', data: empty }
    };

    return {
      version: 8,
      glyphs: base.glyphs,
      sprite: base.sprite,
      sources: sources,
      layers: [
        ...groundLayers,
        {
          id: 'district-areas', type: 'fill', source: 'region-details',
          filter: kindFilter('district'),
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10.35, 0.46, 11.15, 0]
          }
        },
        {
          id: 'district-borders', type: 'line', source: 'region-details',
          filter: kindFilter('district'),
          paint: { 'line-color': '#557488', 'line-width': 1, 'line-opacity': outlineZoom }
        },
        placeLabels('nearby-towns', zoomLevels.towns, ['city', 'town'], 16, 21),
        placeLabels('villages', zoomLevels.villages, ['village'], 15, 20),
        placeLabels('small-localities', zoomLevels.smallLocalities, ['hamlet', 'suburb', 'neighbourhood'], 14, 18),
        { ...streetNames, minzoom: zoomLevels.streetNames },
        {
          id: 'regional-fog', type: 'fill', source: 'region-details',
          filter: kindFilter('fog'),
          paint: { 'fill-color': '#26364a', 'fill-opacity': 0.88, 'fill-antialias': false }
        },
        {
          id: 'canton-borders', type: 'line', source: 'canton-borders',
          paint: { 'line-color': '#345a75', 'line-width': 1.5 }
        },
        districtLabels,
        principalTowns,
        {
          id: 'selected-location', type: 'circle', source: 'selected-location',
          paint: {
            'circle-radius': 6, 'circle-color': '#0d6efd',
            'circle-stroke-color': '#fff', 'circle-stroke-width': 2
          }
        }
      ]
    };
  }

  function initMap(boundaries, details, baseStyle) {
    const bounds = new maplibre.LngLatBounds();
    const cantons = boundaries.features.map(function (feature) {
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

    map.once('load', function () { $status.addClass('d-none'); });
    map.on('error', function (event) {
      console.warn('[Karte] Darstellungsfehler:', event.error);
      if (!map.loaded()) showError('Ein Teil der Kartendaten konnte nicht geladen werden.');
    });
    map.on('idle', function () { $status.addClass('d-none'); });
  }

  function findCanton(cantons, point) {
    return cantons.find(canton => canton.polygons.some(function ([outerRing, ...holes]) {
      return pointInRing(point, outerRing) && !holes.some(ring => pointInRing(point, ring));
    }));
  }

  // Strahltest in der Mercator-Projektion, die auch die Karte verwendet.
  function pointInRing(point, ring) {
    let inside = false;
    for (let i = 0, previous = ring.length - 1; i < ring.length; previous = i++) {
      const a = ring[previous];
      const b = ring[i];
      if ((a.y > point.y) !== (b.y > point.y)) {
        const intersectionX = a.x + (point.y - a.y) * (b.x - a.x) / (b.y - a.y);
        if (point.x < intersectionX) inside = !inside;
      }
    }
    return inside;
  }

  function closestBoundaryPoint(cantons, point) {
    let nearest;
    let shortestDistance = Infinity;
    for (const canton of cantons) {
      for (const polygon of canton.polygons) {
        for (const ring of polygon) {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1];
            const b = ring[i];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lengthSquared = dx * dx + dy * dy;
            if (!lengthSquared) continue;
            const offset = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
            const fraction = Math.max(0, Math.min(1, offset));
            const x = a.x + fraction * dx;
            const y = a.y + fraction * dy;
            const distance = (x - point.x) ** 2 + (y - point.y) ** 2;
            if (distance < shortestDistance) {
              shortestDistance = distance;
              nearest = new maplibre.MercatorCoordinate(x, y);
            }
          }
        }
      }
    }
    return nearest;
  }
}(jQuery, window.maplibregl));
