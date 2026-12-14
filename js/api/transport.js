// ================================================================
// [C9] [C10] [C11] [C14] ÖV-Verbindungen
// LERNRELEVANZ: HOCH
// from und to bestimmen die Strecke. map wandelt jede Verbindung in eine
// Tabellenzeile mit lesbaren Werten um. Bei Erfolg und Fehler beendet
// complete die Ladeanzeige.
// ================================================================

import {
  showTransportLoading,
  renderTransportMessage,
  renderTransportConnections
} from '../views/transport.js';

export function fetchTransportConnections(fromLocation, toLocation) {
  $.ajax({
    url: 'https://transport.opendata.ch/v1/connections',
    method: 'GET',
    timeout: 15000,
    dataType: 'json',
    data: {
      from:  fromLocation,
      to:    toLocation,
      limit: 4
    },
    beforeSend: function () {
      showTransportLoading(true);
    },
    success: function (antwort) {
      // [C16] Aus dem Array der Antwort entstehen die Werte für die Tabellenzellen.
      const verbindungen = antwort?.connections || [];
      const rows = verbindungen.map(function (conn) {
        return {
          abfahrt:  formatTime(conn.from?.departure),
          ankunft:  formatTime(conn.to?.arrival),
          dauer:    formatDuration(conn.duration),
          umstiege: typeof conn.transfers === 'number' ? String(conn.transfers) : '–',
          gleis:    conn.from?.platform || '–'
        };
      });
      renderTransportConnections(fromLocation, toLocation, rows);
    },
    error: function (xhr, status, fehler) {
      console.error('[fetchTransportConnections] Fehler:', status, fehler);
      // [C11] Fehler der Anfrage. Eine leere Liste prüft renderTransportConnections.
      renderTransportMessage(
        '<i class="bi bi-exclamation-triangle me-1"></i>' +
        'ÖV-Verbindungen konnten nicht geladen werden (HTTP ' + (xhr.status || status) + ').',
        true
      );
    },
    complete: function () {
      showTransportLoading(false);
    }
  });
}

function formatTime(iso) {
  if (!iso) return '–';
  try {
    return new Date(iso).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return iso;
  }
}

function formatDuration(dauerStr) {
  if (!dauerStr) return '–';
  const m = dauerStr.match(/(\d+)d(\d+):(\d+)/);
  if (m) {
    const h   = parseInt(m[1], 10) * 24 + parseInt(m[2], 10);
    const min = parseInt(m[3], 10);
    return h > 0 ? h + 'h ' + min + 'min' : min + 'min';
  }
  return dauerStr;
}
