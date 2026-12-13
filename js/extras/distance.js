// ================================================================
// [HILFSFUNKTION] [C5] Entfernung und Suchgebiet
// LERNRELEVANZ: MITTEL
// Vier Koordinaten in Grad ergeben die Luftlinie in Kilometern. Die
// rechteckige Bounding Box grenzt die Region grob ein. Die genaue
// Kantonsgrenze prüft die Karte separat.
// ================================================================

const BLBS_BBOX = {
  latMin:  47.33,
  latMax:  47.60,
  lngMin:   7.32,
  lngMax:   7.96
};

/**
 * Prüft, ob Koordinaten innerhalb der BL/BS-Bounding-Box liegen.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {boolean}
 */
export function isInsideBlBsBbox(lat, lng) {
  return (
    typeof lat === 'number' && Number.isFinite(lat) &&
    typeof lng === 'number' && Number.isFinite(lng) &&
    lat >= BLBS_BBOX.latMin && lat <= BLBS_BBOX.latMax &&
    lng >= BLBS_BBOX.lngMin && lng <= BLBS_BBOX.lngMax
  );
}

export function calculateDistance(lat1, lon1, lat2, lon2) {
  const earthRadiusKm = 6371;
  function rad(deg) { return deg * (Math.PI / 180); }

  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 10) / 10;
}
