// ================================================================
// [C6] [C7] [C8] [C13] [C14] Merkliste im Bootstrap-Dialog
// LERNRELEVANZ: HOCH
// Die Zahl im Badge folgt der Merkliste. Beim Öffnen erzeugen wir den Dialog,
// beim Schliessen entfernen wir ihn. Die übergebenen Funktionen kümmern
// sich um die gespeicherten IDs.
// ================================================================

import { esc } from './content.js';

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
 * @param {boolean} istGemerkt
 */
export function updateBookmarkButton(istGemerkt) {
  $('#bookmarkEventBtn').attr('aria-label', istGemerkt ? 'Von Merkliste entfernen' : 'Event zur Merkliste hinzufügen');
  if (istGemerkt) {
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
 * @param {boolean} istGemerkt
 */
export function updateCardBookmarkState(cardIndex, istGemerkt) {
  const $btn  = $('#eventsContainer .bookmark-card-btn[data-event-index="' + cardIndex + '"]');
  const $icon = $btn.find('i');
  $icon.toggleClass('bi-bookmark', !istGemerkt).toggleClass('bi-bookmark-fill', istGemerkt);
  $btn.attr('title', istGemerkt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen');
}

/**
 * Öffnet das Merklisten-Modal mit allen gemerkten Einträgen.
 *
 * @param {Array<{id: string, title: string, date: string}>} items
 * @param {Function} removeItem Entfernt die übergebene ID.
 * @param {Function} clearItems Leert die Merkliste.
 */
export function showBookmarkModal(items, removeItem, clearItems) {
  $('#bookmarkModal').remove();

  let modalBody = '';
  if (!items || items.length === 0) {
    modalBody =
      '<p class="text-muted text-center py-4">' +
      '<i class="bi bi-bookmark-x me-2 fs-4"></i><br>Noch keine Events gemerkt.' +
      '</p>';
  } else {
    modalBody = '<ul class="list-group list-group-flush">';
    items.forEach(function (item) {
      modalBody +=
        '<li class="list-group-item d-flex justify-content-between align-items-center">' +
          '<div>' +
            '<strong>' + esc(item.title) + '</strong><br>' +
            '<small class="text-muted"><i class="bi bi-calendar3 me-1"></i>' + esc(item.date || '–') + '</small>' +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger remove-bookmark-btn" ' +
                  'data-id="' + esc(item.id) + '" title="Von Merkliste entfernen">' +
            '<i class="bi bi-trash3"></i>' +
          '</button>' +
        '</li>';
    });
    modalBody += '</ul>';
  }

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
          '<div class="modal-body p-0">' + modalBody + '</div>' +
          '<div class="modal-footer">' +
            (items && items.length > 0
              ? '<button type="button" id="clearBookmarksBtn" ' +
                'class="btn btn-outline-danger btn-sm">' +
                '<i class="bi bi-trash3 me-1"></i>Alle entfernen</button>'
              : '') +
            '<button type="button" class="btn btn-secondary btn-sm" ' +
                    'data-bs-dismiss="modal">Schliessen</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>'
  );

  $('body').append($modal);

  $modal.on('click', '.remove-bookmark-btn', function () {
    const id = String($(this).data('id'));
    bootstrap.Modal.getInstance($modal[0]).hide();
    removeItem(id);
  });

  $modal.on('click', '#clearBookmarksBtn', function () {
    bootstrap.Modal.getInstance($modal[0]).hide();
    clearItems();
  });

  const bsModal = new bootstrap.Modal($modal[0]);
  bsModal.show();

  $modal[0].addEventListener('hidden.bs.modal', function () {
    $modal.remove();
  });
}
