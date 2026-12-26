// ================================================================
// [C6] [C7] [C8] [C13] [C14] Merkliste im Bootstrap-Dialog
// LERNRELEVANZ: HOCH
// Die Zahl im Badge folgt der Merkliste. Beim Öffnen erzeugen wir den Dialog,
// beim Schliessen entfernen wir ihn. Ein Klick auf den Eintrag öffnet die
// gespeicherte Detailansicht nach dem Schliessen des Dialogs.
// ================================================================

import { escapeHtml } from './content.js';
import { todayInZurich } from '../helpers/format.js';

/**
 * Aktualisiert das Badge auf dem Merklisten-Button in der Navbar.
 *
 * @param {number} count
 */
export function updateBookmarkBadge(count) {
  const $badge = $('#bookmarkCount');
  if (count > 0) {
    $badge.text(count).removeClass('d-none');
  } else {
    $badge.addClass('d-none');
  }
}

/**
 * Aktualisiert den Merken-Button in der Detail-Sektion.
 *
 * @param {boolean} isBookmarked
 */
export function updateBookmarkButton(isBookmarked) {
  $('#bookmarkEventBtn').attr('aria-label', isBookmarked ? 'Von Merkliste entfernen' : 'Event zur Merkliste hinzufügen');
  if (isBookmarked) {
    $('#bookmarkIcon').removeClass('bi-bookmark').addClass('bi-bookmark-fill');
    $('#bookmarkBtnLabel').text('Gemerkt');
    $('#bookmarkEventBtn').removeClass('btn-outline-light').addClass('btn-light');
  } else {
    $('#bookmarkIcon').removeClass('bi-bookmark-fill').addClass('bi-bookmark');
    $('#bookmarkBtnLabel').text('Merken');
    $('#bookmarkEventBtn').removeClass('btn-light').addClass('btn-outline-light');
  }
}

/**
 * Aktualisiert das Merken-Icon auf einer einzelnen Card ohne komplettes Neurendern.
 *
 * @param {number} cardIndex
 * @param {boolean} isBookmarked
 */
