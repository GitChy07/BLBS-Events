// ================================================================
// [EXTRA] [C7] [C8] [C13] [C14] Trefferzahl und Filterleiste
// LERNRELEVANZ: NIEDRIG
// Die Filterleiste entsteht aus den verfügbaren Tags. data-tag speichert am
// Button den Filterbegriff. Der Klick wird zentral am Elternknoten
// behandelt.
// ================================================================

import { escapeHtml } from './content.js';

const SORT_LABELS = {
  'date-asc':      'Datum: Nächste zuerst',
  'date-desc':     'Datum: Späteste zuerst',
  'distance-asc':  'Distanz: Nächste zuerst',
  'distance-desc': 'Distanz: Weiteste zuerst',
  'price-asc':     'Preis: Günstigste / Gratis zuerst',
  'price-desc':    'Preis: Teuerste zuerst',
  'title-asc':     'Titel: A – Z',
  'title-desc':    'Titel: Z – A',
  'venue-asc':     'Veranstaltungsort: A – Z'
};

/**
 * Aktualisiert Trefferzahl & Sortier-Hinweistext im Header.
 *
 * @param {number} filteredCount
 * @param {number} totalCount
 * @param {string} sortKey
 */
export function updateResultsMeta(filteredCount, totalCount, sortKey) {
  const labelText = SORT_LABELS[sortKey] || 'Datum: Nächste zuerst';
  if (totalCount > filteredCount) {
    $('#resultsCount').text(filteredCount + ' von ' + totalCount);
  } else {
    $('#resultsCount').text(filteredCount);
  }
  $('#resultsSortInfo').text('(sortiert nach ' + labelText + ')');
}

/**
 * Rendert dynamische Tag-Filter-Pills mit Trefferanzahl (z. B. Konzert (12), Gratis (5)).
 *
 * @param {Array<{tag: string, count: number}>} tagStats
 * @param {Array<string>} activeTags
 */
export function renderTagFilters(tagStats, activeTags) {
  const $section  = $('#tagFilterSection');
  const $bar      = $('#tagFilterBar');
  const $resetBtn = $('#resetTagFiltersBtn');
  const activeSet = new Set((activeTags || []).map(function (t) { return String(t).toLowerCase(); }));

  $bar.empty();

  if (!Array.isArray(tagStats) || tagStats.length === 0) {
    $section.addClass('d-none');
    $resetBtn.addClass('d-none');
    return;
  }

  tagStats.forEach(function (entry) {
    const isActive = activeSet.has(String(entry.tag).toLowerCase());
    const $btn = $(
      '<button type="button" class="btn btn-sm tag-chip-btn ' +
        (isActive ? 'btn-primary active' : 'btn-outline-secondary bg-white') + '" ' +
        'aria-pressed="' + (isActive ? 'true' : 'false') + '" ' +
        'data-tag="' + escapeHtml(entry.tag) + '">' +
        '<span>' + escapeHtml(entry.tag) + '</span>' +
        '<span class="badge tag-count-badge ' + (isActive ? 'bg-light text-primary' : 'bg-secondary-subtle text-dark') + '">' +
          entry.count +
        '</span>' +
      '</button>'
    );
    $bar.append($btn);
  });

  if (activeSet.size > 0) {
    $resetBtn.removeClass('d-none');
  } else {
    $resetBtn.addClass('d-none');
  }

  $section.removeClass('d-none');
}
