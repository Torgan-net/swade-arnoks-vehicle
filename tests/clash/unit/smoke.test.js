/** Test de fumée : main.js se charge avec de faux objets Foundry et publie l'API sous api.clash. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { installStubs } from "../helpers/foundry-stubs.js";

test("main.js : réglages, api.clash v1 à côté de la fiche véhicule, hooks", async () => {
  const log = installStubs({ svApi: { getPilot: () => null } });
  await import("../../../scripts/clash/main.js");
  for (const fn of log.hooks.init ?? []) fn();
  for (const fn of log.hooks.ready ?? []) fn();

  const mod = game.modules.get("swade-arnoks-vehicle");
  assert.equal(typeof mod.api.getPilot, "function", "l'API de la fiche véhicule reste à la racine");
  const api = mod.api.clash;
  assert.equal(api.version, 1);
  assert.equal(api.moduleVersion, (await import("../../../scripts/constants.js")).VERSION);
  assert.equal(game.settings.get("swade-arnoks-vehicle", "tokenImage"), "icons/svg/target.svg");
  assert.equal(typeof api.rules.attackModifiers, "function");
  assert.equal(api.isActive(), false);

  for (const h of ["renderChatMessageHTML", "renderCombatTracker", "updateCombat", "quenchReady"]) {
    assert.ok(log.hooks[h]?.length, `hook ${h} enregistré`);
  }
});
