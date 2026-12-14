// ================================================================
// [C7] [C8] [C11] [C12] [C13] [C14] [C16] ÖV-Daten als Tabelle
// LERNRELEVANZ: HOCH
// Eine Verbindung ergibt eine Zeile, jede Spalte hat eine Überschrift. Ohne
// Verbindungen zeigen wir einen Hinweis. fadeIn macht das Erscheinen der
// Daten sichtbar.
// ================================================================

import { escapeHtml } from './content.js';

/**
 * Steuert den ÖV-Ladespinner in der Detailansicht.
 *
 * @param {boolean} isLoading
 */
export function showTransportLoading(isLoading) {
  if (isLoading) {
    $('#transportSpinner').removeClass('d-none');
    $('#transportList').empty();
  } else {
    $('#transportSpinner').addClass('d-none');
  }
}

/**
 * Zeigt eine Hinweis- oder Fehlermeldung im ÖV-Bereich an.
 *
 * @param {string} htmlMsg
 * @param {boolean} [isError=false]
 */
export function renderTransportMessage(htmlMsg, isError) {
  $('#transportList').html(
    '<p class="' + (isError ? 'text-danger' : 'text-muted') + ' mb-0">' + htmlMsg + '</p>'
  );
}

/**
 * Rendert die ÖV-Verbindungstabelle in #transportList.
 *
 * @param {string} fromLocation
 * @param {string} toLocation
 * @param {Array<Object>} rows
 */
export function renderTransportConnections(fromLocation, toLocation, rows) {
  // [C11] Auch bei HTTP 200 kann die Liste leer sein.
  if (!rows || rows.length === 0) {
    renderTransportMessage(
      '<i class="bi bi-info-circle me-1"></i>' +
      'Keine ÖV-Verbindungen von «' + escapeHtml(fromLocation) + '» nach «' + escapeHtml(toLocation) + '» gefunden.'
    );
    return;
  }

  let html =
    '<p class="small text-muted mb-2">' +
    '<i class="bi bi-geo-alt me-1"></i>' + escapeHtml(fromLocation) +
    ' <i class="bi bi-arrow-right mx-1"></i> ' + escapeHtml(toLocation) +
    '</p>' +
    '<table class="table table-sm table-hover table-striped align-middle mb-0" ' +
    'aria-label="ÖV-Verbindungen">' +
    '<thead class="table-success">' +
    '<tr>' +
      '<th scope="col"><i class="bi bi-clock me-1"></i>Abfahrt</th>' +
      '<th scope="col"><i class="bi bi-clock-history me-1"></i>Ankunft</th>' +
      '<th scope="col"><i class="bi bi-hourglass-split me-1"></i>Dauer</th>' +
      '<th scope="col"><i class="bi bi-arrow-left-right me-1"></i>Umstiege</th>' +
      '<th scope="col"><i class="bi bi-sign-stop me-1"></i>Gleis</th>' +
    '</tr>' +
    '</thead><tbody>';

  // [C16] Die Reihenfolge der Zellen entspricht den Spaltenüberschriften.
  rows.forEach(function (row) {
    html +=
      '<tr>' +
        '<td><strong>' + escapeHtml(row.abfahrt) + '</strong></td>' +
        '<td>' + escapeHtml(row.ankunft) + '</td>' +
        '<td>' + escapeHtml(row.dauer) + '</td>' +
        '<td class="text-center">' + escapeHtml(row.umstiege) + '</td>' +
        '<td class="text-center">' + escapeHtml(row.gleis) + '</td>' +
      '</tr>';
  });

  html += '</tbody></table>';
  $('#transportList').hide().html(html).fadeIn(300);
}
