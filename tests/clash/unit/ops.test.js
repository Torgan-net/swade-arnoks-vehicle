/** Services : écritures du MJ (niveau 1 bis, faux objets Foundry). */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installStubs, makeActor, makeCombatant, makeCombat } from "../helpers/foundry-stubs.js";

const club = { suitValue: 1, cardValue: 6, hasJoker: false, cardString: "6♣" };
const heart = { suitValue: 3, cardValue: 13, hasJoker: false, cardString: "R♥" };

let log, combat, pj, npcPilot, ship, enemy, calls, player;

function fakeSvApi() {
  return {
    getPilot: (v) => v.pilot ?? null,
    getTopSpeed: (v) => ({ value: v.speed ?? 100, unit: "km/h" }),
    getCurrentHandling: () => 0,
    getWoundPenalty: () => 0,
    getWounds: (v) => ({ value: v.wounds ?? 0, max: 5, ignored: 0 }),
    setWounds: async (v, value, reason) => { calls.push(["setWounds", v.name, value, reason]); v.wounds = value; },
    applyOutOfControl: async (v) => { calls.push(["outOfControl", v.name]); return 7; },
    getShield: (v) => v.shield ?? null
  };
}

beforeEach(async () => {
  calls = [];
  player = { id: "p1", isGM: false, name: "Joueuse" };
  pj = makeActor({ id: "pj", name: "Kira", owners: ["p1"] });
  npcPilot = makeActor({ id: "npc", name: "Pilote pirate", type: "npc" });
  ship = makeActor({ id: "ship", name: "Far Star", type: "vehicle" });
  ship.pilot = pj; ship.wounds = 2;
  ship.system = { additionalStats: { shield: { value: "0" } } };
  ship.shield = { key: "shield", value: 0, max: 3 };
  enemy = makeActor({ id: "enemy", name: "Vedette <d'assaut>", type: "vehicle" });
  enemy.pilot = npcPilot; enemy.wounds = 0;
  combat = makeCombat({
    round: 2, turnId: "c1",
    combatants: [
      makeCombatant({ id: "c1", actor: ship, initiative: 13.3, card: heart, disposition: 1 }),
      makeCombatant({ id: "c2", actor: enemy, initiative: 6.1, card: club, disposition: -1 })
    ]
  });
  log = installStubs({ users: [player], actors: [pj, npcPilot, ship, enemy], combats: [combat], svApi: fakeSvApi() });
});

const ops = () => import("../../../scripts/clash/services/ops.js");
const state = () => import("../../../scripts/clash/services/state.js");

async function start(extra = {}) {
  const { gmOp } = await ops();
  return gmOp("start", { combatId: combat.id, rounds: "10", hazardous: false, objectives: "Fuir", sides: {}, ...extra }, "gm");
}

test("Démarrage : état actif, 10 rounds, round de départ = round du combat", async () => {
  assert.equal(await start(), true);
  const st = (await state()).getState(combat);
  assert.equal(st.active, true);
  assert.equal(st.rounds, 10);
  assert.equal(st.startRound, 2);
  assert.match(log.chat.at(-1).content, /Clash — 10 rounds/);
});

test("Un joueur ne peut pas démarrer le Clash", async () => {
  const { gmOp } = await ops();
  assert.equal(await gmOp("start", { combatId: combat.id }, "p1"), false);
});

test("Gain : relance = 2 jetons, une seule tentative par round pour un joueur", async () => {
  await start();
  const { gmOp } = await ops();
  assert.equal(await gmOp("gain", { combatId: combat.id, combatantId: "c1", outcome: "raise" }, "p1"), true);
  assert.equal((await state()).getState(combat).pools.pj, 2);
  assert.equal(await gmOp("gain", { combatId: combat.id, combatantId: "c1", outcome: "success" }, "p1"), false);
});

test("Gain refusé pour un véhicule PNJ et pour un joueur qui ne possède pas le pilote", async () => {
  await start();
  const { gmOp } = await ops();
  assert.equal(await gmOp("gain", { combatId: combat.id, combatantId: "c2", outcome: "raise" }, "gm"), false);
  pj.owners = [];
  assert.equal(await gmOp("gain", { combatId: combat.id, combatantId: "c1", outcome: "raise" }, "p1"), false);
});

test("Escape : 3 jetons, oppositions proposées, remboursement unique par le MJ", async () => {
  await start();
  const { gmOp } = await ops();
  const st = (await state()).getState(combat);
  st.pools.pj = 2; await (await state()).saveState(combat, st);
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "escape" }, "p1"), false);

  st.pools.pj = 3; await (await state()).saveState(combat, st);
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "escape" }, "p1"), true);
  assert.equal((await state()).getState(combat).pools.pj, 0);
  const msg = log.chat.at(-1);
  assert.match(msg.content, /Opposition : Vedette &lt;d&#39;assaut&gt;/); // nom échappé
  assert.match(msg.content, /data-swc-action="refund"[^>]*data-gm-only="1"/);

  assert.equal(await gmOp("refund", { combatId: combat.id, messageId: msg.id }, "p1"), false); // joueur : non
  assert.equal(await gmOp("refund", { combatId: combat.id, messageId: msg.id }, "gm"), true);
  assert.equal(await gmOp("refund", { combatId: combat.id, messageId: msg.id }, "gm"), false); // une seule fois
  assert.equal((await state()).getState(combat).pools.pj, 3);
});

