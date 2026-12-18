/** Rendu du panneau (fonctions pures). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPanel } from "../../../scripts/clash/apps/views.js";

const card = (initiative, suit, label, joker = false) => ({ value: Math.floor(initiative), suit, joker, label, initiative, dealt: true });

function row(over = {}) {
  return {
    id: "c1", tokenId: "t1", name: "Far Star", img: "a.png", side: "A", isTurn: false, control: true, defeated: false,
    pilot: { id: "pj", name: "Kira" }, pj: true, pool: 2, card: card(13.3, 3, "R♥"),
    complication: null, gained: false, canGain: true, ...over
  };
}

function ctx(over = {}) {
  return {
    hasCombat: true, active: true, ended: false, started: true, isGM: false, img: "tok.svg",
    round: 2, rounds: 5, hazardous: false, objectives: "", rows: [], current: null,
    roller: "SWADE Tools", version: "0.4.0", ...over
  };
}

test("Sans combat ou sans Clash", () => {
  assert.match(renderPanel(ctx({ hasCombat: false })), /Aucun combat/);
  assert.match(renderPanel(ctx({ active: false })), /Aucun Clash en cours/);
  assert.match(renderPanel(ctx({ active: false, isGM: true, started: false })), /data-action="start" disabled/);
});

test("Cœur au tour d'un PJ : bouton Gagner des jetons et actions limitées", () => {
  const r = row({ isTurn: true, foes: [], canAttack: false });
  const html = renderPanel(ctx({ rows: [r], current: r }));
  assert.match(html, /Cœur : gagner des Clash Tokens/);
  assert.match(html, /data-action="gain"/);
  // 2 jetons : Escape (3) désactivé, Shields (1) actif
  assert.match(html, /data-kind="escape"[^>]*disabled/);
  assert.doesNotMatch(html, /data-kind="shields"[^>]*disabled/);
  assert.match(html, /Jets : SWADE Tools · Clash · swade-arnoks-vehicle v0\.4\.0/);
});

test("Trèfle en attente : bouton de Complication à −2, ou −4 en environnement dangereux", () => {
  const r = row({ isTurn: true, card: card(6.1, 1, "6♣"), complication: "pending", foes: [] });
  assert.match(renderPanel(ctx({ rows: [r], current: r })), /Jet de Complication \(−2\)/);
  assert.match(renderPanel(ctx({ rows: [r], current: r, hazardous: true })), /Jet de Complication \(−4\)/);
});

test("Véhicule PNJ au tour du MJ : manœuvre possible, pas de jetons", () => {
  const r = row({ isTurn: true, pj: false, pool: null, pilot: { id: "npc", name: "Pirate" }, foes: [] });
  const html = renderPanel(ctx({ isGM: true, rows: [r], current: r }));
  assert.match(html, /Véhicule PNJ/);
  assert.match(html, /data-action="maneuver"/);
  assert.doesNotMatch(html, /data-action="gain"/);
  assert.match(html, /swc-npc">PNJ/);
});

test("Cibles : Longue portée et armes fixes interdites quand la cible a la meilleure carte", () => {
  const foe = row({ id: "c2", name: "Vedette", side: "B", card: card(99.4, 4, "JR", true),
    attack: { better: false, ranges: ["long"], fixedAllowed: false, reactionAtShort: false, mods: [{ label: "Vitesse", value: -2 }], total: -2, joker: 0 } });
  const r = row({ isTurn: true, foes: [foe], canAttack: true });
  const html = renderPanel(ctx({ rows: [r, foe], current: r }));
  assert.match(html, /Longue/);
  assert.match(html, /Armes fixes/);
  assert.match(html, /−2 Vitesse/);
  assert.match(html, /data-action="attack" data-combatant="c1" data-target="c2"/);
});

test("Pool : visuel répété, puis compteur au-delà de 5 sur une ligne ; −/+ réservés au MJ", () => {
  const r3 = row({ pool: 3 });
  const html = renderPanel(ctx({ rows: [r3] }));
  assert.equal((html.match(/<img src="tok\.svg"/g) ?? []).length, 3);
  assert.doesNotMatch(html, /data-action="adjust"/);
  const r9 = row({ pool: 9 });
  assert.match(renderPanel(ctx({ rows: [r9], isGM: true })), /×9/);
  assert.match(renderPanel(ctx({ rows: [r9], isGM: true })), /data-action="adjust"/);
});

test("Les noms sont échappés", () => {
  const r = row({ name: "<script>x</script>" });
  const html = renderPanel(ctx({ rows: [r] }));
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

/* ---------- v0.5 : personnages, Soutien/Test, fin de tour ---------- */

test("Personnage hors véhicule au tour actif : Soutien, Test et Fin du tour", () => {
  const r = row({ id: "c9", kind: "character", name: "Doc", pilot: null, pj: false, pool: null, isTurn: true, canAct: true, foes: [] });
  const html = renderPanel(ctx({ rows: [r], current: r }));
  assert.match(html, /Personnage hors véhicule/);
  assert.match(html, /data-action="support" data-combatant="c9"/);
  assert.match(html, /data-action="test" data-combatant="c9"/);
  assert.match(html, /data-action="endTurn" data-combatant="c9"/);
  assert.doesNotMatch(html, /data-action="gain"/);
  assert.match(html, /swc-npc">Perso/);
});

test("Véhicule : Soutien et Test de l'équipage nommé, Fin du tour ; rien si l'utilisateur ne contrôle rien", () => {
  const r = row({ isTurn: true, canAct: true, foes: [] });
  const html = renderPanel(ctx({ rows: [r], current: r }));
  assert.match(html, /data-action="support"/);
  assert.match(html, /data-action="endTurn"/);
  const other = row({ isTurn: true, canAct: false, control: false, foes: [] });
  assert.doesNotMatch(renderPanel(ctx({ rows: [other], current: other })), /data-action="endTurn"/);
});

test("Soutien en attente affiché sur la ligne", () => {
  const r = row({ support: 2 });
  assert.match(renderPanel(ctx({ rows: [r] })), /\+2 Soutien/);
});
