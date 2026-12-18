import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultState, normalizeRounds, clashRound, isOver, complicationPenalty, speedPenalty,
  attackModifiers, RANGE_MODS, concentrateBonus, tokensForOutcome, complicationLoss,
  suggestOutcome, spendCheck, sumMods
} from "../../../scripts/clash/rules/clash.js";
import { USES } from "../../../scripts/clash/constants.js";

const card = (initiative) => ({ initiative, dealt: initiative != null, joker: initiative > 90 });

test("Durée : 5 ou 10 rounds, 5 par défaut", () => {
  assert.equal(normalizeRounds(10), 10);
  assert.equal(normalizeRounds("10"), 10);
  assert.equal(normalizeRounds(7), 5);
  assert.equal(normalizeRounds(undefined), 5);
  assert.equal(defaultState().rounds, 5);
});

test("Round du Clash relatif au round de départ, fin après le dernier", () => {
  assert.equal(clashRound(3, 3), 1);
  assert.equal(clashRound(7, 3), 5);
  assert.equal(isOver(5, 5), false);
  assert.equal(isOver(6, 5), true);
});

test("Complication : −2, ou −4 en environnement dangereux", () => {
  assert.equal(complicationPenalty(false), -2);
  assert.equal(complicationPenalty(true), -4);
});

test("Manœuvre : −2 si le véhicule ennemi le plus rapide est plus rapide", () => {
  assert.equal(speedPenalty(300, [200, 350]), -2);
  assert.equal(speedPenalty(300, [300, 120]), 0);
  assert.equal(speedPenalty(300, []), 0);
});

test("Attaque : meilleure carte → Courte ou Moyenne, armes fixes permises", () => {
  const a = attackModifiers({ card: card(13.3), handling: 1, speed: 300 }, { card: card(9.2), handling: 1, speed: 300 });
  assert.deepEqual(a.ranges, ["short", "medium"]);
  assert.equal(a.fixedAllowed, true);
  assert.equal(a.reactionAtShort, true);
  assert.deepEqual(a.mods, []);
  assert.equal(a.total, 0);
});

test("Attaque : carte inférieure → Longue, armes fixes interdites", () => {
  const a = attackModifiers({ card: card(6.1), handling: 0, speed: 100 }, { card: card(99.4), handling: 0, speed: 100 });
  assert.deepEqual(a.ranges, ["long"]);
  assert.equal(a.fixedAllowed, false);
  assert.equal(a.reactionAtShort, false);
});

test("Attaque : −2 Maniabilité et −2 Vitesse si la cible est meilleure", () => {
  const a = attackModifiers({ card: card(13.3), handling: -1, speed: 200 }, { card: card(9.2), handling: 1, speed: 400 });
  assert.deepEqual(a.mods.map((m) => m.value), [-2, -2]);
  assert.equal(a.total, -4);
  // Égalité : pas de malus
  const b = attackModifiers({ card: card(13.3), handling: 1, speed: 400 }, { card: card(9.2), handling: 1, speed: 400 });
  assert.equal(b.total, 0);
});

test("Portées : Courte 0, Moyenne −2, Longue −4", () => {
  assert.deepEqual(RANGE_MODS, { short: 0, medium: -2, long: -4 });
});

test("Tir concentré : +1 par arme de Tir à deux Classes au plus, +4 maximum", () => {
  const w = (id, classe, extra = {}) => ({ id, classe, shooting: true, destroyed: false, ...extra });
  const weapons = [w("main", "V"), w("a", "IV"), w("b", "III"), w("c", "II"), w("d", "VII"), w("e", "VI", { shooting: false }), w("f", "V", { destroyed: true })];
  // a (IV) et b (III) et d (VII) comptent ; c (II) trop loin ; e n'est pas du Tir ; f détruite.
  assert.equal(concentrateBonus(weapons, "main"), 3);
  const many = [w("m", "V"), ...["1", "2", "3", "4", "5", "6"].map((id) => w(id, "V"))];
  assert.equal(concentrateBonus(many, "m"), 4);
  // Armes sans Classe : comptent entre elles
  assert.equal(concentrateBonus([w("x", null), w("y", null)], "x"), 1);
  assert.equal(concentrateBonus([w("x", null), w("y", "V")], "x"), 0);
  // Arme principale hors Tir : pas de Tir concentré
  assert.equal(concentrateBonus([w("x", "V", { shooting: false }), w("y", "V")], "x"), 0);
});