export function updateCardBookmarkState(cardIndex, isBookmarked) {
  const $btn  = $('#eventsContainer .bookmark-card-btn[data-event-index="' + cardIndex + '"]');
  const $icon = $btn.find('i');
  $icon.toggleClass('bi-bookmark', !isBookmarked).toggleClass('bi-bookmark-fill', isBookmarked);
  $btn.attr('title', isBookmarked ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen');
}

function getEventStatus(item, today, time) {
  if (item.cancelled) return 'Abgesagt';
  const lastScheduledDay = item.scheduledDays?.reduce((last, day) => day > last ? day : last, '');
  const endDate = item.endDate || lastScheduledDay || item.startDate;
  if (!endDate) return 'Termin unbekannt';
  if (endDate < today || (endDate === today && item.endTime && item.endTime <= time)) return 'Abgelaufen';
  if (item.startDate > today || (item.startDate === today && item.startTime > time)) return 'Bevorstehend';
  return 'Aktuell';
}

function renderBookmarkList(items, pendingIds) {
  if (items.length === 0) {
    return '<p class="text-muted text-center py-4 mb-0">' +
      '<i class="bi bi-bookmark-x me-2 fs-4"></i><br>Noch keine Events gemerkt.' +
      '</p>';
  }

  const now = new Date();
  const today = todayInZurich(now);
  const time = now.toLocaleTimeString('de-CH', {
    timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const colors = {
    Bevorstehend: 'primary', Aktuell: 'success', Abgelaufen: 'secondary', Abgesagt: 'danger'
  };
  const rows = items.map(function (item) {
    const id = escapeHtml(item.id);
    let summary;
    if (item.title) {
      const status = getEventStatus(item, today, time);
      summary = '<button type="button" class="open-bookmark-btn btn btn-link text-start text-decoration-none text-break p-0" data-id="' + id + '">' +
        '<strong class="d-block">' + escapeHtml(item.title) + '</strong>' +
        '<span class="d-block small text-body-secondary"><i class="bi bi-calendar3 me-1" aria-hidden="true"></i>' +
          escapeHtml(item.date && item.date !== '–' ? item.date : 'Datum unbekannt') + '</span>' +
        '<span class="badge text-bg-' + (colors[status] || 'secondary') + '">' + escapeHtml(status) + '</span>' +
        '</button>';
    } else {
      const message = pendingIds.has(item.id) ? 'Eventdaten werden geladen …' : 'Eventdaten nicht verfügbar';
      summary = '<div class="text-break"><strong>Event #' + id + '</strong>' +
        '<div class="small text-body-secondary">' + message + '</div></div>';
    }
    return '<li class="list-group-item d-flex justify-content-between align-items-center gap-3">' + summary +
      '<button type="button" class="btn btn-sm btn-outline-danger flex-shrink-0 remove-bookmark-btn" ' +
        'data-id="' + id + '" aria-label="' + escapeHtml((item.title || 'Event #' + item.id) + ' von Merkliste entfernen') + '" ' +
        'title="Von Merkliste entfernen"><i class="bi bi-trash3" aria-hidden="true"></i></button></li>';
  });
  return '<ul class="list-group list-group-flush">' + rows.join('') + '</ul>';
}

export function showBookmarkModal(items, pendingIds, { openItem, removeItem, clearItems }) {
  const $modal = $(
    '<div class="modal fade" id="bookmarkModal" tabindex="-1" ' +
         'aria-labelledby="bookmarkModalLabel" aria-modal="true" role="dialog">' +
      '<div class="modal-dialog modal-dialog-scrollable">' +
        '<div class="modal-content">' +
          '<div class="modal-header bg-primary text-white">' +
            '<h2 class="modal-title h5" id="bookmarkModalLabel">' +
              '<i class="bi bi-bookmark-heart me-2"></i>Meine Merkliste' +
            '</h2>' +
            '<button type="button" class="btn-close btn-close-white" ' +
                    'data-bs-dismiss="modal" aria-label="Schliessen"></button>' +
          '</div>' +
          '<div class="modal-body p-0"></div>' +
          '<div class="modal-footer">' +
            '<button type="button" id="clearBookmarksBtn" class="btn btn-outline-danger btn-sm">' +
              '<i class="bi bi-trash3 me-1"></i>Alle entfernen</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" ' +
                    'data-bs-dismiss="modal">Schliessen</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>'
  );

  $('body').append($modal);
  const $body = $modal.find('.modal-body');
  const $clear = $modal.find('#clearBookmarksBtn');
  const bsModal = new bootstrap.Modal($modal[0]);
  let afterClose;

  function updateList(entries, loadingIds) {
    if (!$modal[0].isConnected) return;
    const focused = document.activeElement;
    const focusedInList = $body[0].contains(focused);
    $body.html(renderBookmarkList(entries, loadingIds));
    $clear.toggleClass('d-none', entries.length === 0);
    if (focusedInList) {
      const buttons = $body.find('button').get();
      const sameButton = buttons.find(button => button.dataset.id === focused.dataset.id && button.className === focused.className);
      (sameButton || buttons[0] || $modal.find('.btn-close')[0]).focus();
    }
  }

  $modal.on('click', '.open-bookmark-btn', function () {
    const id = this.dataset.id;
    afterClose = () => openItem(id);
    bsModal.hide();
  });

  $modal.on('click', '.remove-bookmark-btn', function () {
    removeItem(this.dataset.id);
  });

  $clear.on('click', function () {
    afterClose = clearItems;
    bsModal.hide();
  });

  $modal[0].addEventListener('hidden.bs.modal', function () {
    bsModal.dispose();
    $modal.remove();
    document.getElementById('bookmarkBtn').focus();
    afterClose?.();
  });

  updateList(items, pendingIds);
  bsModal.show();
  return updateList;
}
