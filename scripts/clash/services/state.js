/**
 * État du Clash : flags du Combat (diffusés par Foundry à tous les clients).
 * Seul le MJ écrit (voir services/ops.js).
 */

import { MODULE_ID, FLAG } from "../constants.js";
import { defaultState, clashRound } from "../rules/clash.js";

export function getState(combat = game.combat) {
  const s = combat?.getFlag(MODULE_ID, FLAG);
  return s ? foundry.utils.mergeObject(defaultState(), s, { inplace: false }) : null;
}

export async function saveState(combat, st) {
  await combat.setFlag(MODULE_ID, FLAG, st);
}

/** Remplace l'état en entier (setFlag fusionne les objets : on efface d'abord). */
export async function resetState(combat, st) {
  await combat.unsetFlag(MODULE_ID, FLAG);
  await combat.setFlag(MODULE_ID, FLAG, st);
}

export const currentClashRound = (combat, st) => clashRound(combat?.round, st?.startRound);

/** Seuls les véhicules du suivi de combat participent (c'est le véhicule qui reçoit la carte). */
export function vehicleCombatants(combat = game.combat) {
  return combat ? combat.combatants.filter((c) => c.actor?.type === "vehicle") : [];
}

/** Combattants du Clash : véhicules et personnages hors véhicule (Taking Actions). */
export function clashCombatants(combat = game.combat) {
  return combat ? combat.combatants.filter((c) => !!c.actor) : [];
}

export const isVehicleCombatant = (c) => c?.actor?.type === "vehicle";

/** Camp choisi au démarrage, sinon d'après la disposition du jeton (amical = A). */
export function sideOf(st, c) {
  return st?.sides?.[c.id] ?? (c.token?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY ? "A" : "B");
}

export function getPool(st, pilotId) {
  return st?.pools?.[pilotId] ?? 0;
}
