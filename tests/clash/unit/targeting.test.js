/** Ciblage : la cible du Clash devient la cible de l'utilisateur, pour les dégâts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { installStubs } from "../helpers/foundry-stubs.js";

test("setTargets du calque des jetons, en remplacement", async () => {
  installStubs();
  let seen;
  globalThis.canvas = { tokens: { setTargets: (ids, o) => { seen = [ids, o]; } } };
  const { targetCombatant } = await import("../../../scripts/clash/services/targeting.js");
  assert.equal(targetCombatant({ name: "Vedette", token: { object: { id: "tok9" } } }), true);
  assert.deepEqual(seen, [["tok9"], { mode: "replace" }]);
});

test("Repli sur Token#setTarget, puis avertissement si le jeton n'est pas sur la scène", async () => {
  const log = installStubs();
  let seen;
  globalThis.canvas = { tokens: {} };
  const { targetCombatant } = await import("../../../scripts/clash/services/targeting.js");
  targetCombatant({ name: "A", token: { object: { id: "t1", setTarget: (on, o) => { seen = [on, o.releaseOthers]; } } } });
  assert.deepEqual(seen, [true, true]);
  assert.equal(targetCombatant({ name: "Absent", token: { object: null } }), false);
  assert.match(log.notifications.at(-1)[1], /Absent/);
});
