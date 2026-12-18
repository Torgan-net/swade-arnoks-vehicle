/**
 * Combattants engagés dans le Clash (véhicules et personnages) : qui peut agir, camps, données
 * comparées par les règles. Appelle l'adaptateur de la fiche véhicule et les règles pures.
 */

import { cardInfo, jokerBonus } from "../rules/cards.js";
import { attackModifiers, speedPenalty, isNamed } from "../rules/clash.js";
import {
  getPilot, getCrewActors, topSpeed, effectiveHandling, maneuverIncludesJoker, getWeapons, shooterOf
} from "../integrations/swade-vehicle.js";
import { sideOf, vehicleCombatants, clashCombatants, isVehicleCombatant } from "./state.js";

/** Ce que les règles d'attaque comparent. */
export const snapshot = (c) => ({ card: cardInfo(c), handling: effectiveHandling(c.actor), speed: topSpeed(c.actor) });

/**
 * Acteurs qui agissent sur la carte de ce combattant : pilote et équipage d'un véhicule
 * (c'est le véhicule qui reçoit la carte), ou le personnage lui-même.
 */
export function actingActors(c) {
  if (!c?.actor) return [];
  if (!isVehicleCombatant(c)) return [c.actor];
  const seen = new Set();
  return [getPilot(c.actor), ...getCrewActors(c.actor)].filter((a) => {
    if (!a) return false;
    const key = a.uuid ?? a.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Jets du pilote (ou du personnage) : le MJ, ou un propriétaire. */
export function canControl(c) {
  if (game.user.isGM) return true;
  const who = isVehicleCombatant(c) ? getPilot(c?.actor) : c?.actor;
  return !!who?.isOwner;
}

/** L'utilisateur courant contrôle-t-il au moins un acteur qui agit sur cette carte ? */
export function canAct(c) {
  return game.user.isGM || actingActors(c).some((a) => a.isOwner);
}

/** Même question pour un autre utilisateur (contrôle côté MJ). */
export function userControlsCombatant(c, user) {
  return !!user?.isGM || actingActors(c).some((a) => a.testUserPermission?.(user, "OWNER"));
}

/**
 * Acteurs qui peuvent soutenir ou tester pour ce combattant, vus par l'utilisateur courant :
 * le MJ voit tout le monde (les Extras sont signalés), un joueur ses personnages nommés.
 */
export function supportCandidates(c) {
  return actingActors(c)
    .filter((a) => game.user.isGM || (a.isOwner && isNamed(a)))
    .map((a) => ({ actor: a, uuid: a.uuid, name: isNamed(a) ? a.name : `${a.name} (Extra)` }));
}

/** Acteurs d'un camp (pilotes, équipages, personnages), pour choisir un allié à soutenir ou un ennemi à tester. */
export function sideActors(combat, st, side) {
  const out = [];
  const seen = new Set();
  for (const c of clashCombatants(combat)) {
    if (sideOf(st, c) !== side || c.isDefeated) continue;
    for (const a of actingActors(c)) {
      const uuid = a.uuid ?? a.id;
      if (seen.has(uuid)) continue;
      seen.add(uuid);
      out.push({ actor: a, uuid, name: isVehicleCombatant(c) ? `${a.name} (${c.name})` : a.name, combatantId: c.id });
    }
  }
  return out;
}

/** Peut tirer avec cette arme : le MJ ou un propriétaire de son tireur. */
export function canFire(vehicle, w) {
  if (game.user.isGM) return true;
  return !!shooterOf(vehicle, w)?.isOwner;
}

export const enemies = (combat, st, c) =>
  vehicleCombatants(combat).filter((o) => o.id !== c.id && sideOf(st, o) !== sideOf(st, c) && !o.isDefeated);

/**
 * Modificateurs propres au Clash pour un jet de manœuvre (la fiche véhicule ajoute Maniabilité et Blessures) :
 * Vitesse de l'ennemi le plus rapide, Joker du véhicule (si la fiche véhicule ne l'ajoute pas déjà), extras.
 */
export function maneuverMods(combat, st, c, extra = []) {
  const mods = [...extra];
  const sp = speedPenalty(topSpeed(c.actor), enemies(combat, st, c).map((o) => topSpeed(o.actor)));
  if (sp) mods.push({ label: "Vitesse (ennemi plus rapide)", value: sp });
  const jb = jokerBonus(cardInfo(c));
  if (jb && !maneuverIncludesJoker(c.actor)) mods.push({ label: "Joker", value: jb });
  return mods;
}

/** Portée, malus du Clash et Joker pour une attaque de `att` sur `tgt`. */
export function attackFor(att, tgt) {
  const a = attackModifiers(snapshot(att), snapshot(tgt));
  return { ...a, joker: jokerBonus(cardInfo(att)) };
}

/** Armes en état de tirer, avec indication de qui peut les utiliser. */
export function usableWeapons(vehicle) {
  return getWeapons(vehicle).filter((w) => !w.destroyed).map((w) => ({ ...w, shooter: shooterOf(vehicle, w), canFire: canFire(vehicle, w) }));
}
