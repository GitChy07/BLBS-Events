/**
 * BLBS-Events – ui.js
 * Kapselt alle rein visuellen DOM-Interaktionen, UI-Komponenten und Event-Delegationen:
 *   - Live-Autocomplete-Dropdown (Position, Öffnen/Schliessen, Tastaturnavigation, Debounce)
 *   - Präzise 1-km-Radius-Steuerung (Zahlenfeld und Pfeile)
 *   - Dynamische Tag-Filter-Pills (Mehrfachauswahl & Reset)
 *   - Sortier-Leiste (#sort-select)
 *   - Event-Cards, Detail-Ansicht, Bild-Fallback-Logik, Spinner, Alerts & Merklisten-Modal
 *
 * Kommuniziert über klare Callbacks (window.BLBS_UI.init(callbacks)) mit js/app.js.
 */

'use strict';

(function (window, $) {

  // =========================================================================
  // INTERNER UI-ZUSTAND
  // =========================================================================

  let callbacks = {};
  let autocompleteTimer = null;
  let currentSuggestions = [];
  let activeSuggestionIdx = -1;
  let alertTimeoutId = null;

  const SORT_LABELS = {
    'date-asc':      'Datum: Nächste zuerst',
    'date-desc':     'Datum: Späteste zuerst',
    'distance-asc':  'Distanz: Nächste zuerst',
    'distance-desc': 'Distanz: Weiteste zuerst',
    'price-asc':     'Preis: Günstigste / Gratis zuerst',
    'price-desc':    'Preis: Teuerste zuerst',
    'title-asc':     'Titel: A – Z',
    'title-desc':    'Titel: Z – A',
    'venue-asc':     'Veranstaltungsort: A – Z'
  };

  // =========================================================================
  // GEMEINSAME DARSTELLUNGS-HELFER (XSS, HTTPS, HTML-Sanitizer, Bilder)
  // =========================================================================

  /**
   * XSS-sicheres Escaping für Textausgaben in HTML-Strings.
   *
   * @param {*} wert
   * @returns {string}
   */
  function esc(wert) {
    return $('<div>').text(String(wert === undefined || wert === null ? '' : wert)).html();
  }

  /**
   * Erzwingt HTTPS für Bild-URLs, um Mixed Content auf GitHub Pages (https://) zu verhindern.
   *
   * @param {string} rawUrl
   * @returns {string}
   */
  function enforceHttpsUrl(rawUrl) {
    return rawUrl ? String(rawUrl).trim().replace(/^http:\/\//i, 'https://') : '';
  }

  /**
   * Bereinigt HTML-Beschreibungen (z. B. descriptionAsHTML) von unsicheren Tags/Attributen.
   *
   * @param {string} html
   * @returns {string}
   */
  function sanitizeHtml(html) {
    if (!html) return '';
    const $tmp = $('<div>').html(String(html));
    $tmp.find('script, iframe, object, embed, form, style, link, meta').remove();
    $tmp.find('*').each(function () {
      const el = this;
      Array.from(el.attributes).forEach(function (attr) {
        const name = attr.name.toLowerCase();
        const val  = String(attr.value || '').trim().toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
          el.removeAttribute(attr.name);
        }
      });
      if (el.tagName === 'A') {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    });
    return $tmp.html();
  }

  /**
   * Liefert die Bootstrap-Icon-Klasse für eine Event-Kategorie.
   *
   * @param {string} kategorie
   * @returns {string}
   */
  function getKategorieIcon(kategorie) {
    return {
      markets:  'bi-shop text-success',
      concerts: 'bi-music-note-beamed text-danger',
      culture:  'bi-palette text-info',
      all:      'bi-calendar-event text-primary'
    }[kategorie] || 'bi-calendar-event text-primary';
  }

  /**
   * Zweistufiger onerror-Fallback für Event-Bilder:
   * 1. Erster Ladefehler: Bild über Cloudflare Worker Proxy nachladen (data-proxy-tried="true").
   * 2. Schlägt auch der Proxy fehl: Sauberes Platzhalter-Banner mit Kategorie-Icon anzeigen.
   *
   * @param {HTMLImageElement} imgEl
   * @param {string} [kategorieIcon='bi-calendar-event text-primary']
   */
  function handleEventImageError(imgEl, kategorieIcon) {
    if (!imgEl) return;

    const iconClass   = kategorieIcon || 'bi-calendar-event text-primary';
    const cleanImgUrl = enforceHttpsUrl(
      imgEl.getAttribute('data-original-src') || imgEl.getAttribute('src') || ''
    );

    if (imgEl.getAttribute('data-proxy-tried') !== 'true' && cleanImgUrl) {
      imgEl.setAttribute('data-proxy-tried', 'true');
      imgEl.src = 'https://blbs-event-proxy.mianizzda.workers.dev/?url=' + encodeURIComponent(cleanImgUrl);
      return;
    }

    imgEl.onerror = null;

    if (imgEl.id === 'detailImage') {
      $('#detailImageWrap')
        .html(
          '<div class="d-flex align-items-center justify-content-center bg-light" style="height:180px;">' +
            '<i class="bi ' + iconClass + '" style="font-size:3.5rem;"></i>' +
          '</div>'
        )
        .removeClass('d-none');
    } else if (imgEl.parentElement) {
      imgEl.parentElement.innerHTML =
        '<i class="bi ' + iconClass + '" style="font-size:3rem;"></i>';
    }
  }
  window.handleEventImageError = handleEventImageError;

  // =========================================================================
  // LADE-SPINNER, ALERTS & ANSICHTS-UMSCHALTUNG
  // =========================================================================

  /**
   * Steuert den globalen Lade-Spinner.
   *
   * @param {boolean} laedt
   */
  function showLoading(laedt) {
    if (laedt) {
      $('#loadingSpinner').removeClass('d-none').hide().fadeIn(200);
    } else {
      $('#loadingSpinner').fadeOut(200, function () {
        $(this).addClass('d-none').css('display', '');
      });
    }
  }

  /**
   * Zeigt eine Bootstrap-Alert-Box mit automatischem Ausblenden nach 8 Sekunden.
   *
   * @param {string} meldung
   * @param {string} [typ='warning']
   */
  function showAlert(meldung, typ) {
    typ = typ || 'warning';
    if (alertTimeoutId) {
      clearTimeout(alertTimeoutId);
      alertTimeoutId = null;
    }

    $('#alertBox')
      .removeClass()
      .addClass('alert alert-' + typ + ' alert-dismissible mt-4')
      .html(
        meldung +
        '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Schliessen"></button>'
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
  function hideAlert() {
    $('#alertBox').addClass('d-none');
  }

  /**
   * Setzt Ergebnis- und Detail-Ansicht vor einer neuen Suche zurück.
   */
  function resetViews() {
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
  function showResultsView() {
    $('#detailSection').slideUp(300, function () {
      $(this).addClass('d-none').css('display', '');
    });
    $('#resultsSection').removeClass('d-none').hide().fadeIn(400);
  }

  /**
   * Zeigt das Datenquellen-Badge im Ergebnis-Header.
   *
   * @param {'eventfrog'|'opendata-bs'} quelle
   */
  function updateDatasourceBadge(quelle) {
    $('#datasourceBadge').remove();

    let badgeHtml = '';
    if (quelle === 'eventfrog') {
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

  // =========================================================================
  // RADIUS-STEUERUNG IN 1-KM-SCHRITTEN
  // =========================================================================

  /**
   * Begrenzt einen Radiuswert auf ganze Kilometer zwischen 1 und 50.
   *
   * @param {*} val
   * @returns {number}
   */
  function clampRadius(val) {
    const parsed = parseInt(val, 10);
    if (isNaN(parsed)) return 10;
    return Math.min(50, Math.max(1, parsed));
  }

  /**
   * Setzt den eingegebenen Radius auf einen gültigen Wert.
   *
   * @param {number|string} val
   * @returns {number}
   */
  function setRadius(val) {
    const r = clampRadius(val);
    $('#radiusInput').val(r);
    return r;
  }

  /**
   * Liefert den aktuell gewählten Radius in km (1–50).
   *
   * @returns {number}
   */
  function getRadius() {
    return clampRadius($('#radiusInput').val());
  }

  function getSearchOptions() {
    return {
      radius: getRadius(),
      category: $('#categorySelect').val(),
      earliestTime: $('#earliestTime').val()
    };
  }

  /**
   * Befüllt die Such- & Sortier-Steuerelemente (z. B. nach State-Restore).
   *
   * @param {{query?: string, radius?: number, category?: string, earliestTime?: string, sortBy?: string}} opts
   */
  function setFormValues(opts) {
    if (!opts) return;
    if (opts.query)    $('#locationInput').val(opts.query);
    if (opts.radius)   setRadius(opts.radius);
    if (opts.category) $('#categorySelect').val(opts.category);
    if (typeof opts.earliestTime === 'string') $('#earliestTime').val(opts.earliestTime);
    if (opts.sortBy)   setSortValue(opts.sortBy);
  }

  // =========================================================================
  // LIVE-AUTOCOMPLETE-DROPDOWN
  // =========================================================================

  /**
   * Schliesst das Autocomplete-Dropdown und setzt aktive Markierung zurück.
   */
  function closeAutocomplete() {
    currentSuggestions  = [];
    activeSuggestionIdx = -1;
    $('#locationAutocomplete').addClass('d-none').empty();
    $('#locationInput').attr('aria-expanded', 'false');
  }

  /**
   * Markiert einen Eintrag im Dropdown für Tastaturnavigation (ArrowUp/ArrowDown).
   *
   * @param {number} idx
   */
  function highlightSuggestion(idx) {
    const $items = $('#locationAutocomplete .autocomplete-item');
    $items.removeClass('active').attr('aria-selected', 'false');

    if (idx < 0 || idx >= $items.length) {
      activeSuggestionIdx = -1;
      return;
    }

    activeSuggestionIdx = idx;
    const $active = $items.eq(idx);
    $active.addClass('active').attr('aria-selected', 'true');

    // Bei längerer Liste in den sichtbaren Bereich scrollen
    const el = $active[0];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }

  /**
   * Wählt einen Vorschlag aus dem Dropdown aus und informiert js/app.js.
   *
   * @param {number} idx
   */
  function selectSuggestion(idx) {
    const item = currentSuggestions[idx];
    if (!item) return;

    $('#locationInput').val(item.label).removeClass('is-invalid');
    closeAutocomplete();

    if (typeof callbacks.onAutocompleteSelect === 'function') {
      callbacks.onAutocompleteSelect(item, getSearchOptions());
    }
  }

  /**
   * Rendert Ortsvorschläge im Dropdown direkt unter dem Ortseingabefeld.
   *
   * @param {Array<Object>} suggestions
   */
  function renderAutocompleteSuggestions(suggestions) {
    const $list = $('#locationAutocomplete');
    $list.empty();
    activeSuggestionIdx = -1;

    if (!Array.isArray(suggestions) || suggestions.length === 0) {
      closeAutocomplete();
      return;
    }

    currentSuggestions = suggestions;

    suggestions.forEach(function (item, idx) {
      const istRegion = item.kanton === 'BL' || item.kanton === 'BS';
      const kantonBadge = item.kanton
        ? '<span class="badge ' + (istRegion ? 'bg-primary' : 'bg-secondary') + ' ms-2">' + esc(item.kanton) + '</span>'
        : '';
      const originLabel = item.origin === 'zipcode' ? 'PLZ' : 'Gemeinde';

      const $li = $(
        '<li class="list-group-item list-group-item-action autocomplete-item d-flex justify-content-between align-items-center py-2 px-3" ' +
             'role="option" aria-selected="false" data-index="' + idx + '">' +
          '<div class="me-2 text-truncate">' +
            '<i class="bi bi-geo-alt-fill me-2 ' + (istRegion ? 'text-primary' : 'text-muted') + '"></i>' +
            '<span class="fw-medium">' + esc(item.label) + '</span>' +
          '</div>' +
          '<div class="d-flex align-items-center flex-shrink-0">' +
            '<small class="text-muted">' + esc(originLabel) + '</small>' +
            kantonBadge +
          '</div>' +
        '</li>'
      );

      $list.append($li);
    });

    $list.removeClass('d-none');
    $('#locationInput').attr('aria-expanded', 'true');
  }

  // =========================================================================
  // SORTIER-LEISTE & TAG-FILTER-PILLS
  // =========================================================================

  /**
   * Setzt den aktiven Wert von #sort-select.
   *
   * @param {string} sortKey
   */
  function setSortValue(sortKey) {
    if ($('#sort-select option[value="' + sortKey + '"]').length > 0) {
      $('#sort-select').val(sortKey);
    }
  }

  /**
   * Aktualisiert Trefferzahl & Sortier-Hinweistext im Header.
   *
   * @param {number} filteredCount
   * @param {number} totalCount
   * @param {string} sortKey
   */
  function updateResultsMeta(filteredCount, totalCount, sortKey) {
    const labelText = SORT_LABELS[sortKey] || 'Datum: Nächste zuerst';
    if (totalCount > filteredCount) {
      $('#resultsCount').text(filteredCount + ' von ' + totalCount);
    } else {
      $('#resultsCount').text(filteredCount);
    }
    $('#resultsSortInfo').text('(sortiert nach ' + labelText + ')');
  }

  /**
   * Rendert dynamische Tag-Filter-Pills mit Trefferanzahl (z. B. Konzert (12), Gratis (5)).
   *
   * @param {Array<{tag: string, count: number}>} tagStats
   * @param {Array<string>} activeTags
   */
  function renderTagFilters(tagStats, activeTags) {
    const $section  = $('#tagFilterSection');
    const $bar      = $('#tagFilterBar');
    const $resetBtn = $('#resetTagFiltersBtn');
    const activeSet = new Set((activeTags || []).map(function (t) { return String(t).toLowerCase(); }));

    $bar.empty();

    if (!Array.isArray(tagStats) || tagStats.length === 0) {
      $section.addClass('d-none');
      $resetBtn.addClass('d-none');
      return;
    }

    tagStats.forEach(function (entry) {
      const isActive = activeSet.has(String(entry.tag).toLowerCase());
      const $btn = $(
        '<button type="button" class="btn btn-sm tag-chip-btn ' +
          (isActive ? 'btn-primary active' : 'btn-outline-secondary bg-white') + '" ' +
          'aria-pressed="' + (isActive ? 'true' : 'false') + '" ' +
          'data-tag="' + esc(entry.tag) + '">' +
          '<span>' + esc(entry.tag) + '</span>' +
          '<span class="badge tag-count-badge ' + (isActive ? 'bg-light text-primary' : 'bg-secondary-subtle text-dark') + '">' +
            entry.count +
          '</span>' +
        '</button>'
      );
      $bar.append($btn);
    });

    if (activeSet.size > 0) {
      $resetBtn.removeClass('d-none');
    } else {
      $resetBtn.addClass('d-none');
    }

    $section.removeClass('d-none');
  }

  // =========================================================================
  // EVENT-CARDS & DETAIL-ANSICHT RENDERN
  // =========================================================================

  /**
   * Rendert Event-Cards in #eventsContainer und blendet #resultsSection ein.
   *
   * @param {Array<Object>} events
   * @param {Array<string>} bookmarks
   * @param {boolean} [hasActiveTagFilter=false]
   * @param {string} [earliestTime]
   */
  function renderEvents(events, bookmarks, hasActiveTagFilter, earliestTime) {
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
        $('#resultsSection').removeClass('d-none');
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

      const $card = $(
        '<div class="col-12 col-md-6 col-lg-4">' +
          '<div class="card h-100 shadow-sm event-card" ' +
               'data-event-index="' + index + '" role="button" tabindex="0" ' +
               'aria-label="Event: ' + esc(titel) + '">' +

            '<div class="card-img-top d-flex align-items-center justify-content-center bg-light border-bottom overflow-hidden" style="height:160px;">' +
              (bildUrl
                ? '<img referrerpolicy="no-referrer" src="' + esc(bildUrl) + '" ' +
                  'data-original-src="' + esc(bildUrl) + '" class="w-100 h-100" ' +
                  'style="object-fit:cover;" alt="' + esc(titel) + '" ' +
                  'onerror="handleEventImageError(this, \'' + kategorieIcon + '\');">'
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

      $container.append($card);
      $card.delay(Math.min(index, 12) * 45).fadeIn(260);
    });

    $('#resultsSection').removeClass('d-none').hide().fadeIn(250);
  }

  /**
   * Befüllt die Detail-Sektion mit allen Event-Feldern und blendet sie ein.
   *
   * @param {Object} eventObj
   * @param {boolean} isBookmarked
   */
  function showEventDetails(eventObj, isBookmarked) {
    if (!eventObj) return;

    $('#detailTitle').html(
      '<i class="bi bi-calendar2-event me-2"></i>' + esc(eventObj.title || 'Event-Details')
    );

    const cleanImgUrl    = enforceHttpsUrl(eventObj.imageUrl || '');
    const kategorieIcon  = getKategorieIcon(eventObj.category || 'all');
    const $detailImgWrap = $('#detailImageWrap');

    if (cleanImgUrl) {
      $detailImgWrap
        .html(
          '<img id="detailImage" referrerpolicy="no-referrer" ' +
          'src="' + esc(cleanImgUrl) + '" ' +
          'data-original-src="' + esc(cleanImgUrl) + '" ' +
          'alt="' + esc(eventObj.title || 'Event-Bild') + '" ' +
          'class="w-100" style="max-height: 260px; object-fit: cover;" ' +
          'onerror="handleEventImageError(this, \'' + kategorieIcon + '\');">'
        )
        .removeClass('d-none');
    } else {
      $detailImgWrap.empty().addClass('d-none');
    }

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

    $('#resultsSection').fadeOut(200, function () {
      $(this).addClass('d-none').css('display', '');
      $('#detailSection').removeClass('d-none').hide().slideDown(300);
      $('html, body').animate({ scrollTop: $('#detailSection').offset().top - 80 }, 400);
    });
  }

  // =========================================================================
  // MERKLISTE (BADGE, BUTTON, MODAL)
  // =========================================================================

  /**
   * Aktualisiert das Badge auf dem Merklisten-Button in der Navbar.
   *
   * @param {number} count
   */
  function updateBookmarkBadge(count) {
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
  function updateBookmarkButton(istGemerkt) {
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
  function updateCardBookmarkState(cardIndex, istGemerkt) {
    const $btn  = $('#eventsContainer .bookmark-card-btn[data-event-index="' + cardIndex + '"]');
    const $icon = $btn.find('i');
    $icon.toggleClass('bi-bookmark', !istGemerkt).toggleClass('bi-bookmark-fill', istGemerkt);
    $btn.attr('title', istGemerkt ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen');
  }

  /**
   * Öffnet das Merklisten-Modal mit allen gemerkten Einträgen.
   *
   * @param {Array<{id: string, title: string, date: string}>} items
   */
  function showBookmarkModal(items) {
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
      if (typeof callbacks.onRemoveBookmark === 'function') {
        callbacks.onRemoveBookmark(id);
      }
    });

    $modal.on('click', '#clearBookmarksBtn', function () {
      bootstrap.Modal.getInstance($modal[0]).hide();
      if (typeof callbacks.onClearBookmarks === 'function') {
        callbacks.onClearBookmarks();
      }
    });

    const bsModal = new bootstrap.Modal($modal[0]);
    bsModal.show();

    $modal[0].addEventListener('hidden.bs.modal', function () {
      $modal.remove();
    });
  }

  // =========================================================================
  // EVENT-BINDING & INITIALISIERUNG
  // =========================================================================

  /**
   * Registriert alle DOM-Listener und verknüpft sie mit den App-Callbacks.
   *
   * @param {Object} cbs
   */
  function init(cbs) {
    callbacks = cbs || {};

    // 1. Suchformular abschicken
    $('#searchForm').off('submit.blbs').on('submit.blbs', function (e) {
      e.preventDefault();
      closeAutocomplete();

      const query = $('#locationInput').val().trim();

      if (!query) {
        $('#locationInput').addClass('is-invalid');
        return;
      }
      $('#locationInput').removeClass('is-invalid');

      if (typeof callbacks.onSearchSubmit === 'function') {
        callbacks.onSearchSubmit(query, getSearchOptions());
      }
    });

    // 2. Ortseingabe: Live-Autocomplete mit 250 ms Debounce ab 2 Zeichen
    $('#locationInput').off('input.autocomplete').on('input.autocomplete', function () {
      const val = $(this).val().trim();
      $(this).removeClass('is-invalid');

      if (autocompleteTimer) {
        clearTimeout(autocompleteTimer);
        autocompleteTimer = null;
      }

      if (val.length < 2) {
        closeAutocomplete();
        return;
      }

      autocompleteTimer = setTimeout(function () {
        if (typeof callbacks.onAutocompleteQuery === 'function') {
          callbacks.onAutocompleteQuery(val);
        }
      }, 250);
    });

    // 3. Tastatur-Navigation im Autocomplete-Dropdown
    $('#locationInput').off('keydown.autocomplete').on('keydown.autocomplete', function (e) {
      const isOpen = !$('#locationAutocomplete').hasClass('d-none') && currentSuggestions.length > 0;
      if (!isOpen) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = activeSuggestionIdx < currentSuggestions.length - 1 ? activeSuggestionIdx + 1 : 0;
        highlightSuggestion(nextIdx);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = activeSuggestionIdx > 0 ? activeSuggestionIdx - 1 : currentSuggestions.length - 1;
        highlightSuggestion(prevIdx);
      } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
        e.preventDefault();
        selectSuggestion(activeSuggestionIdx);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeAutocomplete();
      }
    });

    // 4. Klick auf Autocomplete-Eintrag & Klick ausserhalb zum Schliessen
    $('#locationAutocomplete').off('click.autocomplete').on('click.autocomplete', '.autocomplete-item', function () {
      const idx = parseInt($(this).data('index'), 10);
      selectSuggestion(idx);
    });

    $(document).off('click.autocompleteOutside').on('click.autocompleteOutside', function (e) {
      if ($(e.target).closest('.location-autocomplete-wrap').length === 0) {
        closeAutocomplete();
      }
    });

    // 5. Radius-Steuerung: Stepper-Buttons (▲/▼), Direkteingabe mit Debounce (300 ms)
    let radiusDebounceTimer = null;

    function fireRadiusChange(r) {
      if (radiusDebounceTimer) {
        clearTimeout(radiusDebounceTimer);
      }
      radiusDebounceTimer = setTimeout(function () {
        radiusDebounceTimer = null;
        if (typeof callbacks.onRadiusChange === 'function') {
          callbacks.onRadiusChange(r);
        }
      }, 300);
    }

    // ▼ Minus-Button: um 1 verringern
    $('#radiusDown').off('click.radius').on('click.radius', function () {
      const r = setRadius(getRadius() - 1);
      fireRadiusChange(r);
    });

    // ▲ Plus-Button: um 1 erhöhen
    $('#radiusUp').off('click.radius').on('click.radius', function () {
      const r = setRadius(getRadius() + 1);
      fireRadiusChange(r);
    });

    // Bestätigung per Tab/Enter/Blur: Wert klemmen und Suche neu auslösen
    $('#radiusInput').off('change.radius').on('change.radius', function () {
      const r = setRadius($(this).val());
      fireRadiusChange(r);
    });

    // 6. Sortierung ändern
    $('#sort-select').off('change.sort').on('change.sort', function () {
      if (typeof callbacks.onSortChange === 'function') {
        callbacks.onSortChange($(this).val());
      }
    });

    // 7. Tag-Filter klicken & zurücksetzen
    $('#tagFilterBar').off('click.tagFilter').on('click.tagFilter', '.tag-chip-btn', function () {
      const tag = String($(this).data('tag') || '');
      if (tag && typeof callbacks.onTagToggle === 'function') {
        callbacks.onTagToggle(tag);
      }
    });

    $('#resetTagFiltersBtn').off('click.tagReset').on('click.tagReset', function () {
      if (typeof callbacks.onResetTags === 'function') {
        callbacks.onResetTags();
      }
    });

    // 8. Event-Cards Delegation (Details, Merken, Tastatur, Inline-Tag-Reset)
    const $container = $('#eventsContainer');

    $container.off('click.inlineTagReset').on('click.inlineTagReset', '#inlineResetTagsBtn', function () {
      if (typeof callbacks.onResetTags === 'function') {
        callbacks.onResetTags();
      }
    });

    $container.off('click.details').on('click.details', '.show-detail-btn', function (e) {
      e.stopPropagation();
      const idx = parseInt($(this).data('event-index'), 10);
      if (typeof callbacks.onSelectEvent === 'function') {
        callbacks.onSelectEvent(idx);
      }
    });

    $container.off('click.merken').on('click.merken', '.bookmark-card-btn', function (e) {
      e.stopPropagation();
      const idx = parseInt($(this).data('event-index'), 10);
      if (typeof callbacks.onToggleBookmarkEvent === 'function') {
        callbacks.onToggleBookmarkEvent(idx);
      }
    });

    $container.off('click.card').on('click.card', '.event-card', function (e) {
      if ($(e.target).closest('button, a').length) return;
      const idx = parseInt($(this).data('event-index'), 10);
      if (typeof callbacks.onSelectEvent === 'function') {
        callbacks.onSelectEvent(idx);
      }
    });

    $container.off('keydown.card').on('keydown.card', '.event-card', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const idx = parseInt($(this).data('event-index'), 10);
        if (typeof callbacks.onSelectEvent === 'function') {
          callbacks.onSelectEvent(idx);
        }
      }
    });

    // 9. Detail-Ansicht Zurück & Merkliste
    $('#backToResultsBtn').off('click.back').on('click.back', showResultsView);

    $('#bookmarkBtn').off('click.bookmarkOpen').on('click.bookmarkOpen', function () {
      if (typeof callbacks.onOpenBookmarks === 'function') {
        callbacks.onOpenBookmarks();
      }
    });

    $('#bookmarkEventBtn').off('click.bookmarkToggle').on('click.bookmarkToggle', function () {
      if (typeof callbacks.onToggleCurrentBookmark === 'function') {
        callbacks.onToggleCurrentBookmark();
      }
    });
  }

  // =========================================================================
  // ÖV-VERBINDUNGEN RENDERN
  // =========================================================================

  /**
   * Steuert den ÖV-Ladespinner in der Detailansicht.
   *
   * @param {boolean} isLoading
   */
  function showTransportLoading(isLoading) {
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
  function renderTransportMessage(htmlMsg, isError) {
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
  function renderTransportConnections(fromLocation, toLocation, rows) {
    if (!rows || rows.length === 0) {
      renderTransportMessage(
        '<i class="bi bi-info-circle me-1"></i>' +
        'Keine ÖV-Verbindungen von «' + esc(fromLocation) + '» nach «' + esc(toLocation) + '» gefunden.'
      );
      return;
    }

    let html =
      '<p class="small text-muted mb-2">' +
      '<i class="bi bi-geo-alt me-1"></i>' + esc(fromLocation) +
      ' <i class="bi bi-arrow-right mx-1"></i> ' + esc(toLocation) +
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

    rows.forEach(function (r) {
      html +=
        '<tr>' +
          '<td><strong>' + esc(r.abfahrt) + '</strong></td>' +
          '<td>' + esc(r.ankunft) + '</td>' +
          '<td>' + esc(r.dauer) + '</td>' +
          '<td class="text-center">' + esc(r.umstiege) + '</td>' +
          '<td class="text-center">' + esc(r.gleis) + '</td>' +
        '</tr>';
    });

    html += '</tbody></table>';
    $('#transportList').hide().html(html).fadeIn(300);
  }

  // Öffentliche API von window.BLBS_UI bereitstellen
  window.BLBS_UI = {
    init:                          init,
    esc:                           esc,
    enforceHttpsUrl:               enforceHttpsUrl,
    sanitizeHtml:                  sanitizeHtml,
    getKategorieIcon:              getKategorieIcon,
    showLoading:                   showLoading,
    showAlert:                     showAlert,
    hideAlert:                     hideAlert,
    resetViews:                    resetViews,
    showResultsView:               showResultsView,
    updateDatasourceBadge:         updateDatasourceBadge,
    setRadius:                     setRadius,
    getRadius:                     getRadius,
    setFormValues:                 setFormValues,
    renderAutocompleteSuggestions: renderAutocompleteSuggestions,
    closeAutocomplete:             closeAutocomplete,
    setSortValue:                  setSortValue,
    updateResultsMeta:             updateResultsMeta,
    renderTagFilters:              renderTagFilters,
    renderEvents:                  renderEvents,
    showEventDetails:              showEventDetails,
    updateBookmarkBadge:           updateBookmarkBadge,
    updateBookmarkButton:          updateBookmarkButton,
    updateCardBookmarkState:       updateCardBookmarkState,
    showBookmarkModal:             showBookmarkModal,
    showTransportLoading:          showTransportLoading,
    renderTransportMessage:        renderTransportMessage,
    renderTransportConnections:    renderTransportConnections
  };

}(window, jQuery));
