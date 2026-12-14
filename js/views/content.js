// ================================================================
// [HILFSFUNKTION] [C5] [C14] Text und Bilder für die Ausgabe
// LERNRELEVANZ: MITTEL
// escapeHtml setzt einen Textknoten und liest dessen HTML-Schreibweise.
// Anführungszeichen müssen in Attributen zusätzlich maskiert werden. Bei
// einem Bildfehler versucht der Browser einmal den Worker und zeigt danach
// ein Symbol.
// ================================================================

import { WORKER_PROXY_URL } from '../core/state.js';
import { enforceHttpsUrl } from '../helpers/format.js';

/**
 * Maskiert Text für HTML und für Werte in Anführungszeichen.
 *
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
  const text = String(value ?? '');
  return $('<div>').text(text).html().replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Entfernt einige unerwünschte Tags und Attribute aus formatierten Beschreibungen.
 * Diese einfache Sperrliste bietet keinen vollständigen Schutz bei fremdem HTML.
 *
 * @param {string} html
 * @returns {string}
 */
export function sanitizeHtml(html) {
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
 * @param {string} category
 * @returns {string}
 */
export function getCategoryIcon(category) {
  return {
    markets:  'bi-shop text-success',
    concerts: 'bi-music-note-beamed text-danger',
    culture:  'bi-palette text-info',
    all:      'bi-calendar-event text-primary'
  }[category] || 'bi-calendar-event text-primary';
}

/**
 * [C6] [C7] Zweistufiger Fallback für Event-Bilder:
 * 1. Erster Ladefehler: Bild über Cloudflare Worker Proxy nachladen (data-proxy-tried="true").
 * 2. Schlägt auch der Proxy fehl: Sauberes Platzhalter-Banner mit Kategorie-Icon anzeigen.
 *
 * @param {HTMLImageElement} imgEl
 * @param {string} [categoryIcon='bi-calendar-event text-primary']
 */
export function handleEventImageError(imgEl, categoryIcon) {
  if (!imgEl) return;

  const iconClass   = categoryIcon || 'bi-calendar-event text-primary';
  const cleanImgUrl = enforceHttpsUrl(
    imgEl.getAttribute('data-original-src') || imgEl.getAttribute('src') || ''
  );

  if (imgEl.getAttribute('data-proxy-tried') !== 'true' && cleanImgUrl) {
    imgEl.setAttribute('data-proxy-tried', 'true');
    imgEl.src = WORKER_PROXY_URL + encodeURIComponent(cleanImgUrl);
    return;
  }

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
