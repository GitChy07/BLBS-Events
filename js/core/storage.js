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
    const storedState = {
      ...state,
      events: [],
      displayedEvents: [],
      currentEvent: null
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedState));
  } catch (error) {
    console.warn('[BLBS-Events] localStorage-Speichern fehlgeschlagen:', error);
  }
}

export function loadStateFromStorage() {
  try {
    const storedText = localStorage.getItem(STORAGE_KEY);
    if (!storedText) return null;
    const saved = JSON.parse(storedText);
    if (!saved || !Array.isArray(saved.bookmarks)) return null;
    // Frühere Versionen haben zu einem gemerkten Event nur die ID gespeichert.
    saved.bookmarks = saved.bookmarks.map(function (bookmark) {
      if (typeof bookmark === 'string' || typeof bookmark === 'number') return { id: String(bookmark) };
      if (bookmark?.id == null) return null;
      return { ...bookmark, id: String(bookmark.id) };
    }).filter(bookmark => bookmark?.id);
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
  } catch (error) {
    console.warn('[BLBS-Events] localStorage-Lesen fehlgeschlagen:', error);
    return null;
  }
}

export function fillMissingBookmarkDetails(state, events) {
  if (!state.bookmarks.some(bookmark => !bookmark.title)) return false;
  const eventsById = new Map(events.map(event => [String(event.id), event]));
  let changed = false;

  state.bookmarks.forEach(function (bookmark, index) {
    // Ersatz-IDs aus älteren Suchen bezeichnen nur eine Position in der damaligen Trefferliste.
    if (bookmark.title || /^(?:ef|bs)-\d+$/.test(bookmark.id)) return;
    const event = eventsById.get(bookmark.id);
    if (!event) return;
    state.bookmarks[index] = { ...event, id: bookmark.id };
    changed = true;
  });
  return changed;
}
