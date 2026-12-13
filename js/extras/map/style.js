// ================================================================
// [EXTRA] Ebenen der Vektorkarte
// LERNRELEVANZ: NIEDRIG
// buildStyle kombiniert den externen Grundstil mit lokalen GeoJSON-Daten.
// flatMap kann pro bestehender Ebene keine, eine oder mehrere Ebenen
// zurückgeben. Die Schwellen regeln die Sichtbarkeit je nach Zoom.
// ================================================================

const attribution = '<a href="https://www.geo.admin.ch/de/vector-tiles-service-verfuegbare-dienste-und-daten">© swisstopo, © EDA, © BAFU, © BASPO, © SAC, © Naturfreunde Schweiz, © opentransportdata.swiss</a>';
const zoomLevels = {
  principalTowns: 10.75, towns: 11.4, villages: 12.25, smallLocalities: 13.2, roads: 13.75, streetNames: 15
};

export function buildStyle(base, boundaries, details) {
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
