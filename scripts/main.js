/**
 * SWADE Arnok's Véhicule — Foundry VTT v14 · système SWADE 6.x
 *
 * Réunit deux anciens modules, chacun dans son sous-dossier :
 *  - vehicule/   fiche véhicule (ancien swade-vehicle) : postes, occupants, jets, mods, dégâts Heavy Metal…
 *  - poursuite/  aide aux poursuites (ancien swade-chase) : panneau, Complications, piste de cartes.
 *  - migration/  reprise unique des données des deux anciens modules.
 *
 * API : game.modules.get("swade-arnoks-vehicule").api (fiche véhicule à la racine, poursuites sous api.poursuite).
 */
import { MODULE_ID, VERSION } from "./constants.js";
import { migrateClientSettings, migrateLegacyData, registerMigrationSettings } from "./migration/service.js";

// Ordre voulu : la partie véhicule pose l'API au hook init, la poursuite y ajoute api.poursuite au hook ready.
import "./vehicule/main.js";
import "./poursuite/main.js";

Hooks.once("init", () => {
  registerMigrationSettings();
  migrateClientSettings();
});

Hooks.once("ready", async () => {
  const api = game.modules.get(MODULE_ID).api;
  api.migrer = (options) => migrateLegacyData(options);
  await migrateLegacyData();
  console.log(`${MODULE_ID} | v${VERSION} | prêt`);
  /* Les macros et modules peuvent écouter Hooks.once("swade-arnoks-vehicule.ready", (api) => …). */
  Hooks.callAll(`${MODULE_ID}.ready`, api);
});
