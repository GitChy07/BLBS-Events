// ================================================================
// [C6] [C14] Vom Browserereignis zur passenden Funktion
// LERNRELEVANZ: HOCH
// on verbindet einen Eventtyp mit einem Callback. In einer normalen function
// zeigt this hier auf das passende Element. event.target kann ein darin
// angeklicktes Icon sein. Die Handler werden beim Start genau einmal
// registriert.
// ================================================================

import {
  handleToggleBookmarkByIndex,
  handleToggleCurrentBookmark,
  handleOpenBookmarks
} from './bookmarks.js';
import { handleTagToggle, handleResetTags, handleSortChange } from './filterActions.js';
import { handleSearchSubmit, handleRadiusChange } from './search.js';
import { handleSelectEvent, showSelectedEvent } from './selection.js';
import { appState } from './state.js';
import { closeAutocomplete, bindAutocomplete } from '../extras/autocomplete.js';
import { calculateDistance } from '../extras/distance.js';
import { setRadius, getRadius, getSearchOptions } from '../views/form.js';
import { hideAlert, showResultsView } from '../views/status.js';

export function bindEvents() {
  // [C6] Der Callback läuft erst beim Absenden. preventDefault verhindert
  // das Neuladen der ganzen Seite, auch bei Enter im Eingabefeld.
  $('#searchForm').on('submit', function (e) {
    e.preventDefault();
    closeAutocomplete();

    const query = $('#locationInput').val().trim();

    if (!query) {
      $('#locationInput').addClass('is-invalid');
      return;
    }
    $('#locationInput').removeClass('is-invalid');

    if (!document.getElementById('eventDate').reportValidity()) return;
    handleSearchSubmit(query, getSearchOptions());
  });

  bindAutocomplete();
  bindRadius();
  bindResults();
  $('#alertBox').on('click', '#closeAlertBtn', hideAlert);
}

function bindRadius() {
  // [C6] Bei mehreren Klicks startet erst nach 300 ms Ruhe eine neue Suche.
  // Alle drei Handler teilen sich denselben Timer in dieser Funktion.
  let radiusDebounceTimer = null;

  function fireRadiusChange(r) {
    if (radiusDebounceTimer) {
      clearTimeout(radiusDebounceTimer);
    }
    radiusDebounceTimer = setTimeout(function () {
      radiusDebounceTimer = null;
      handleRadiusChange(r);
    }, 300);
  }

  // ▼ Minus-Button: um 1 verringern
  $('#radiusDown').on('click', function () {
    const r = setRadius(getRadius() - 1);
    fireRadiusChange(r);
  });

  // ▲ Plus-Button: um 1 erhöhen
  $('#radiusUp').on('click', function () {
    const r = setRadius(getRadius() + 1);
    fireRadiusChange(r);
  });

  // Bestätigung per Tab/Enter/Blur: Wert klemmen und Suche neu auslösen
  $('#radiusInput').on('change', function () {
    const r = setRadius($(this).val());
    fireRadiusChange(r);
  });
}

function bindResults() {
  // [EXTRA] [C6] Sortierung und Tags ändern nur die bereits geladenen Treffer.
  $('#sort-select').on('change', function () {
    handleSortChange($(this).val());
  });

  // Tag-Filter klicken & zurücksetzen
  $('#tagFilterBar').on('click', '.tag-chip-btn', function () {
    const tag = String($(this).data('tag') || '');
    if (tag) {
      handleTagToggle(tag);
    }
  });

  $('#resetTagFiltersBtn').on('click', function () {
    handleResetTags();
  });

  // [C6] Delegation: Der Elternknoten existiert bereits beim Start.
  // Ein Klick steigt von der neuen Karte zu ihm auf (Bubbling).
  // stopPropagation verhindert, dass Merken auch die Details öffnet.
  const $container = $('#eventsContainer');

  $container.on('click', '#inlineResetTagsBtn', function () {
    handleResetTags();
  });

  $container.on('click', '.show-detail-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    handleSelectEvent(idx);
  });

  $container.on('click', '.bookmark-card-btn', function (e) {
    e.stopPropagation();
    const idx = parseInt($(this).data('event-index'), 10);
    handleToggleBookmarkByIndex(idx);
  });

  $container.on('click', '.event-card', function (e) {
    if ($(e.target).closest('button, a').length) return;
    const idx = parseInt($(this).data('event-index'), 10);
    handleSelectEvent(idx);
  });

  $container.on('keydown', '.event-card', function (e) {
    if (e.target !== this) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const idx = parseInt($(this).data('event-index'), 10);
      handleSelectEvent(idx);
    }
  });

  // Detail-Ansicht Zurück & Merkliste
  $('#backToResultsBtn').on('click', showResultsView);

  $('#bookmarkBtn').on('click', handleOpenBookmarks);

  $('#bookmarkEventBtn').on('click', handleToggleCurrentBookmark);

  // [EXTRA] Auch eine Markierung auf der Landkarte kann ein Detail öffnen.
  $(document).on('blbs:openMapEvent', function (_, event) {
    const hasSearchLocation = Number.isFinite(appState.searchLat) && Number.isFinite(appState.searchLng);
    const distanceKm = hasSearchLocation
      ? calculateDistance(appState.searchLat, appState.searchLng, event.lat, event.lng) : null;
    bootstrap.Tab.getOrCreateInstance(document.getElementById('eventsTab')).show();
    // ...event kopiert die Felder. Die neue Distanz überschreibt die Distanz zur Kartenmitte.
    showSelectedEvent({ ...event, distanceKm, distance: distanceKm });
  });
}
