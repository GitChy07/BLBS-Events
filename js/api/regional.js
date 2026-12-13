// ================================================================
// [EXTRA] [C9] [C10] Beide Eventquellen für die Karte
// LERNRELEVANZ: NIEDRIG
// Ein Promise steht für ein späteres Ergebnis. resolve ist die Rückruffunktion
// für die fertigen Daten. ...region verteilt vier Werte auf vier Argumente.
// resolve => … ist eine Pfeilfunktion mit einem Parameter. Sie startet
// jeweils eine Anfrage. Promise.all wartet auf beide Rückmeldungen.
// ================================================================

import { fetchOpenDataBS } from './basel.js';
import { fetchEventfrog } from './eventfrog.js';

export function loadRegionalEvents() {
  const region = [47.47, 7.64, 32, 'all'];
  return Promise.all([
    new Promise(resolve => fetchEventfrog(...region, resolve)),
    new Promise(resolve => fetchOpenDataBS(...region, resolve))
  ]);
}
