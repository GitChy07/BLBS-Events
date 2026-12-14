// [C7] [C12] [C13] [C15] [C16] Für jedes Event entsteht eine Bootstrap-Karte.
import { SMART_TAG_ORDER } from '../core/state.js';
import { enforceHttpsUrl } from '../helpers/format.js';
import { escapeHtml, getCategoryIcon, handleEventImageError } from './content.js';
import { showAlert } from './status.js';

const CATEGORIES = {
  markets: { label: 'Märkte & Dorffeste', color: 'bg-success' },
  concerts: { label: 'Konzerte & Party', color: 'bg-danger' },
  culture: { label: 'Kultur & Familie', color: 'bg-info text-dark' },
  all: { label: 'Allgemein', color: 'bg-secondary' }
};

export function renderEvents(events, bookmarkIds, hasTagFilter, showResults = true) {
  const $container = $('#eventsContainer').empty();
  const $results = $('#resultsSection');

  if (!events || events.length === 0) {
    if (hasTagFilter) {
      $container.html(`
        <div class="col-12">
          <div class="alert alert-info d-flex justify-content-between align-items-center flex-wrap gap-2 mb-0">
            <span><i class="bi bi-funnel me-2"></i>Keine Events entsprechen allen ausgewählten Tags.</span>
            <button id="inlineResetTagsBtn" type="button" class="btn btn-sm btn-outline-primary">
              <i class="bi bi-x-circle me-1"></i>Filter zurücksetzen
            </button>
          </div>
        </div>`);
      if (showResults) $results.removeClass('d-none').show();
    } else if (showResults) {
      showAlert(
        '<i class="bi bi-search me-2"></i>Keine Events im gewählten Bereich gefunden. Bitte Radius oder Filter anpassen.',
        'warning'
      );
      $results.addClass('d-none');
    }
    return;
  }

  const savedIds = new Set(Array.isArray(bookmarkIds) ? bookmarkIds : []);
  for (const [index, event] of events.entries()) {
    const $card = createEventCard(event, index, savedIds.has(String(event.id)));
    $container.append($card);
    // [C12] Auch lange Ergebnislisten sollen schnell eingeblendet werden.
    $card.delay(Math.min(index, 12) * 45).fadeIn(260);
  }

  if (showResults) $results.removeClass('d-none').hide().fadeIn(250);
}

function createEventCard(event, index, isBookmarked) {
  const title = escapeHtml(event.title || 'Unbekannter Event');
  const category = event.category || 'all';
  const categoryInfo = CATEGORIES[category];
  const icon = getCategoryIcon(category);
  const imageUrl = escapeHtml(enforceHttpsUrl(event.imageUrl || ''));
  const linkUrl = escapeHtml(event.url || event.presaleLink || '');
  const price = event.price === 'k. A.' ? '' : event.price;
  const distance = typeof event.distanceKm === 'number' ? event.distanceKm : event.distance;
  const distanceText = typeof distance === 'number' ? distance + ' km' : distance || '–';

  const description = event.shortDescription || '';
  const shortDescription = description.length > 110 ? description.substring(0, 107).trim() + ' …' : description;
  const bookmarkLabel = isBookmarked ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  const bookmarkIcon = isBookmarked ? 'bi-bookmark-fill' : 'bi-bookmark';

  // [C13] [C15] Die Bootstrap-Spalten bestimmen, wie viele Karten nebeneinander stehen.
  // data-event-index ist der Platz des Events in der angezeigten Liste.
  const $card = $(`
    <div class="col-12 col-md-6 col-lg-4">
      <div class="card h-100 shadow-sm event-card" data-event-index="${index}" role="group" tabindex="0" aria-label="Event: ${title}">
        <div class="card-img-top d-flex align-items-center justify-content-center bg-light border-bottom overflow-hidden" style="height:160px;">
          ${imageUrl
            ? `<img referrerpolicy="no-referrer" src="${imageUrl}" data-original-src="${imageUrl}" class="w-100 h-100" style="object-fit:cover;" alt="${title}">`
            : `<i class="bi ${icon}" style="font-size:3rem;"></i>`}
        </div>
        <div class="card-body d-flex flex-column">
          <div class="d-flex justify-content-between align-items-start gap-1 mb-2">
            <span class="badge ${categoryInfo?.color || 'bg-secondary'}">${escapeHtml(categoryInfo?.label || category)}</span>
            <span class="badge bg-light text-dark border"><i class="bi bi-signpost-split me-1"></i>${escapeHtml(distanceText)}</span>
          </div>
          <h3 class="card-title h6 mb-2">${title}</h3>
          ${renderCardTags(event.tags)}
          ${shortDescription ? `<p class="card-text small text-secondary mb-2">${escapeHtml(shortDescription)}</p>` : ''}
          <ul class="list-unstyled small text-muted mb-0 mt-auto">
            <li class="mb-1"><i class="bi bi-calendar3 me-1 text-primary"></i>${escapeHtml(event.date || '–')}</li>
            <li class="${price ? 'mb-1' : ''}"><i class="bi bi-geo-alt me-1 text-primary"></i>${escapeHtml(event.location || '–')}</li>
            ${price ? `<li><i class="bi bi-ticket-perforated me-1 text-primary"></i>${escapeHtml(price)}</li>` : ''}
          </ul>
        </div>
        <div class="card-footer d-flex gap-2 justify-content-end">
          <button class="btn btn-outline-secondary btn-sm bookmark-card-btn" data-event-index="${index}" type="button" title="${bookmarkLabel}">
            <i class="bi ${bookmarkIcon}"></i>
          </button>
          ${linkUrl ? `<a href="${linkUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm" title="Auf Eventfrog öffnen"><i class="bi bi-box-arrow-up-right"></i></a>` : ''}
          <button class="btn btn-primary btn-sm show-detail-btn" data-event-index="${index}" type="button">
            <i class="bi bi-train-front me-1"></i>Details &amp; ÖV-Anreise
          </button>
        </div>
      </div>
    </div>
  `).hide();

  $card.find('img').on('error', function () { handleEventImageError(this, icon); });
  return $card;
}

function renderCardTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return '';
  const badges = tags.slice(0, 4).map(function (tag) {
    const color = SMART_TAG_ORDER.includes(tag)
      ? 'bg-warning-subtle text-dark border border-warning-subtle'
      : 'bg-light text-secondary border';
    return `<span class="badge ${color} fw-normal">${escapeHtml(tag)}</span>`;
  });
  return `<div class="d-flex flex-wrap gap-1 mb-2">${badges.join('')}</div>`;
}
