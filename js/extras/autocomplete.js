// ================================================================
// [EXTRA] [C6] [C7] [C8] [C9] [C11] [C14] Ortsvorschläge
// LERNRELEVANZ: NIEDRIG
// Bei input warten wir 250 ms ab. Ein weiteres Zeichen löscht den Timer und
// bricht die alte Anfrage ab. readyState 4 bedeutet abgeschlossen. Ein
// gewollter Abbruch braucht keine Warnung. Die Pfeiltasten wechseln den
// Index, Enter übernimmt die Koordinaten.
// ================================================================

import { readLocations, requestLocations } from '../api/geoadmin.js';
import { searchFromSuggestion } from '../core/search.js';
import { escapeHtml } from '../views/content.js';
import { getSearchOptions } from '../views/form.js';

let suggestionRequest = null;
let typingTimer = null;
let currentSuggestions = [];
let selectedIndex = -1;

function loadSuggestions(query) {
  suggestionRequest = requestLocations(query);
  suggestionRequest.done(function (response) {
    const locations = readLocations(response);
    if (locations.length === 0) {
      $('#suggestionHint').text('Keine Ortsvorschläge in BL oder BS.').removeClass('d-none');
      return;
    }
    showSuggestions(locations);
  });
  suggestionRequest.fail(function (request, status) {
    if (status === 'abort') return;
    $('#suggestionHint').text('Ortsvorschläge zurzeit nicht verfügbar.').removeClass('d-none');
  });
}

/**
 * Schliesst das Autocomplete-Dropdown und setzt aktive Markierung zurück.
 */
export function closeAutocomplete() {
  clearTimeout(typingTimer);
  if (suggestionRequest && suggestionRequest.readyState !== 4) {
    suggestionRequest.abort();
  }
  $('#suggestionHint').empty().addClass('d-none');
  currentSuggestions  = [];
  selectedIndex = -1;
  $('#locationAutocomplete').addClass('d-none').empty();
  $('#locationInput').attr('aria-expanded', 'false');
}

/**
 * Markiert einen Eintrag im Dropdown für Tastaturnavigation (ArrowUp/ArrowDown).
 *
 * @param {number} index
 */
function highlightSuggestion(index) {
  const $items = $('#locationAutocomplete .autocomplete-item');
  $items.removeClass('active').attr('aria-selected', 'false');

  if (index < 0 || index >= $items.length) {
    selectedIndex = -1;
    return;
  }

  selectedIndex = index;
  const $active = $items.eq(index);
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
 * @param {number} index
 */
function selectSuggestion(index) {
  const item = currentSuggestions[index];
  if (!item) return;

  $('#locationInput').val(item.label).removeClass('is-invalid');
  closeAutocomplete();

  if (!document.getElementById('eventDate').reportValidity()) return;
  searchFromSuggestion(item, getSearchOptions());
}

/**
 * Rendert Ortsvorschläge im Dropdown direkt unter dem Ortseingabefeld.
 *
 * @param {Array<Object>} suggestions
 */
function showSuggestions(suggestions) {
  const $list = $('#locationAutocomplete');
  $list.empty();
  selectedIndex = -1;

  if (!Array.isArray(suggestions) || suggestions.length === 0) {
    closeAutocomplete();
    return;
  }

  currentSuggestions = suggestions;

  suggestions.forEach(function (item, index) {
    const isInRegion = item.kanton === 'BL' || item.kanton === 'BS';
    const kantonBadge = item.kanton
      ? '<span class="badge ' + (isInRegion ? 'bg-primary' : 'bg-secondary') + ' ms-2">' + escapeHtml(item.kanton) + '</span>'
      : '';
    const originLabel = item.origin === 'zipcode' ? 'PLZ' : 'Gemeinde';

    const $li = $(
      '<li class="list-group-item list-group-item-action autocomplete-item d-flex justify-content-between align-items-center py-2 px-3" ' +
           'role="option" aria-selected="false" data-index="' + index + '">' +
        '<div class="me-2 text-truncate">' +
          '<i class="bi bi-geo-alt-fill me-2 ' + (isInRegion ? 'text-primary' : 'text-muted') + '"></i>' +
          '<span class="fw-medium">' + escapeHtml(item.label) + '</span>' +
        '</div>' +
        '<div class="d-flex align-items-center flex-shrink-0">' +
          '<small class="text-muted">' + escapeHtml(originLabel) + '</small>' +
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

    typingTimer = setTimeout(function () {
      loadSuggestions(val);
    }, 250);
  });

  // Tastatur-Navigation im Autocomplete-Dropdown
  $('#locationInput').on('keydown', function (e) {
    const isOpen = !$('#locationAutocomplete').hasClass('d-none') && currentSuggestions.length > 0;
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = selectedIndex < currentSuggestions.length - 1 ? selectedIndex + 1 : 0;
      highlightSuggestion(nextIndex);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const previousIndex = selectedIndex > 0 ? selectedIndex - 1 : currentSuggestions.length - 1;
      highlightSuggestion(previousIndex);
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault();
      selectSuggestion(selectedIndex);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAutocomplete();
    }
  });

  // Klick auf Autocomplete-Eintrag & Klick ausserhalb zum Schliessen
  $('#locationAutocomplete').on('click', '.autocomplete-item', function () {
    const index = parseInt($(this).data('index'), 10);
    selectSuggestion(index);
  });

  $(document).on('click', function (e) {
    if ($(e.target).closest('.location-autocomplete-wrap').length === 0) {
      closeAutocomplete();
    }
  });
}
