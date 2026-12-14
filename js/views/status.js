// ================================================================
// [C7] [C8] [C11] [C12] [C14] Ladeanzeige und Meldungen
// LERNRELEVANZ: HOCH
// d-none blendet ein Element über Bootstrap aus. Zuerst entfernen wir diese
// Klasse. hide setzt den Startpunkt für fadeIn. Der Callback von fadeOut
// läuft nach der Animation. Die Meldungsbox bleibt beim Schliessen im DOM,
// damit die nächste Meldung sie wieder nutzen kann.
// ================================================================

let alertTimeoutId = null;

/**
 * Steuert den globalen Lade-Spinner.
 *
 * @param {boolean} isLoading
 */
export function showLoading(isLoading) {
  if (isLoading) {
    $('#loadingSpinner').stop(true, true).removeClass('d-none').hide().fadeIn(200);
  } else {
    $('#loadingSpinner').fadeOut(200, function () {
      $(this).addClass('d-none').css('display', '');
    });
  }
}

/**
 * Zeigt eine Bootstrap-Alert-Box mit automatischem Ausblenden nach 8 Sekunden.
 *
 * @param {string} message
 * @param {string} [type='warning']
 */
export function showAlert(message, type) {
  type = type || 'warning';
  if (alertTimeoutId) {
    clearTimeout(alertTimeoutId);
    alertTimeoutId = null;
  }

  $('#alertBox')
    // [C12] Frühere Animation beenden, damit sie die neue Meldung nicht ausblendet.
    .stop(true, true)
    .removeClass()
    .addClass('alert alert-' + type + ' alert-dismissible mt-4')
    .html(
      message +
      '<button type="button" class="btn-close" id="closeAlertBtn" aria-label="Schliessen"></button>'
    )
    .removeClass('d-none')
    .hide()
    .fadeIn(300);

  alertTimeoutId = setTimeout(function () {
    $('#alertBox').fadeOut(400, function () {
      $(this).addClass('d-none');
    });
  }, 8000);
}

/**
 * Blendet die Alert-Box aus.
 */
export function hideAlert() {
  clearTimeout(alertTimeoutId);
  $('#alertBox').stop(true, true).addClass('d-none');
}

/**
 * Setzt Ergebnis- und Detail-Ansicht vor einer neuen Suche zurück.
 */
export function resetViews() {
  $('#detailSection').hide().addClass('d-none');
  $('#resultsSection').hide().addClass('d-none');
  $('#eventsContainer').empty();
  $('#tagFilterBar').empty();
  $('#tagFilterSection').addClass('d-none');
  $('#datasourceBadge').remove();
  hideAlert();
}

/**
 * Wechselt zurück von der Detail- zur Ergebnisliste.
 */
export function showResultsView(hasResults) {
  $('#detailSection').slideUp(300, function () {
    $(this).addClass('d-none').css('display', '');
  });
  if (hasResults) $('#resultsSection').removeClass('d-none').hide().fadeIn(400);
}

/**
 * Zeigt das Datenquellen-Badge im Ergebnis-Header.
 *
 * @param {'eventfrog'|'opendata-bs'} source
 */
export function updateDatasourceBadge(source) {
  $('#datasourceBadge').remove();

  let badgeHtml = '';
  if (source === 'eventfrog') {
    badgeHtml =
      '<span id="datasourceBadge" class="badge bg-success ms-1 align-middle" ' +
      'title="Daten werden live über die offizielle Eventfrog Public API (via Cloudflare Worker) bezogen">' +
      '<i class="bi bi-cloud-check me-1"></i>Datenquelle: Eventfrog API' +
      '</span>';
  } else {
    badgeHtml =
      '<span id="datasourceBadge" class="badge bg-info text-dark ms-1 align-middle" ' +
      'title="Eventfrog-Proxy nicht erreichbar oder keine Events gefunden – Fallback aktiv">' +
      '<i class="bi bi-database me-1"></i>Datenquelle: Open Data Basel-Stadt (Fallback)' +
      '</span>';
  }

  $('#resultsHeading').append(badgeHtml);
}
