// ================================================================
// [C7] [C8] [C12] [C14] [C16] Detailansicht befüllen
// LERNRELEVANZ: HOCH
// text schreibt reinen Text in das gewählte Element. html interpretiert
// Markup. Bilder, Links und Veranstalter werden nur bei vorhandenen Daten
// eingeblendet. Nach fadeOut öffnet slideDown die Details.
// ================================================================

import { enforceHttpsUrl } from '../helpers/format.js';
import { updateBookmarkButton } from './bookmarks.js';
import { esc, sanitizeHtml, getKategorieIcon, handleEventImageError } from './content.js';

/**
 * Befüllt die Detail-Sektion mit allen Event-Feldern und blendet sie ein.
 *
 * @param {Object} eventObj
 * @param {boolean} isBookmarked
 */
export function showEventDetails(eventObj, isBookmarked) {
  if (!eventObj) return;

  $('#detailTitle').html(
    '<i class="bi bi-calendar2-event me-2"></i>' + esc(eventObj.title || 'Event-Details')
  );

  const cleanImgUrl    = enforceHttpsUrl(eventObj.imageUrl || '');
  const kategorieIcon  = getKategorieIcon(eventObj.category || 'all');
  const $detailImgWrap = $('#detailImageWrap');

  if (cleanImgUrl) {
    const $image = $('<img id="detailImage" class="w-100" referrerpolicy="no-referrer">');
    $image.css({ maxHeight: '260px', objectFit: 'cover' });
    $image.attr('alt', eventObj.title || 'Event-Bild');
    $image.on('error', function () {
      handleEventImageError(this, kategorieIcon);
    });
    $image.attr('src', cleanImgUrl);
    $detailImgWrap.empty().append($image).removeClass('d-none');
  } else {
    $detailImgWrap.empty().addClass('d-none');
  }

  // [C7] [C16] Die dd-Elemente existieren bereits. Nur ihr Inhalt ändert sich.
  $('#detailDate').text(eventObj.date || '–');
  $('#detailLocation').text(eventObj.location || '–');

  const distVal = typeof eventObj.distanceKm === 'number'
    ? eventObj.distanceKm
    : (typeof eventObj.distance === 'number' ? eventObj.distance : null);

  $('#detailDistance').text(
    distVal !== null ? distVal + ' km Luftlinie' : (eventObj.distance || '–')
  );

  if (eventObj.organizer) {
    $('#detailOrganizer').text(eventObj.organizer).removeClass('d-none');
    $('#detailOrganizerLabel').removeClass('d-none');
  } else {
    $('#detailOrganizer').text('–').addClass('d-none');
    $('#detailOrganizerLabel').addClass('d-none');
  }

  $('#detailPrice').text(eventObj.price || 'k. A.');
  $('#detailAge').text(
    eventObj.minAge ? 'Ab ' + eventObj.minAge + ' Jahren' : 'Keine Altersbeschränkung'
  );

  const $shortDesc    = $('#detailShortDescription');
  const cleanFullHtml = eventObj.descriptionHtml ? sanitizeHtml(eventObj.descriptionHtml) : '';

  if (eventObj.shortDescription) {
    $shortDesc.text(eventObj.shortDescription).removeClass('d-none');
  } else {
    $shortDesc.text('').addClass('d-none');
  }

  if (cleanFullHtml) {
    $('#detailDescription').html(cleanFullHtml);
  } else {
    $('#detailDescription').text(
      eventObj.description && eventObj.description !== eventObj.shortDescription
        ? eventObj.description
        : (eventObj.shortDescription ? '' : 'Keine Beschreibung vorhanden.')
    );
  }

  let linksHtml = '';
  if (eventObj.url) {
    linksHtml +=
      '<a href="' + esc(eventObj.url) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="btn btn-success btn-sm me-2 mb-1">' +
      '<i class="bi bi-box-arrow-up-right me-1"></i>Auf Eventfrog ansehen</a>';
  }
  if (eventObj.presaleLink && eventObj.presaleLink !== eventObj.url) {
    linksHtml +=
      '<a href="' + esc(eventObj.presaleLink) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="btn btn-outline-primary btn-sm mb-1">' +
      '<i class="bi bi-ticket-perforated me-1"></i>Tickets / Vorverkauf</a>';
  }

  if (linksHtml) {
    $('#detailLinks').html(linksHtml).removeClass('d-none');
    $('#detailLinksLabel').removeClass('d-none');
  } else {
    $('#detailLinks').empty().addClass('d-none');
    $('#detailLinksLabel').addClass('d-none');
  }

  updateBookmarkButton(isBookmarked);

  // [C12] Erst nach dem Ausblenden öffnen wir die neue Ansicht.
  $('#resultsSection').fadeOut(200, function () {
    $(this).addClass('d-none').css('display', '');
    $('#detailSection').removeClass('d-none').hide().slideDown(300);
    document.getElementById('detailTitle').focus({ preventScroll: true });
    $('html, body').animate({ scrollTop: $('#detailSection').offset().top - 80 }, 400);
  });
}
