/**
 * Migration unique des données des anciens modules swade-vehicle, swade-chase et swade-clash vers swade-arnoks-vehicle.
 * Exécutée au hook ready par le MJ actif tant que le réglage monde « migrationVersion » est inférieur à
 * MIGRATION_VERSION. Les anciens flags sont recopiés, jamais effacés : un retour aux anciens modules reste possible.
 *
 * Documents parcourus : acteurs du monde (et leurs objets et effets, effets des objets compris), objets du monde,
 * jetons des scènes et acteurs de jetons non liés, combats et combattants, messages, utilisateurs.
 * Hors périmètre : compendiums, macros (signalées au MJ si elles citent un ancien identifiant).
 */
import { LEGACY_IDS, MODULE_ID } from "../constants.js";
import { CLIENT_SETTING_KEYS, SETTING_KEYS, flagUpdate, migrateSheetClasses, readSettingValue } from "./rules.js";

/** 2 : ajout de swade-clash (état des Clash dans les combats, cartes de chat). Les reprises sont idempotentes. */
export const MIGRATION_VERSION = 2;

/** Option de mise à jour (un objet neuf par écriture : Foundry y inscrit parent) : les automatismes du module (journal, équipage) ignorent ces écritures. */
const options = () => ({ swvMigration: true, render: false });

export function registerMigrationSettings() {
  game.settings.register(MODULE_ID, "migrationVersion", {
    scope: "world", config: false, type: Number, default: 0
  });
}

/** Réglages client (chaque client, au hook init) : recopie locale si le nouveau n'existe pas encore. */
export function migrateClientSettings(storage = globalThis.localStorage) {
  if (!storage) return;
  for (const [oldKey, key] of Object.entries(CLIENT_SETTING_KEYS)) {
    const newKey = `${MODULE_ID}.${key}`;
    const raw = storage.getItem(oldKey);
    if (raw !== null && storage.getItem(newKey) === null) storage.setItem(newKey, raw);
  }
}

const updateFor = (doc) => {
  const up = flagUpdate(doc.flags, LEGACY_IDS, MODULE_ID);
  return up ? { _id: doc.id, ...up } : null;
};

/** Met à jour les documents d'une collection du monde ; renvoie le nombre de documents modifiés. */
async function migrateWorld(collection) {
  const updates = [...(collection ?? [])].map(updateFor).filter(Boolean);
  if (updates.length) await collection.documentClass.updateDocuments(updates, options());
  return updates.length;
}

/** Met à jour des documents incorporés (objets, effets, jetons, combattants) d'un parent. */
async function migrateEmbedded(parent, name, docs) {
  const updates = [...(docs ?? [])].map(updateFor).filter(Boolean);
  if (updates.length) await parent.updateEmbeddedDocuments(name, updates, options());
  return updates.length;
}

/** Effets d'un objet ou d'un acteur, puis objets (et leurs effets). */
async function migrateActorContent(actor) {
  let n = await migrateEmbedded(actor, "ActiveEffect", actor.effects);
  n += await migrateEmbedded(actor, "Item", actor.items);
  for (const item of actor.items ?? []) n += await migrateEmbedded(item, "ActiveEffect", item.effects);
  return n;
}

async function migrateSettings() {
  let n = 0;
  const world = game.settings.storage?.get?.("world");
  for (const [oldKey, key] of Object.entries(SETTING_KEYS)) {
    const stored = world?.find?.((s) => s.key === oldKey);
    const exists = world?.some?.((s) => s.key === `${MODULE_ID}.${key}`);
    if (!stored || exists) continue;
    await game.settings.set(MODULE_ID, key, readSettingValue(stored.value));
    n += 1;
  }
  try {
    const sheets = migrateSheetClasses(game.settings.get("core", "sheetClasses"), LEGACY_IDS, MODULE_ID);
    if (sheets) { await game.settings.set("core", "sheetClasses", sheets); n += 1; }
  } catch (err) { console.warn(`${MODULE_ID} | migration : fiche par défaut non reprise`, err); }
  return n;
}

/** Macros du monde qui appellent encore un ancien module : signalées, pas modifiées. */
function legacyMacros() {
  return [...(game.macros ?? [])]
    .filter((m) => LEGACY_IDS.some((id) => String(m.command ?? "").includes(id)))
    .map((m) => m.name);
}

/** Point d'entrée (hook ready). Renvoie un résumé, ou null si rien n'a été fait. */
export async function migrateLegacyData({ force = false } = {}) {
  if (!game.users.activeGM?.isSelf) return null;
  if (!force && (game.settings.get(MODULE_ID, "migrationVersion") ?? 0) >= MIGRATION_VERSION) return null;

  const stale = LEGACY_IDS.filter((id) => game.modules.get(id)?.active);
  if (stale.length) {
    ui.notifications.error(`${MODULE_ID} : désactivez d'abord ${stale.join(", ")} (réunis dans ce module), puis rechargez. Migration reportée.`, { permanent: true });
    return null;
  }

  const count = { documents: 0, settings: 0 };
  try {
    count.settings = await migrateSettings();
    count.documents += await migrateWorld(game.actors);
    for (const actor of game.actors ?? []) count.documents += await migrateActorContent(actor);
    count.documents += await migrateWorld(game.items);
    for (const item of game.items ?? []) count.documents += await migrateEmbedded(item, "ActiveEffect", item.effects);
    for (const scene of game.scenes ?? []) {
      count.documents += await migrateEmbedded(scene, "Token", scene.tokens);
      for (const token of scene.tokens ?? []) {
        const actor = token.actorLink ? null : token.actor;
        if (!actor) continue;
        const up = flagUpdate(actor.flags, LEGACY_IDS, MODULE_ID);
        if (up) { await actor.update(up, options()); count.documents += 1; }
        count.documents += await migrateActorContent(actor);
      }
    }
    count.documents += await migrateWorld(game.combats);
    for (const combat of game.combats ?? []) count.documents += await migrateEmbedded(combat, "Combatant", combat.combatants);
    count.documents += await migrateWorld(game.messages);
    count.documents += await migrateWorld(game.users);
  } catch (err) {
    console.error(`${MODULE_ID} | migration interrompue`, err);
    ui.notifications.error(`${MODULE_ID} : migration interrompue (voir la console). Elle sera relancée au prochain chargement.`, { permanent: true });
    return null;
  }

  await game.settings.set(MODULE_ID, "migrationVersion", MIGRATION_VERSION);
  const macros = legacyMacros();
  if (count.documents || count.settings) {
    ui.notifications.info(`${MODULE_ID} : données de swade-vehicle, swade-chase et swade-clash reprises (${count.documents} document(s), ${count.settings} réglage(s)).`);
  }
  if (macros.length) {
    ui.notifications.warn(`${MODULE_ID} : macros à mettre à jour (ancien identifiant swade-vehicle, swade-chase ou swade-clash) : ${macros.join(", ")}.`, { permanent: true });
  }
  console.log(`${MODULE_ID} | migration v${MIGRATION_VERSION}`, { ...count, macros });
  return { ...count, macros };
}
