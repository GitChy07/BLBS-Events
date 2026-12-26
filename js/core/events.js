// [C6] [C14] Hier steht, was bei einem Klick oder einer Eingabe passiert.
import { openBookmarks, toggleCurrentBookmark, toggleResultBookmark } from './bookmarks.js';
import { changeSortOrder, resetTags, toggleTag } from './results.js';
import { changeSearchRadius, searchForPlace } from './search.js';
import { openResultDetails, openDetailsFromMapOrBookmark } from './selection.js';
import { appState, defaultFilters } from './state.js';
import { saveStateToStorage } from './storage.js';
import { bindAutocomplete, closeAutocomplete } from '../extras/autocomplete.js';
import { getRadius, getSearchOptions, setRadius } from '../views/form.js';
import { hideAlert, showResultsView } from '../views/status.js';

export function bindEvents() {
  $('#homeLink').on('click', reloadWithDefaultFilters);
  $('#searchForm').on('submit', submitSearch);
  $('#alertBox').on('click', '#closeAlertBtn', hideAlert);

  bindAutocomplete();
  bindRadius();
  bindResultActions();
  bindDetailActions();
}

function reloadWithDefaultFilters(event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  Object.assign(appState, defaultFilters());
  saveStateToStorage(appState);
  window.location.reload();
}

function submitSearch(event) {
  // [C6] Enter und der Suchbutton lösen beide submit aus.
  event.preventDefault();
  closeAutocomplete();

  const $location = $('#locationInput');
  const query = $location.val().trim();
  $location.toggleClass('is-invalid', !query);
  if (!query || !document.getElementById('eventDate').reportValidity()) return;

  searchForPlace(query, getSearchOptions());
}

function bindRadius() {
  let radiusTimer;
  function updateRadius(value) {
    const radius = setRadius(value);
    // Erst 300 ms nach der letzten Änderung erneut suchen.
    clearTimeout(radiusTimer);
    radiusTimer = setTimeout(() => changeSearchRadius(radius), 300);
  }

  $('#radiusDown').on('click', () => updateRadius(getRadius() - 1));
  $('#radiusUp').on('click', () => updateRadius(getRadius() + 1));
  $('#radiusInput').on('change', function () { updateRadius($(this).val()); });
}

function bindResultActions() {
  $('#sort-select').on('change', function () { changeSortOrder($(this).val()); });
  $('#tagFilterBar').on('click', '.tag-chip-btn', function () {
    if (this.dataset.tag) toggleTag(this.dataset.tag);
  });
  $('#resetTagFiltersBtn').on('click', resetTags);

  // [C6] Die Karten entstehen erst nach der Suche. Die Handler sitzen am
  // Container, der bereits beim Start vorhanden ist.
  const $results = $('#eventsContainer');
  $results.on('click', '#inlineResetTagsBtn', resetTags);
  $results.on('click', '.show-detail-btn', function (event) {
    event.stopPropagation();
    openResultDetails(Number(this.dataset.eventIndex));
  });
  $results.on('click', '.bookmark-card-btn', function (event) {
    event.stopPropagation();
    toggleResultBookmark(Number(this.dataset.eventIndex));
  });
  $results.on('click', '.event-card', function (event) {
    if ($(event.target).closest('button, a').length) return;
    openResultDetails(Number(this.dataset.eventIndex));
  });
  $results.on('keydown', '.event-card', function (event) {
    if (event.target !== this || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    openResultDetails(Number(this.dataset.eventIndex));
  });
}

function bindDetailActions() {
  $('#backToResultsBtn').on('click', function () {
    appState.currentEvent = null;
    showResultsView(appState.events.length > 0);
  });
  $('#bookmarkBtn').on('click', openBookmarks);
  $('#bookmarkEventBtn').on('click', toggleCurrentBookmark);
  $(document).on('blbs:openMapEvent', function (_, event) {
    openDetailsFromMapOrBookmark(event);
  });
}
