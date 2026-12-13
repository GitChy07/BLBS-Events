// ================================================================
// [HILFSFUNKTION] [C5] Kantonsgrenzen prüfen
// LERNRELEVANZ: MITTEL
// some prüft, ob mindestens ein Teilgebiet passt. [outerRing, ...holes] teilt
// die Liste in Aussenrand und Aussparungen. closestBoundaryPoint liefert
// den nächsten Punkt am Rand für die Kartenbewegung.
// ================================================================

export function findCanton(cantons, point) {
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

export function closestBoundaryPoint(cantons, point) {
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
            nearest = new window.maplibregl.MercatorCoordinate(x, y);
          }
        }
      }
    }
  }
  return nearest;
}
