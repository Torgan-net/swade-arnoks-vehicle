/** Intégration SWADE Tools (faux objets). */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installStubs, makeActor } from "../helpers/foundry-stubs.js";

let log, calls, shooter;

function setup({ roller = "swade-tools", simple = true, stActive = true, swade = {} } = {}) {
  calls = [];
  shooter = makeActor({ id: "gunner", name: "Artilleuse", skills: [{ id: "sk1", name: "Shooting", system: { swid: "shooting" } }] });
  log = installStubs({
    actors: [shooter],
    settings: { "swade-arnoks-vehicle.diceRoller": roller, "swade-tools.simpleRolls": simple },
    modules: { "swade-tools": { active: stActive } },
    swade,
    swadetools: {
      skill: async (actor, id) => calls.push(["skill", actor.name, id]),
      item: async (actor, id) => calls.push(["item", actor.name, id, actor.system.operator?.name])
    }
  });
  // DOM minimal pour le préremplissage
  globalThis.document = { createElement: () => ({}) };
}

const st = () => import("../../../scripts/clash/integrations/swade-tools.js");

beforeEach(() => setup());

test("Mode du lanceur d'après le réglage de la fiche véhicule", async () => {
  const { rollerMode } = await st();
  assert.equal(rollerMode(), "simple");
  setup({ simple: false }); assert.equal(rollerMode(), "tagged");
  setup({ roller: "swade" }); assert.equal(rollerMode(), "native");
  setup({ stActive: false }); assert.equal(rollerMode(), "native");
});

test("Jet de compétence par SWADE Tools : modificateurs préremplis dans sa fenêtre", async () => {
  const { rollSkill } = await st();
  const res = await rollSkill(shooter, "Shooting", [{ label: "Vitesse", value: -2 }, { label: "Joker", value: 2 }, { label: "Rien", value: 0 }]);
  assert.deepEqual(res, { roll: null, external: true });
  assert.deepEqual(calls, [["skill", "Artilleuse", "sk1"]]);
  // Le hook renderDialog préremplit #mod
  const hook = log.once.find((h) => h.name === "renderDialog");
  const input = { value: "", closest: () => ({ after: (n) => { input.note = n; } }) };
  hook.fn({}, { querySelector: (sel) => (sel === "#mod" ? input : null) });
  assert.equal(input.value, ""); // −2 + 2 = 0 : champ vide
  assert.equal(input.note.textContent, "Clash : Vitesse −2, Joker +2");
});

test("Mode natif habillé : jet natif avec additionalMods et message marqué", async () => {
  setup({ simple: false });
  const { rollSkill } = await st();
  const res = await rollSkill(shooter, "Shooting", [{ label: "Vitesse", value: -2 }]);
  assert.equal(res.external, false);
  assert.deepEqual(shooter.rolls[0], { skillId: "sk1", opts: { additionalMods: [{ label: "Vitesse", value: -2 }] } });
  assert.ok(log.once.some((h) => h.name === "renderChatMessageHTML"));
});

test("Compétence absente : jet non entraîné natif, même avec SWADE Tools", async () => {
  const { rollSkill } = await st();
  const res = await rollSkill(shooter, "Battle", []);
  assert.equal(res.external, false);
  assert.equal(shooter.rolls[0].unskilled, true);
  assert.equal(calls.length, 0);
});

test("Tir par SWADE Tools : le tireur devient l'opérateur le temps de la fenêtre, puis l'opérateur d'origine est rétabli", async () => {
  const { fireWeapon } = await st();
  class Sys { get operator() { return { name: "Pilote" }; } }
  const vehicle = { name: "Far Star", system: new Sys() };
  const res = await fireWeapon(vehicle, { id: "w1" }, shooter, [{ label: "Portée Moyenne", value: -2 }]);
  assert.deepEqual(res, { roll: null, external: true });
  assert.deepEqual(calls, [["item", "Far Star", "w1", "Artilleuse"]]);
  assert.equal(vehicle.system.operator.name, "Pilote");
});

test("Tir natif : action de l'arme avec les modificateurs", async () => {
  let seen;
  setup({ roller: "swade", swade: { itemChatCardHelper: { handleAction: async (item, actor, action, opts) => { seen = { item, actor: actor.name, action, opts }; return [{ total: 9 }]; } } } });
  const { fireWeapon } = await st();
  const res = await fireWeapon({ system: {} }, { id: "w1", item: { name: "Laser" } }, shooter, [{ label: "Tir concentré", value: 2 }]);
  assert.deepEqual(res, { roll: { total: 9 }, external: false });
  assert.deepEqual(seen, { item: { name: "Laser" }, actor: "Artilleuse", action: "formula", opts: { additionalMods: [{ label: "Tir concentré", value: 2 }] } });
});

test("api.fireWeapon de la fiche véhicule est préféré s'il existe", async () => {
  const { fireWeapon } = await st();
  let seen;
  const svApi = { fireWeapon: async (v, id, o) => { seen = [id, o.shooter.name, o.mods.length]; } };
  await fireWeapon({ system: {} }, { id: "w9" }, shooter, [{ label: "x", value: 1 }], { svApi });
  assert.deepEqual(seen, ["w9", "Artilleuse", 1]);
  assert.equal(calls.length, 0);
});
