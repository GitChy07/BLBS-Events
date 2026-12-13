// ================================================================
// [C17] WebStorage schreiben und lesen · [C18] Grundlage für den Neustart
// LERNRELEVANZ: HOCH
// localStorage speichert Zeichenketten. stringify erzeugt JSON, parse liest es
// wieder. Die flache Kopie ersetzt grosse Trefferlisten und das offene
// Detail. So bleiben die Originale im Arbeitsspeicher erhalten. try/catch
// fängt gesperrten Speicher und ungültiges JSON ab.
// ================================================================

import { STORAGE_KEY } from './state.js';

export function saveStateToStorage(state) {
  try {
    const zuSpeichern = Object.assign({}, state, {
      events:          [],
      displayedEvents: [],
      currentEvent:    null
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(zuSpeichern));
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', err);
  }
}

export function loadStateFromStorage() {
  try {
    const roh = localStorage.getItem(STORAGE_KEY);
    if (!roh) return null;
    const saved = JSON.parse(roh);
    if (!saved || !Array.isArray(saved.bookmarks)) return null;
    if (!Array.isArray(saved.activeTags)) saved.activeTags = [];
    // Ältere Speicherstände enthalten noch keine Datums- oder Kartenfilter.
    // Nur Werte im Format des HTML-Datumsfelds gehen zurück an die APIs.
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(saved.eventDate)) saved.eventDate = '';
    if (!saved.mapFilters || typeof saved.mapFilters !== 'object') {
      saved.mapFilters = { category: 'all', eventDate: '', earliestTime: '' };
    }
    if (!datePattern.test(saved.mapFilters.eventDate)) saved.mapFilters.eventDate = '';
    return saved;
  } catch (err) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', err);
    return null;
  }
}
