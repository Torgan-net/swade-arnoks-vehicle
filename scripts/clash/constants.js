/** Constantes partagées. Aucune référence à Foundry : utilisable dans les tests Node. */

export { MODULE_ID, VERSION } from "../constants.js";
export const API_VERSION = 1;

export const FLAG = "state";
export const ST_ID = "swade-tools";

export const SUITS = { 1: "♣", 2: "♦", 3: "♥", 4: "♠" };

/**
 * Usages des Clash Tokens (Science Fiction Companion). Termes anglais conservés.
 * limited : action limitée (pendant le tour du véhicule) ; refund : jetons rendus en cas d'échec ;
 * roll : nécessite un jet de manœuvre.
 */
export const USES = {
  damage: {
    cost: 1, label: "Damage", limited: false, refund: false, roll: false,
    text: "+1 Blessure à une attaque de ce véhicule (pas sur un résultat « Aucun effet »)."
  },
  evade: {
    cost: 1, label: "Evade", limited: false, refund: false, roll: false,
    text: "Annule une Blessure subie par le véhicule (avant ou après l'encaissement)."
  },
  escape: {
    cost: 3, label: "Escape", limited: true, refund: true, roll: true,
    text: "Tentative de quitter le Clash : jet de manœuvre opposé à un ennemi choisi par l'autre camp."
  },
  intercept: {
    cost: 3, label: "Intercept", limited: true, refund: true, roll: true,
    text: "Tentative de stopper un autre véhicule : jet de manœuvre opposé."
  },
  objective: {
    cost: 3, label: "Objective", limited: true, refund: false, roll: true,
    text: "Action d'objectif : nécessite un jet de manœuvre réussi."
  },
  shields: {
    cost: 1, label: "Replenish Shields", limited: true, refund: false, roll: false,
    text: "Recharge toutes les charges de bouclier du véhicule."
  }
};

export const ICONS = {
  gain: "fa-solid fa-dice",
  maneuver: "fa-solid fa-dharmachakra",
  damage: "fa-solid fa-burst",
  evade: "fa-solid fa-shield-halved",
  escape: "fa-solid fa-door-open",
  intercept: "fa-solid fa-crosshairs",
  objective: "fa-solid fa-flag-checkered",
  shields: "fa-solid fa-battery-full"
};

export const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7 };

export const OUTCOME_LABELS = { critfail: "Échec critique", failure: "Échec", success: "Succès", raise: "Relance" };
