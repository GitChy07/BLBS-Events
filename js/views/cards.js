// ================================================================
// [C7] [C12] [C13] [C14] [C15] [C16] Aus Events werden Bootstrap-Karten
// LERNRELEVANZ: HOCH
// empty entfernt die alten Treffer. forEach ruft die Funktion für jedes Event
// mit Objekt und Index auf. append setzt die neue Karte ins DOM. col-12,
// col-md-6 und col-lg-4 ergeben eine, zwei oder drei Spalten. delay und
// fadeIn lassen die Karten zeitversetzt erscheinen.
// ================================================================

import { enforceHttpsUrl } from '../helpers/format.js';
import { esc, getKategorieIcon, handleEventImageError } from './content.js';
import { showAlert } from './status.js';

/**
 * Rendert Event-Cards in #eventsContainer und blendet #resultsSection ein.
 *
 * @param {Array<Object>} events
 * @param {Array<string>} bookmarks
 * @param {boolean} [hasActiveTagFilter=false]
 * @param {string} [earliestTime]
 */
export function renderEvents(events, bookmarks, hasActiveTagFilter, earliestTime) {
  const $container  = $('#eventsContainer');
  const bookmarkArr = Array.isArray(bookmarks) ? bookmarks : [];
  $container.empty();

  if (!events || events.length === 0) {
    if (hasActiveTagFilter) {
      $container.html(
        '<div class="col-12">' +
          '<div class="alert alert-info d-flex justify-content-between align-items-center flex-wrap gap-2 mb-0">' +
            '<span><i class="bi bi-funnel me-2"></i>Keine Events entsprechen allen ausgewählten Tags.</span>' +
            '<button id="inlineResetTagsBtn" type="button" class="btn btn-sm btn-outline-primary">' +
              '<i class="bi bi-x-circle me-1"></i>Filter zurücksetzen' +
            '</button>' +
          '</div>' +
        '</div>'
      );
      $('#resultsSection').removeClass('d-none').show();
    } else {
      showAlert(
        '<i class="bi bi-search me-2"></i>' +
        (earliestTime
          ? 'Keine Events ab ' + esc(earliestTime) + ' Uhr gefunden. Passe die Uhrzeit, den Radius oder die Kategorie an.'
          : 'Keine Events im gewählten Bereich gefunden. Bitte Radius oder Kategorie anpassen.'),
        'warning'
      );
      $('#resultsSection').addClass('d-none');
    }
    return;
  }

  // [C16] Ein Eintrag ergibt eine Karte mit Titel, Datum, Ort und optionalem Preis.
  events.forEach(function (evt, index) {
    const titel      = evt.title    || 'Unbekannter Event';
    const datum      = evt.date     || '–';
    const ort        = evt.location || '–';
    const kategorie  = evt.category || 'all';
    const distanz    = typeof evt.distanceKm === 'number'
      ? evt.distanceKm + ' km'
      : (typeof evt.distance === 'number' ? evt.distance + ' km' : (evt.distance || '–'));
    const bildUrl    = enforceHttpsUrl(evt.imageUrl || '');
    const kurzInfo   = evt.shortDescription || '';
    const preisInfo  = evt.price && evt.price !== 'k. A.' ? evt.price : '';
    const linkUrl    = evt.url || evt.presaleLink || '';
    const istGemerkt = bookmarkArr.indexOf(String(evt.id)) !== -1;
    const evtTags    = Array.isArray(evt.tags) ? evt.tags.slice(0, 4) : [];

    const kurzText = kurzInfo.length > 110 ? kurzInfo.substring(0, 107).trim() + ' …' : kurzInfo;

    const badgeFarbe = {
      markets:  'bg-success',
      concerts: 'bg-danger',
      culture:  'bg-info text-dark',
      all:      'bg-secondary'
    }[kategorie] || 'bg-secondary';

    const kategorieLabel = {
      markets:  'Märkte & Dorffeste',
      concerts: 'Konzerte & Party',
      culture:  'Kultur & Familie',
      all:      'Allgemein'
    }[kategorie] || kategorie;

    const kategorieIcon = getKategorieIcon(kategorie);

    let tagsHtml = '';
    if (evtTags.length > 0) {
      tagsHtml = '<div class="d-flex flex-wrap gap-1 mb-2">';
      evtTags.forEach(function (tag) {
        const isSmart = tag === 'Gratis' || tag === 'Heute' || tag === 'Wochenende' || tag === 'Abends';
        tagsHtml +=
          '<span class="badge ' + (isSmart ? 'bg-warning-subtle text-dark border border-warning-subtle' : 'bg-light text-secondary border') + ' fw-normal">' +
            esc(tag) +
          '</span>';
      });
      tagsHtml += '</div>';
    }

    // [C13] [C15] Das Raster hat 12 Einheiten. data-event-index verbindet
    // die Karte mit ihrem Platz in der aktuellen Sortierung.
    const $card = $(
      '<div class="col-12 col-md-6 col-lg-4">' +
        '<div class="card h-100 shadow-sm event-card" ' +
             'data-event-index="' + index + '" role="group" tabindex="0" ' +
             'aria-label="Event: ' + esc(titel) + '">' +

          '<div class="card-img-top d-flex align-items-center justify-content-center bg-light border-bottom overflow-hidden" style="height:160px;">' +
            (bildUrl
              ? '<img referrerpolicy="no-referrer" src="' + esc(bildUrl) + '" ' +
                'data-original-src="' + esc(bildUrl) + '" class="w-100 h-100" ' +
                'style="object-fit:cover;" alt="' + esc(titel) + '" ' +
                '>'
              : '<i class="bi ' + kategorieIcon + '" style="font-size:3rem;"></i>') +
          '</div>' +

          '<div class="card-body d-flex flex-column">' +

            '<div class="d-flex justify-content-between align-items-start gap-1 mb-2">' +
              '<span class="badge ' + badgeFarbe + '">' + esc(kategorieLabel) + '</span>' +
              '<span class="badge bg-light text-dark border">' +
                '<i class="bi bi-signpost-split me-1"></i>' + esc(distanz) +
              '</span>' +
            '</div>' +

            '<h3 class="card-title h6 mb-2">' + esc(titel) + '</h3>' +

            tagsHtml +

            (kurzText
              ? '<p class="card-text small text-secondary mb-2">' + esc(kurzText) + '</p>'
              : '') +

            '<ul class="list-unstyled small text-muted mb-0 mt-auto">' +
              '<li class="mb-1"><i class="bi bi-calendar3 me-1 text-primary"></i>' + esc(datum) + '</li>' +
              '<li class="' + (preisInfo ? 'mb-1' : '') + '"><i class="bi bi-geo-alt me-1 text-primary"></i>' + esc(ort) + '</li>' +
              (preisInfo
                ? '<li><i class="bi bi-ticket-perforated me-1 text-primary"></i>' + esc(preisInfo) + '</li>'
                : '') +
            '</ul>' +

          '</div>' +

          '<div class="card-footer d-flex gap-2 justify-content-end">' +
            '<button class="btn btn-outline-secondary btn-sm bookmark-card-btn" ' +
                    'data-event-index="' + index + '" type="button" ' +
                    'title="' + (istGemerkt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen') + '">' +
              '<i class="bi ' + (istGemerkt ? 'bi-bookmark-fill' : 'bi-bookmark') + '"></i>' +
            '</button>' +
            (linkUrl
              ? '<a href="' + esc(linkUrl) + '" target="_blank" rel="noopener noreferrer" ' +
                   'class="btn btn-outline-success btn-sm" title="Auf Eventfrog öffnen">' +
                  '<i class="bi bi-box-arrow-up-right"></i>' +
                '</a>'
              : '') +
            '<button class="btn btn-primary btn-sm show-detail-btn" ' +
                    'data-event-index="' + index + '" type="button">' +
              '<i class="bi bi-train-front me-1"></i>Details &amp; ÖV-Anreise' +
            '</button>' +
          '</div>' +

        '</div>' +
      '</div>'
    ).hide();

    $card.find('img').on('error', function () {
      handleEventImageError(this, kategorieIcon);
    });
    $container.append($card);
    // [C12] Höchstens zwölf Zeitabstände, damit grosse Listen schnell erscheinen.
    $card.delay(Math.min(index, 12) * 45).fadeIn(260);
  });

  $('#resultsSection').removeClass('d-none').hide().fadeIn(250);
}
