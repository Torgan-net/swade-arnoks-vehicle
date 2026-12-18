import { test } from "node:test";
import assert from "node:assert/strict";
import { cardInfo, isClub, allowsTokenGain, isRed, beats, cardLabel, jokerBonus } from "../../../scripts/clash/rules/cards.js";

// Données réelles du dump (SWADE 6.0.4) : la carte est dans combatant.system.
const kingHearts = { initiative: 13.3, system: { suitValue: 3, cardValue: 13, hasJoker: false, cardString: "R♥" } };
const sixClubs = { initiative: 6.1, system: { suitValue: 1, cardValue: 6, hasJoker: false, cardString: "6♣" } };
const redJoker = { initiative: 99.4, system: { suitValue: 4, cardValue: 99, hasJoker: true, cardString: "JR" } };
const nineDiamonds = { initiative: 9.2, system: { suitValue: 2, cardValue: 9, hasJoker: false, cardString: "9♦" } };
const tenSpades = { initiative: 10.4, system: { suitValue: 4, cardValue: 10, hasJoker: false, cardString: "10♠" } };
const noCard = { initiative: null, system: {} };

test("cardInfo lit la carte dans system", () => {
  const k = cardInfo(kingHearts);
  assert.equal(k.value, 13);
  assert.equal(k.suit, 3);
  assert.equal(k.joker, false);
  assert.equal(k.label, "R♥");
  assert.equal(k.dealt, true);
  assert.equal(cardInfo(noCard).dealt, false);
});

test("Complication uniquement sur un trèfle, jamais sur un Joker", () => {
  assert.equal(isClub(cardInfo(sixClubs)), true);
  assert.equal(isClub(cardInfo(kingHearts)), false);
  assert.equal(isClub(cardInfo(redJoker)), false); // Joker avec suitValue 4
  assert.equal(isClub(cardInfo(noCard)), false);
});

test("Gain de Clash Tokens : Joker, Cœur ou Carreau", () => {
  assert.equal(allowsTokenGain(cardInfo(kingHearts)), true);
  assert.equal(allowsTokenGain(cardInfo(nineDiamonds)), true);
  assert.equal(allowsTokenGain(cardInfo(redJoker)), true);
  assert.equal(allowsTokenGain(cardInfo(sixClubs)), false);
  assert.equal(allowsTokenGain(cardInfo(tenSpades)), false);
  assert.equal(allowsTokenGain(cardInfo(noCard)), false);
});

test("Comparaison des cartes par l'initiative", () => {
  assert.equal(beats(cardInfo(redJoker), cardInfo(kingHearts)), true);
  assert.equal(beats(cardInfo(kingHearts), cardInfo(nineDiamonds)), true);
  assert.equal(beats(cardInfo(sixClubs), cardInfo(nineDiamonds)), false);
  assert.equal(beats(cardInfo(sixClubs), cardInfo(noCard)), true);
  assert.equal(beats(cardInfo(noCard), cardInfo(sixClubs)), false);
});

test("Affichage et Joker", () => {
  assert.equal(isRed(cardInfo(kingHearts)), true);
  assert.equal(isRed(cardInfo(redJoker)), false);
  assert.equal(cardLabel(cardInfo(noCard)), "—");
  assert.equal(cardLabel(cardInfo({ initiative: 5.1, system: { cardValue: 5, suitValue: 1 } })), "5♣");
  assert.equal(jokerBonus(cardInfo(redJoker)), 2);
  assert.equal(jokerBonus(cardInfo(kingHearts)), 0);
});