test("Gain : succès 1 jeton, relance 2", () => {
  assert.equal(tokensForOutcome("failure"), 0);
  assert.equal(tokensForOutcome("critfail"), 0);
  assert.equal(tokensForOutcome("success"), 1);
  assert.equal(tokensForOutcome("raise"), 2);
});

test("Complication ratée : −1 jeton, −2 sur échec critique, jamais sous 0", () => {
  assert.equal(complicationLoss("success", 3), 0);
  assert.equal(complicationLoss("failure", 3), 1);
  assert.equal(complicationLoss("critfail", 3), 2);
  assert.equal(complicationLoss("critfail", 1), 1);
  assert.equal(complicationLoss("failure", 0), 0);
});

test("Résultat suggéré d'après le jet", () => {
  assert.equal(suggestOutcome(null), null);
  assert.equal(suggestOutcome({ isCritfail: true, total: 1 }), "critfail");
  assert.equal(suggestOutcome({ successes: 0, total: 3 }), "failure");
  assert.equal(suggestOutcome({ successes: 1, total: 5 }), "success");
  assert.equal(suggestOutcome({ successes: 3, total: 12 }), "raise");
  // Sans successes : seuil 4, relance tous les 4
  assert.equal(suggestOutcome({ total: 3 }), "failure");
  assert.equal(suggestOutcome({ total: 7 }), "success");
  assert.equal(suggestOutcome({ total: 8 }), "raise");
});

test("Dépenses : coût et actions limitées pendant le tour", () => {
  assert.equal(spendCheck(USES.damage, { pool: 1, isTurn: false, isGM: false }).ok, true);
  assert.equal(spendCheck(USES.escape, { pool: 2, isTurn: true, isGM: false }).ok, false);
  assert.equal(spendCheck(USES.escape, { pool: 3, isTurn: false, isGM: false }).ok, false);
  assert.equal(spendCheck(USES.escape, { pool: 3, isTurn: false, isGM: true }).ok, true);
  assert.equal(spendCheck(USES.objective, { pool: 3, isTurn: true, isGM: false }).ok, true);
  assert.equal(spendCheck(undefined, { pool: 9, isTurn: true, isGM: true }).ok, false);
});

test("Coûts du livre", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(USES).map(([k, u]) => [k, u.cost])),
    { damage: 1, evade: 1, escape: 3, intercept: 3, objective: 3, shields: 1 });
  assert.equal(USES.damage.limited, false);
  assert.equal(USES.evade.limited, false);
  assert.equal(USES.escape.refund && USES.intercept.refund, true);
});

test("sumMods ignore les valeurs nulles", () => {
  assert.equal(sumMods([{ value: -2 }, { value: 0 }, { value: 3 }]), 1);
  assert.equal(sumMods([]), 0);
});

/* ---------- v0.5 : Soutien, Test, personnages nommés ---------- */
import { supportValue, supportTotal, isNamed, TEST_EFFECTS } from "../../../scripts/clash/rules/clash.js";

test("Soutien : relance +2, succès +1, échec 0, échec critique −2", () => {
  assert.equal(supportValue("raise"), 2);
  assert.equal(supportValue("success"), 1);
  assert.equal(supportValue("failure"), 0);
  assert.equal(supportValue("critfail"), -2);
});

test("Soutien : total plafonné à +4, les malus restent", () => {
  assert.equal(supportTotal([{ value: 2 }, { value: 2 }, { value: 1 }]), 4);
  assert.equal(supportTotal([{ value: 2 }, { value: -2 }]), 0);
  assert.equal(supportTotal([{ value: -2 }]), -2);
  assert.equal(supportTotal([]), 0);
});

test("Seuls les personnages nommés soutiennent ou testent (pas l'équipage anonyme)", () => {
  assert.equal(isNamed({ type: "character" }), true);
  assert.equal(isNamed({ type: "npc", system: { wildcard: true } }), true);
  assert.equal(isNamed({ type: "npc", system: { wildcard: false } }), false);
  assert.equal(isNamed(null), false);
});

test("Effets d'un Test : Distrait ou Vulnérable, + Secoué sur une relance", () => {
  assert.deepEqual(TEST_EFFECTS.distracted, { statuses: ["distracted"], label: "Distrait" });
  assert.deepEqual(TEST_EFFECTS["vulnerable-shaken"].statuses, ["vulnerable", "shaken"]);
  assert.equal(Object.keys(TEST_EFFECTS).length, 4);
});
