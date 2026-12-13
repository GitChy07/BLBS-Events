/**
 * BLBS-Events – Konfigurationsvorlage
 *
 * Optionale lokale Vorlage. Im Browser ist jeder eingetragene Wert sichtbar.
 * Lass vertrauliche Schlüssel auf dem Worker.
 * "config.js" ist in .gitignore eingetragen und gelangt NICHT ins Repo!
 *
 * @example
 *   cp js/config.example.js js/config.js   (macOS / Linux)
 *   copy js\config.example.js js\config.js (Windows CMD)
 *
 * Ohne config.js stellt die App Anfragen über den Worker.
 * Bei einem Ausfall oder ohne passende Treffer übernimmt Open Data Basel-Stadt.
 */

const CONFIG = {
  EVENTFROG_API_KEY: "DEIN_API_KEY_HIER"
};