test("Escape hors du tour du véhicule : refusé pour un joueur", async () => {
  await start();
  combat.turnId = "c2";
  const s = await state();
  const st = s.getState(combat); st.pools.pj = 5; await s.saveState(combat, st);
  const { gmOp } = await ops();
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "escape" }, "p1"), false);
  // Damage reste possible : action gratuite
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "damage" }, "p1"), true);
});

test("Evade : retire une Blessure ; sans Blessure, le jeton est conservé", async () => {
  await start();
  const s = await state();
  const st = s.getState(combat); st.pools.pj = 2; await s.saveState(combat, st);
  const { gmOp } = await ops();
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "evade" }, "p1"), true);
  assert.deepEqual(calls.at(-1), ["setWounds", "Far Star", 1, "Evade (Clash Token)"]);
  assert.equal(s.getState(combat).pools.pj, 1);

  ship.wounds = 0;
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "evade" }, "p1"), "noop");
  assert.equal(s.getState(combat).pools.pj, 1);
});

test("Damage : +1 Blessure à la cible choisie, une seule fois", async () => {
  await start();
  const s = await state();
  const st = s.getState(combat); st.pools.pj = 1; await s.saveState(combat, st);
  const { gmOp } = await ops();
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "damage" }, "p1"), true);
  const msg = log.chat.at(-1);
  assert.match(msg.content, /data-swc-action="bonus-wound"[^>]*data-target="c2"/);
  assert.equal(await gmOp("bonusWound", { combatId: combat.id, messageId: msg.id, targetId: "c2" }, "p1"), true);
  assert.deepEqual(calls.at(-1), ["setWounds", "Vedette <d'assaut>", 1, "Damage (Clash Token)"]);
  assert.equal(await gmOp("bonusWound", { combatId: combat.id, messageId: msg.id, targetId: "c2" }, "p1"), false);
});

test("Replenish Shields : stat additionnelle remise au maximum, en gardant le type texte", async () => {
  await start();
  const s = await state();
  const st = s.getState(combat); st.pools.pj = 1; await s.saveState(combat, st);
  const { gmOp } = await ops();
  assert.equal(await gmOp("spend", { combatId: combat.id, combatantId: "c1", kind: "shields" }, "p1"), true);
  assert.deepEqual(ship.updates.at(-1), { "system.additionalStats.shield.value": "3" });
});

test("Complication : échec critique = −2 jetons et Perte de contrôle ; PNJ = Perte de contrôle seule", async () => {
  await start();
  const s = await state();
  const st = s.getState(combat);
  st.pools.pj = 3;
  st.complications.c1 = { round: 1, status: "pending" };
  st.complications.c2 = { round: 1, status: "pending" };
  await s.saveState(combat, st);
  const { gmOp } = await ops();
  assert.equal(await gmOp("complication", { combatId: combat.id, combatantId: "c1", outcome: "critfail" }, "p1"), true);
  assert.equal(s.getState(combat).pools.pj, 1);
  assert.deepEqual(calls.at(-1), ["outOfControl", "Far Star"]);
  // Déjà résolue : refus
  assert.equal(await gmOp("complication", { combatId: combat.id, combatantId: "c1", outcome: "success" }, "p1"), false);
  // PNJ : le joueur ne peut pas, le MJ si
  assert.equal(await gmOp("complication", { combatId: combat.id, combatantId: "c2", outcome: "failure" }, "p1"), false);
  assert.equal(await gmOp("complication", { combatId: combat.id, combatantId: "c2", outcome: "failure" }, "gm"), true);
  assert.deepEqual(calls.at(-1), ["outOfControl", "Vedette <d'assaut>"]);
});

test("Tour : Complication posée sur un trèfle, fin du Clash après le dernier round", async () => {
  await start({ rounds: "5" });
  const { checkTurn } = await import("../../../scripts/clash/services/turn.js");
  const s = await state();
  combat.turnId = "c2"; // 6♣
  await checkTurn(combat);
  assert.equal(s.getState(combat).complications.c2.status, "pending");
  assert.match(log.chat.at(-1).content, /Complication — Vedette/);
  const n = log.chat.length;
  await checkTurn(combat); // pas de doublon
  assert.equal(log.chat.length, n);

  combat.round = 2 + 5; // round de Clash 6 > 5
  await checkTurn(combat);
  assert.equal(s.getState(combat).active, false);
  assert.match(log.chat.at(-1).content, /Clash terminé/);
});

/* ---------- v0.5 : Soutien, Test, fin de tour ---------- */

