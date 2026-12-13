// ================================================================
// [EXTRA] [C6] [C7] [C8] [C9] [C11] [C14] Ortsvorschläge
// LERNRELEVANZ: NIEDRIG
// Bei input warten wir 250 ms ab. Ein weiteres Zeichen löscht den Timer und
// bricht die alte Anfrage ab. readyState 4 bedeutet abgeschlossen. Ein
// gewollter Abbruch braucht keine Warnung. Die Pfeiltasten wechseln den
// Index, Enter übernimmt die Koordinaten.
// ================================================================

import { requestLocations } from '../api/geoadmin.js';
import { handleAutocompleteSelect } from '../core/search.js';
import { esc } from '../views/content.js';
import { getSearchOptions } from '../views/form.js';

let autocompleteXhr = null;
let autocompleteTimer = null;
let currentSuggestions = [];
let activeSuggestionIdx = -1;

function fetchAutocompleteLocations(query) {
  autocompleteXhr = requestLocations(query, function (locations) {
    if (locations.length === 0) {
      $('#suggestionHint').text('Keine Ortsvorschläge in BL oder BS.').removeClass('d-none');
      return;
    }
    renderAutocompleteSuggestions(locations);
  }, function (xhr, status) {
    if (status === 'abort') return;
    $('#suggestionHint').text('Ortsvorschläge zurzeit nicht verfügbar.').removeClass('d-none');
  });
}

/**
 * Schliesst das Autocomplete-Dropdown und setzt aktive Markierung zurück.
 */
export function closeAutocomplete() {
  clearTimeout(autocompleteTimer);
  if (autocompleteXhr && autocompleteXhr.readyState !== 4) {
    autocompleteXhr.abort();
  }
  $('#suggestionHint').empty().addClass('d-none');
  currentSuggestions  = [];
  activeSuggestionIdx = -1;
  $('#locationAutocomplete').addClass('d-none').empty();
  $('#locationInput').attr('aria-expanded', 'false');
}

/**
 * Markiert einen Eintrag im Dropdown für Tastaturnavigation (ArrowUp/ArrowDown).
 *
 * @param {number} idx
 */
function highlightSuggestion(idx) {
  const $items = $('#locationAutocomplete .autocomplete-item');
  $items.removeClass('active').attr('aria-selected', 'false');

  if (idx < 0 || idx >= $items.length) {
    activeSuggestionIdx = -1;
    return;
  }

  activeSuggestionIdx = idx;
  const $active = $items.eq(idx);
  $active.addClass('active').attr('aria-selected', 'true');

  // Bei längerer Liste in den sichtbaren Bereich scrollen
  const el = $active[0];
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * Wählt einen Vorschlag aus dem Dropdown aus und informiert die Suchlogik.
 *
 * @param {number} idx
 */
function selectSuggestion(idx) {
  const item = currentSuggestions[idx];
  if (!item) return;

  $('#locationInput').val(item.label).removeClass('is-invalid');
  closeAutocomplete();

  if (!document.getElementById('eventDate').reportValidity()) return;
  handleAutocompleteSelect(item, getSearchOptions());
}

/**
 * Rendert Ortsvorschläge im Dropdown direkt unter dem Ortseingabefeld.
 *
 * @param {Array<Object>} suggestions
 */
function renderAutocompleteSuggestions(suggestions) {
  const $list = $('#locationAutocomplete');
  $list.empty();
  activeSuggestionIdx = -1;

  if (!Array.isArray(suggestions) || suggestions.length === 0) {
    closeAutocomplete();
    return;
  }

  currentSuggestions = suggestions;

  suggestions.forEach(function (item, idx) {
    const istRegion = item.kanton === 'BL' || item.kanton === 'BS';
    const kantonBadge = item.kanton
      ? '<span class="badge ' + (istRegion ? 'bg-primary' : 'bg-secondary') + ' ms-2">' + esc(item.kanton) + '</span>'
      : '';
    const originLabel = item.origin === 'zipcode' ? 'PLZ' : 'Gemeinde';

    const $li = $(
      '<li class="list-group-item list-group-item-action autocomplete-item d-flex justify-content-between align-items-center py-2 px-3" ' +
           'role="option" aria-selected="false" data-index="' + idx + '">' +
        '<div class="me-2 text-truncate">' +
          '<i class="bi bi-geo-alt-fill me-2 ' + (istRegion ? 'text-primary' : 'text-muted') + '"></i>' +
          '<span class="fw-medium">' + esc(item.label) + '</span>' +
        '</div>' +
        '<div class="d-flex align-items-center flex-shrink-0">' +
          '<small class="text-muted">' + esc(originLabel) + '</small>' +
          kantonBadge +
        '</div>' +
      '</li>'
    );

    $list.append($li);
  });

  $list.removeClass('d-none');
  $('#locationInput').attr('aria-expanded', 'true');
}

export function bindAutocomplete() {
  // Ortseingabe: Live-Autocomplete mit 250 ms Debounce ab 2 Zeichen
  $('#locationInput').on('input', function () {
    const val = $(this).val().trim();
    $(this).removeClass('is-invalid');

    closeAutocomplete();
    if (val.length < 2) return;

    autocompleteTimer = setTimeout(function () {
      fetchAutocompleteLocations(val);
    }, 250);
  });

  // Tastatur-Navigation im Autocomplete-Dropdown
  $('#locationInput').on('keydown', function (e) {
    const isOpen = !$('#locationAutocomplete').hasClass('d-none') && currentSuggestions.length > 0;
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = activeSuggestionIdx < currentSuggestions.length - 1 ? activeSuggestionIdx + 1 : 0;
      highlightSuggestion(nextIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = activeSuggestionIdx > 0 ? activeSuggestionIdx - 1 : currentSuggestions.length - 1;
      highlightSuggestion(prevIdx);
    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
      e.preventDefault();
      selectSuggestion(activeSuggestionIdx);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAutocomplete();
    }
  });

  // Klick auf Autocomplete-Eintrag & Klick ausserhalb zum Schliessen
  $('#locationAutocomplete').on('click', '.autocomplete-item', function () {
    const idx = parseInt($(this).data('index'), 10);
    selectSuggestion(idx);
  });

  $(document).on('click', function (e) {
    if ($(e.target).closest('.location-autocomplete-wrap').length === 0) {
      closeAutocomplete();
    }
  });
}
