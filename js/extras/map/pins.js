// ================================================================
// [EXTRA] [C6] [C7] [C8] [C14] [C16] Event-Markierungen
// LERNRELEVANZ: NIEDRIG
// Ein Marker fasst Events am selben Ort zusammen. Erst beim Öffnen entstehen
// die Details. trigger sendet die Auswahl an den Handler in core/events.js.
// Der gespeicherte Callback schliesst die vorige Markierung.
// ================================================================

import { handleEventImageError } from '../../views/content.js';

let closeActivePin;

export function closeMapPin() {
  closeActivePin?.();
}

export function createEventPin(group) {
  const first = group[0];
  const title = first.title || 'Veranstaltung';
  const $pin = $('<div class="event-map-pin">');
  const $toggle = $('<button type="button" class="event-map-toggle btn">')
    .attr({ 'aria-expanded': 'false', 'aria-label': group.length > 1 ? title + ' und weitere Events' : title })
    .appendTo($pin);
  const $preview = $('<span class="event-map-preview">').appendTo($toggle);
  const $photo = $('<span class="event-map-photo">')
    .append('<i class="bi bi-calendar-event" aria-hidden="true"></i>').appendTo($preview);
  if (/^https:\/\//i.test(first.imageUrl || '')) {
    $('<img alt="" loading="lazy">').on('error', function () { handleEventImageError(this, 'bi-calendar-event'); })
      .attr('src', first.imageUrl).appendTo($photo);
  }
  $('<span class="event-map-title">').text(title).appendTo($preview);
  if (group.length > 1) $('<span class="badge text-bg-primary">').text(group.length).appendTo($preview);

  const $details = $('<div class="event-map-details" hidden>')
    .on('wheel', function (event) { event.stopPropagation(); }).appendTo($pin);
  function renderDetails() {
    if ($details.children().length) return;
    group.forEach(function (event) {
      const $entry = $('<div class="event-map-entry">').appendTo($details);
      $('<strong>').text(event.title || 'Veranstaltung').appendTo($entry);
      const place = event.venueName || event.location;
      const facts = [event.date, place, event.price, event.minAge ? 'Ab ' + event.minAge + ' Jahren' : '']
        .filter(value => value && value !== '–');
      facts.forEach(fact => $('<div class="small">').text(fact).appendTo($entry));
      const description = event.shortDescription || event.description;
      if (description) $('<p class="small my-2">').text(description).appendTo($entry);
      $('<button type="button" class="btn btn-sm btn-outline-primary mt-2">').text('Event öffnen')
        .on('click', function () { $(document).trigger('blbs:openMapEvent', [event]); }).appendTo($entry);
    });
  }

  let hovering = false;
  let pointerType;
  function close() {
    hovering = false;
    $toggle.attr('aria-expanded', 'false');
    $details.prop('hidden', true);
    $pin.removeClass('is-open');
    if (closeActivePin === close) closeActivePin = null;
  }
  function open() {
    if (closeActivePin === close) return;
    closeActivePin?.();
    closeActivePin = close;
    renderDetails();
    $toggle.attr('aria-expanded', 'true');
    $details.prop('hidden', false);
    $pin.addClass('is-open');
  }
  $pin.on('pointerenter', function (event) {
    if (event.originalEvent.pointerType !== 'mouse') return;
    hovering = true;
    open();
  }).on('pointerleave', function () {
    if (hovering) close();
  }).on('focusout', function (event) {
    if (!hovering && !$pin[0].contains(event.relatedTarget)) close();
  }).on('keydown', function (event) {
    if (event.key === 'Escape') {
      $toggle.trigger('focus');
      close();
    }
  }).on('click dblclick touchstart touchend', function (event) { event.stopPropagation(); });
  $toggle.on('pointerdown', function (event) {
    pointerType = event.originalEvent.pointerType;
  }).on('click', function (event) {
    if (hovering && pointerType === 'mouse' && event.originalEvent?.detail) return;
    if (closeActivePin === close) close();
    else open();
  });
  return $pin[0];
}
