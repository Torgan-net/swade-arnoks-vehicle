/**
 * Règles du Clash (Science Fiction Companion), en fonctions pures.
 * Aucune référence à game, foundry, ui, CONFIG ou Hooks.
 */

import { ROMAN } from "../constants.js";
import { beats } from "./cards.js";

/** État initial d'un Clash, stocké dans les flags du Combat. */
export function defaultState() {
  return {
    active: false, ended: false, rounds: 5, startRound: 1, hazardous: false, objectives: "",
    sides: {},          // combatantId -> "A" | "B"
    pools: {},          // pilotActorId -> nombre de jetons
    gained: {},         // combatantId -> round de Clash où le gain a été tenté
    complications: {},  // combatantId -> { round, status: "pending" | "success" | "failure" | "critfail" }
    supports: []        // [{ beneficiary: actorUuid, from, value }] : Soutiens en attente pour le prochain jet
                        // (liste et non objet : les UUID contiennent des points, interprétés comme des chemins)
  };
}

/** Un Clash dure 5 rounds (raid, poursuite courte) ou 10 (bataille, duel, patrouille). */
export const normalizeRounds = (n) => (Number(n) === 10 ? 10 : 5);

/** Round du Clash (1 = premier round), d'après le round du combat et celui du démarrage. */
export const clashRound = (combatRound, startRound) => (combatRound ?? 0) - (startRound ?? 1) + 1;

export const isOver = (round, rounds) => round > rounds;

/** Jet de manœuvre de Complication : −2, ou −4 dans un environnement vraiment dangereux. */
export const complicationPenalty = (hazardous) => (hazardous ? -4 : -2);

/** Jets de manœuvre : −2 si le véhicule ennemi le plus rapide a une Vitesse de pointe supérieure. */
export function speedPenalty(ownSpeed, enemySpeeds) {
  const speeds = (enemySpeeds ?? []).map(Number).filter(Number.isFinite);
  const fastest = speeds.length ? Math.max(...speeds) : -Infinity;
  return fastest > (Number(ownSpeed) || 0) ? -2 : 0;
}

export const RANGE_MODS = { short: 0, medium: -2, long: -4 };
export const RANGE_LABELS = { short: "Courte", medium: "Moyenne", long: "Longue" };

export const sumMods = (mods) => (mods ?? []).reduce((t, m) => t + (Number(m.value) || 0), 0);

/**
 * Attaque dans un Clash.
 * - Courte ou Moyenne portée (au choix) si le pilote attaquant a la meilleure carte, sinon Longue.
 * - −2 si la Maniabilité actuelle de la cible est supérieure ; −2 si sa Vitesse de pointe est supérieure.
 *   (La Vitesse classique ne s'applique pas.)
 * - Armes fixes interdites contre une cible dont le pilote a la meilleure carte.
 * - Tir de réaction de la cible possible si l'attaque a lieu à Courte portée.
 * @param {{ card: object, handling: number, speed: number }} att
 * @param {{ card: object, handling: number, speed: number }} tgt
 */
export function attackModifiers(att, tgt) {
  const better = beats(att.card, tgt.card);
  const mods = [];
  if ((Number(tgt.handling) || 0) > (Number(att.handling) || 0)) mods.push({ label: "Maniabilité", value: -2 });
  if ((Number(tgt.speed) || 0) > (Number(att.speed) || 0)) mods.push({ label: "Vitesse", value: -2 });
  return {
    better,
    ranges: better ? ["short", "medium"] : ["long"],
    fixedAllowed: better,
    reactionAtShort: better,
    mods,
    total: sumMods(mods)
  };
}

/**
 * Tir concentré : +1 par arme supplémentaire (+4 au maximum). Seules les armes de Tir comptent,
 * et une arme secondaire doit être à deux Classes au plus de l'arme principale.
 * Armes sans Classe (non lourdes) : elles ne se combinent qu'entre elles.
 * @param {{ id: string, classe: string|null, shooting: boolean, destroyed?: boolean }[]} weapons
 */
export function concentrateBonus(weapons, mainId) {
  const main = weapons.find((w) => w.id === mainId);
  if (!main?.shooting) return 0;
  const mc = ROMAN[main.classe];
  let n = 0;
  for (const w of weapons) {
    if (w.id === mainId || w.destroyed || !w.shooting) continue;
    const wc = ROMAN[w.classe];
    if (mc == null && wc == null) n++;
    else if (mc != null && wc != null && Math.abs(mc - wc) <= 2) n++;
  }
  return Math.min(4, n);
}

/** Jet pour gagner des Clash Tokens : succès 1, relance 2. Planning : même barème. */
export const tokensForOutcome = (o) => (o === "raise" ? 2 : o === "success" ? 1 : 0);

/** Complication ratée : 1 jeton perdu, 2 sur un échec critique, dans la limite du pool. */
export function complicationLoss(outcome, pool) {
  if (outcome === "success" || outcome === "raise") return 0;
  return Math.min(Math.max(0, Number(pool) || 0), outcome === "critfail" ? 2 : 1);
}

/**
 * Résultat suggéré d'après un jet SWADE (le joueur confirme, relances comprises).
 * @returns {"critfail"|"failure"|"success"|"raise"|null} null si aucun jet n'est disponible
 */
export function suggestOutcome(roll) {
  if (!roll) return null;
  if (roll.isCritfail) return "critfail";
  let s = roll.successes;
  if (typeof s !== "number") {
    const t = Number(roll.total) || 0;
    s = t >= 4 ? Math.floor((t - 4) / 4) + 1 : 0;
  }
  return s <= 0 ? "failure" : s === 1 ? "success" : "raise";
}

/**
 * Une dépense est-elle possible ?
 * @returns {{ ok: boolean, reason: string }}
 */
export function spendCheck(use, { pool, isTurn, isGM }) {
  if (!use) return { ok: false, reason: "usage inconnu" };
  if ((Number(pool) || 0) < use.cost) return { ok: false, reason: `il faut ${use.cost} jeton${use.cost > 1 ? "s" : ""}` };
  if (use.limited && !isGM && !isTurn) return { ok: false, reason: "seulement pendant le tour du véhicule" };
  return { ok: true, reason: "" };
}

/* ---------- Taking Actions : Soutien et Test ---------- */

/** Soutien (SWADE) : succès +1, relance +2, échec critique −2. */
export const supportValue = (o) => ({ raise: 2, success: 1, critfail: -2 }[o] ?? 0);

/** Total des Soutiens en attente : bonus plafonné à +4, les malus restent. */
export const supportTotal = (list) => Math.min(4, sumMods(list));

/**
 * PJ, ennemis nommés et alliés agissent normalement ; l'équipage anonyme ne peut ni soutenir ni tester.
 * Approximation : personnage (« character ») ou Joker (wildcard). Le MJ peut passer outre.
 */
export const isNamed = (actor) => !!actor && (actor.type === "character" || !!actor.system?.wildcard);

/** Effets d'un Test réussi : Distrait ou Vulnérable au choix ; sur une relance, la cible est aussi Secouée. */
export const TEST_EFFECTS = {
  distracted: { statuses: ["distracted"], label: "Distrait" },
  vulnerable: { statuses: ["vulnerable"], label: "Vulnérable" },
  "distracted-shaken": { statuses: ["distracted", "shaken"], label: "Distrait et Secoué" },
  "vulnerable-shaken": { statuses: ["vulnerable", "shaken"], label: "Vulnérable et Secoué" }
};
