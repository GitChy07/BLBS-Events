// ================================================================
// [C7] [C14] [C18] Suchformular lesen und befüllen
// LERNRELEVANZ: HOCH
// val() liest einen Wert, val(wert) schreibt ihn. clampRadius begrenzt
// dieselbe Eingabe beim Tippen und nach dem Neustart. Die Basis 10 gibt bei
// parseInt das Dezimalsystem an.
// ================================================================

// [C2] [C5] Eine Regel für Eingabe, Plus-/Minustasten und Neustart.
export function clampRadius(value) {
  const radius = parseInt(value, 10);
  if (Number.isNaN(radius)) return 10;
  if (radius < 1) return 1;
  if (radius > 50) return 50;
  return radius;
}

/**
 * Setzt den eingegebenen Radius auf einen gültigen Wert.
 *
 * @param {number|string} val
 * @returns {number}
 */
export function setRadius(val) {
  const radius = clampRadius(val);
  $('#radiusInput').val(radius);
  return radius;
}

/**
 * Liefert den aktuell gewählten Radius in km (1–50).
 *
 * @returns {number}
 */
export function getRadius() {
  return clampRadius($('#radiusInput').val());
}

export function getSearchOptions() {
  return {
    radius: getRadius(),
    category: $('#categorySelect').val(),
    eventDate: $('#eventDate').val(),
    earliestTime: $('#earliestTime').val()
  };
}

/**
 * Befüllt die Such- & Sortier-Steuerelemente (z. B. nach State-Restore).
 *
 * @param {{query?: string, radius?: number, category?: string, eventDate?: string, earliestTime?: string, sortBy?: string}} opts
 */
export function setFormValues(opts) {
  if (!opts) return;
  if (opts.query)    $('#locationInput').val(opts.query);
  if (opts.radius)   setRadius(opts.radius);
  if (opts.category) $('#categorySelect').val(opts.category);
  $('#eventDate').val(opts.eventDate || '');
  if (typeof opts.earliestTime === 'string') $('#earliestTime').val(opts.earliestTime);
  if (opts.sortBy)   setSortValue(opts.sortBy);
}

/**
 * Setzt den aktiven Wert von #sort-select.
 *
 * @param {string} sortKey
 */
function setSortValue(sortKey) {
  if ($('#sort-select option[value="' + sortKey + '"]').length > 0) {
    $('#sort-select').val(sortKey);
  }
}