test("Soutien : ajouté au bénéficiaire, plafonné, puis consommé", async () => {
  await start();
  const { gmOp } = await ops();
  const s = await state();
  pj.uuid = "Actor.pj"; npcPilot.uuid = "Actor.npc";
  const helper = makeActor({ id: "helper", name: "Mécano", owners: ["p1"] });
  helper.uuid = "Actor.helper"; game.actors.set(helper.id, helper);
  assert.equal(await gmOp("addSupport", { combatId: combat.id, actorUuid: "Actor.helper", beneficiaryUuid: "Actor.pj", value: 2 }, "p1"), true);
  assert.equal(await gmOp("addSupport", { combatId: combat.id, actorUuid: "Actor.helper", beneficiaryUuid: "Actor.pj", value: 2 }, "p1"), true);
  assert.equal(await gmOp("addSupport", { combatId: combat.id, actorUuid: "Actor.helper", beneficiaryUuid: "Actor.pj", value: 1 }, "p1"), true);
  const forPj = () => s.getState(combat).supports.filter((x) => x.beneficiary === "Actor.pj");
  assert.equal(forPj().length, 3);
  assert.deepEqual(forPj()[0], { beneficiary: "Actor.pj", from: "Mécano", value: 2 });
  // Valeur hors règle refusée ; soutien pour le compte d'un acteur non possédé refusé
  assert.equal(await gmOp("addSupport", { combatId: combat.id, actorUuid: "Actor.helper", beneficiaryUuid: "Actor.pj", value: 3 }, "p1"), false);
  assert.equal(await gmOp("addSupport", { combatId: combat.id, actorUuid: "Actor.npc", beneficiaryUuid: "Actor.pj", value: 1 }, "p1"), false);
  // Consommation par le bénéficiaire
  assert.equal(await gmOp("consumeSupport", { combatId: combat.id, actorUuid: "Actor.pj" }, "p1"), true);
  assert.equal(forPj().length, 0);
});

test("Test : effets appliqués à la cible (MJ ou propriétaire du testeur), une seule fois", async () => {
  await start();
  const { gmOp } = await ops();
  const toggled = [];
  npcPilot.uuid = "Actor.npc"; pj.uuid = "Actor.pj";
  npcPilot.toggleStatusEffect = async (id, o) => toggled.push([id, o.active]);
  globalThis.CONFIG = { statusEffects: [{ id: "distracted" }, { id: "vulnerable" }, { id: "shaken" }] };
  const msg = await ChatMessage.create({ content: "test", flags: { "swade-arnoks-vehicle": { test: { combatId: combat.id, actorUuid: "Actor.pj", targetUuid: "Actor.npc" } } } });
  msg.flags["swade-arnoks-vehicle"].test = { combatId: combat.id, actorUuid: "Actor.pj", targetUuid: "Actor.npc" };
  assert.equal(await gmOp("applyTest", { combatId: combat.id, messageId: msg.id, effect: "vulnerable-shaken" }, "p1"), true);
  assert.deepEqual(toggled, [["vulnerable", true], ["shaken", true]]);
  assert.equal(await gmOp("applyTest", { combatId: combat.id, messageId: msg.id, effect: "distracted" }, "p1"), false);
});

test("Tour suivant : seulement pour le combattant actif, par son contrôleur ou le MJ", async () => {
  await start();
  const { gmOp } = await ops();
  let advanced = 0;
  combat.nextTurn = async () => { advanced++; };
  assert.equal(await gmOp("nextTurn", { combatId: combat.id, combatantId: "c2" }, "gm"), false); // pas son tour
  assert.equal(await gmOp("nextTurn", { combatId: combat.id, combatantId: "c1" }, "p1"), true);  // pilote de c1
  combat.turnId = "c2";
  assert.equal(await gmOp("nextTurn", { combatId: combat.id, combatantId: "c2" }, "p1"), false); // PNJ : joueur non
  assert.equal(await gmOp("nextTurn", { combatId: combat.id, combatantId: "c2" }, "gm"), true);
  assert.equal(advanced, 2);
});

/* ---------- v0.6 : fin du Clash = fin du combat ---------- */

test("Terminer le Clash : le combat est aussi terminé si demandé, sinon conservé", async () => {
  await start();
  const { gmOp } = await ops();
  assert.equal(await gmOp("end", { combatId: combat.id, endCombat: false }, "gm"), true);
  assert.equal(combat.deleted, undefined);
  assert.equal((await state()).getState(combat).ended, true);
  await start();
  assert.equal(await gmOp("end", { combatId: combat.id, endCombat: true }, "p1"), false); // joueur : non
  assert.equal(await gmOp("end", { combatId: combat.id, endCombat: true }, "gm"), true);
  assert.equal(combat.deleted, true);
  assert.match(log.chat.at(-1).content, /Clash terminé/);
});

test("Fin automatique après le dernier round : le MJ confirme, puis le combat est terminé", async () => {
  await start({ rounds: "5" });
  const { checkTurn } = await import("../../../scripts/clash/services/turn.js");
  combat.round = 2 + 5;
  await checkTurn(combat); // DialogV2.confirm du faux Foundry répond oui
  assert.equal(combat.deleted, true);
});
