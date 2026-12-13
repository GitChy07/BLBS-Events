// ================================================================
// [HILFSFUNKTION] [C5] Folgeseiten für die Karte
// LERNRELEVANZ: MITTEL
// itemsKey benennt das Array der jeweiligen API. Eine Kopie der ersten Seite
// wächst mit jeder erfolgreichen Anfrage. await wartet hier absichtlich auf
// eine Seite nach der anderen, damit wir bei fehlenden Daten stoppen
// können.
// ================================================================

export async function loadRemainingEventPages(first, itemsKey, totalKey, requestPage) {
  // ?. beendet den Zugriff bei null oder undefined. [itemsKey] liest
  // den Feldnamen aus einer Variablen. ... kopiert die Einträge ins Array.
  const items = Array.isArray(first?.[itemsKey]) ? [...first[itemsKey]] : [];
  const total = Number(first?.[totalKey]);
  for (let page = 2; items.length < total; page++) {
    try {
      // async liefert ein Promise. await pausiert nur diese Funktion,
      // der Browser kann in der Zwischenzeit weitere Klicks verarbeiten.
      const response = await requestPage(page);
      if (!Array.isArray(response?.[itemsKey]) || !response[itemsKey].length) {
        return { items, incomplete: true };
      }
      items.push(...response[itemsKey]);
    } catch (error) {
      return { items, incomplete: true };
    }
  }
  return { items, incomplete: !Array.isArray(first?.[itemsKey]) };
}
