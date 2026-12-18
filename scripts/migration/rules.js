/**
 * Règles pures de la migration depuis les anciens modules swade-vehicle, swade-chase et swade-clash.
 * Aucune référence à game, foundry, ui, CONFIG ni Hooks : testées en Node.
 */

/** Réglages monde repris : ancienne clé complète → clé sous le nouvel identifiant. */
export const SETTING_KEYS = Object.freeze({
  "swade-vehicle.diceRoller": "diceRoller",
  "swade-vehicle.tableOutOfControl": "tableOutOfControl",
  "swade-vehicle.tableCritical": "tableCritical",
  "swade-chase.launcher": "launcher",
  "swade-clash.tokenImage": "tokenImage"
});

/** Réglages client (localStorage) repris de la même façon. */
export const CLIENT_SETTING_KEYS = Object.freeze({ "swade-chase.autoOpen": "autoOpen", "swade-clash.promptEndTurn": "promptEndTurn" });

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function deepMerge(target, source) {
  for (const [k, v] of Object.entries(source)) {
    target[k] = isObject(v) && isObject(target[k]) ? deepMerge(target[k], v) : clone(v);
  }
  return target;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
}

/**
 * Flags du nouvel identifiant après reprise des anciens, ou null s'il n'y a rien à reprendre.
 * Les anciennes valeurs l'emportent : la migration tourne avant tout usage du nouveau module, et un acteur
 * de jeton non lié voit ainsi sa surcharge (delta) gagner sur les flags déjà repris de l'acteur de base.
 */
export function mergedFlags(flags, legacyIds, newId) {
  const sources = legacyIds.map((id) => flags?.[id]).filter((f) => isObject(f) && Object.keys(f).length);
  if (!sources.length) return null;
  const merged = deepMerge(clone(flags?.[newId] ?? {}), {});
  for (const src of sources) deepMerge(merged, src);
  return merged;
}

/** Fiche choisie « swade-vehicle.Classe » → « <nouvel id>.Classe », sinon null. */
export function migrateSheetClass(value, legacyIds, newId) {
  if (typeof value !== "string" || !value) return null;
  const old = legacyIds.find((id) => value.startsWith(`${id}.`));
  return old ? `${newId}${value.slice(old.length)}` : null;
}

/**
 * Données de mise à jour d'un document (flags repris, fiche choisie), ou null si rien ne change.
 * Les anciens flags sont laissés en place.
 */
export function flagUpdate(flags, legacyIds, newId) {
  const update = {};
  const merged = mergedFlags(flags, legacyIds, newId);
  if (merged && !deepEqual(merged, flags?.[newId] ?? {})) update[`flags.${newId}`] = merged;
  const sheet = migrateSheetClass(flags?.core?.sheetClass, legacyIds, newId);
  if (sheet) update["flags.core.sheetClass"] = sheet;
  return Object.keys(update).length ? update : null;
}

/** Réglage core.sheetClasses ({ Actor: { vehicle: "swade-vehicle.…" } }) repris, ou null. */
export function migrateSheetClasses(config, legacyIds, newId) {
  if (!isObject(config)) return null;
  let changed = false;
  const out = clone(config);
  for (const types of Object.values(out)) {
    if (!isObject(types)) continue;
    for (const [type, value] of Object.entries(types)) {
      const next = migrateSheetClass(value, legacyIds, newId);
      if (next) { types[type] = next; changed = true; }
    }
  }
  return changed ? out : null;
}

/** Valeur d'un réglage enregistré : JSON décodé si possible, sinon la valeur brute. */
export function readSettingValue(raw) {
  if (typeof raw !== "string") return raw;
  try { return JSON.parse(raw); } catch { return raw; }
}
