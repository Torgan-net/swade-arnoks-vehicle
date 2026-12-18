/** Utilitaires purs (sans Foundry). */

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Échappe un texte pour l'insérer dans du HTML. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

/** Modificateur signé, avec le vrai signe moins : +2, −2, ±0. */
export const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "±0");

/** Pluriel simple : plural(2, "jeton") → "jetons". */
export const plural = (n, word) => (Math.abs(n) > 1 ? `${word}s` : word);
