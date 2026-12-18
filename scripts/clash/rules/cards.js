/**
 * Cartes d'action (règles pures).
 * SWADE 6 range la carte dans combatant.system : suitValue (1 ♣, 2 ♦, 3 ♥, 4 ♠), cardValue,
 * hasJoker (un Joker a cardValue 99 et un suitValue quelconque), cardString (« R♥ », « JR »).
 */

import { SUITS } from "../constants.js";

/**
 * @param {{ initiative?: number|null, system?: object, cardValue?: number, suitValue?: number, hasJoker?: boolean }} c
 * @returns {{ value: number|null, suit: number|null, joker: boolean, label: string, initiative: number|null, dealt: boolean }}
 */
export function cardInfo(c) {
  const sys = c?.system ?? {};
  const initiative = c?.initiative ?? null;
  return {
    value: sys.cardValue ?? c?.cardValue ?? null,
    suit: sys.suitValue ?? c?.suitValue ?? null,
    joker: !!(sys.hasJoker ?? c?.hasJoker),
    label: sys.cardString ?? "",
    initiative,
    dealt: initiative != null
  };
}

/** Trèfle (hors Joker) : le pilote subit une Complication. */
export const isClub = (k) => k.dealt && !k.joker && k.suit === 1;

/** Joker, Cœur ou Carreau : le pilote PJ peut tenter de gagner des Clash Tokens. */
export const allowsTokenGain = (k) => k.dealt && (k.joker || k.suit === 2 || k.suit === 3);

export const isRed = (k) => !k.joker && (k.suit === 2 || k.suit === 3);

/** `a` a une meilleure carte que `b` (l'initiative encode valeur et couleur ; pas de carte = la plus faible). */
export const beats = (a, b) => (a.initiative ?? -Infinity) > (b.initiative ?? -Infinity);

export function cardLabel(k) {
  if (!k.dealt) return "—";
  return k.label || `${k.value ?? ""}${SUITS[k.suit] ?? ""}`;
}

/** Bonus du Joker : +2 aux jets de trait et de dégâts. */
export const jokerBonus = (k) => (k.joker ? 2 : 0);
