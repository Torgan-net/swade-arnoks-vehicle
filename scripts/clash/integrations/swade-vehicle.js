/**
 * Adaptateur de la fiche véhicule du module (API à la racine de game.modules.get(MODULE_ID).api, voir API.md).
 * Toutes les lectures du véhicule passent par ici : si la fiche change, c'est le seul fichier à revoir.
 * Les replis lisent directement le système SWADE quand l'API est absente.
 */

import { MODULE_ID } from "../constants.js";
import { rollerMode } from "./swade-tools.js";

export function svApi() {
  const mod = game.modules.get(MODULE_ID);
  return mod?.active ? mod.api ?? null : null;
}

/** Pilote : premier poste Pilote, sinon membre natif « operator ». */
export function getPilot(vehicle) {
  if (!vehicle) return null;
  const api = svApi();
  if (api?.getPilot) return api.getPilot(vehicle) ?? null;
  const m = (vehicle.system?.crew?.members ?? []).find((x) => x.role === "operator");
  return m?.uuid ? fromUuidSync(m.uuid) ?? null : null;
}

/** Membres d'équipage (acteurs), pilote compris, d'après getCrew ou system.crew.members. */
export function getCrewActors(vehicle) {
  if (!vehicle) return [];
  const api = svApi();
  if (api?.getCrew) return (api.getCrew(vehicle) ?? []).map((m) => m.actor).filter(Boolean);
  return (vehicle.system?.crew?.members ?? []).map((m) => (m.uuid ? fromUuidSync(m.uuid) : null)).filter(Boolean);
}

/** Seuls les pilotes PJ (acteurs « character », attribués ou non à un joueur) ont un pool de Clash Tokens. */
export const isPlayerPilot = (pilot) => !!pilot && pilot.type === "character";

export function topSpeed(vehicle) {
  const api = svApi();
  const ts = api?.getTopSpeed ? api.getTopSpeed(vehicle) : vehicle?.system?.topspeed;
  return Number(typeof ts === "object" ? ts?.value : ts) || 0;
}

/** Maniabilité pour le Clash : actuelle (Dégradations comprises) et réduite par les Blessures. */
export function effectiveHandling(vehicle) {
  const api = svApi();
  const base = api?.getCurrentHandling ? Number(api.getCurrentHandling(vehicle)) || 0 : Number(vehicle?.system?.handling) || 0;
  const wounds = api?.getWoundPenalty ? Number(api.getWoundPenalty(vehicle)) || 0 : 0;
  return base + wounds;
}

/** Le jet de manœuvre de la fiche véhicule inclut-il déjà le bonus du Joker ? (évite de le compter deux fois) */
export function maneuverIncludesJoker(vehicle) {
  const api = svApi();
  return !!api?.getManeuverModifiers?.(vehicle)?.some((m) => /joker/i.test(m.label ?? ""));
}

/** Compétence d'une arme : celle de son action de trait (« Shooting » par défaut). */
export function weaponSkillName(w) {
  return w.item?.system?.actions?.trait || "Shooting";
}
export const usesShooting = (w) => /shoot|tir/i.test(weaponSkillName(w));

/**
 * Armes véhiculaires utilisables, au format de l'API (item, id, name, classe, fixed, destroyed, operator).
 * Repli : toutes les armes de l'acteur, sans Classe ni opérateur.
 */
export function getWeapons(vehicle) {
  const api = svApi();
  const list = api?.getWeapons
    ? api.getWeapons(vehicle) ?? []
    : (vehicle?.items ?? []).filter((i) => i.type === "weapon")
      .map((i) => ({ item: i, id: i.id, name: i.name, classe: null, fixed: false, destroyed: false, operator: null }));
  return list.map((w) => ({ ...w, shooting: usesShooting(w) }));
}

/** Tireur d'une arme : son opérateur selon la fiche véhicule, à défaut le pilote. */
export const shooterOf = (vehicle, w) => w.operator ?? getPilot(vehicle) ?? null;

/**
 * Jet de manœuvre du pilote (Maniabilité et Blessures ajoutées par la fiche véhicule, qui choisit le lanceur).
 * @returns {Promise<{roll: object|null, external: boolean}|null>}
 */
export async function rollManeuver(vehicle, mods) {
  const api = svApi();
  if (!api?.rollManeuver) {
    ui.notifications.error("SWADE Clash : l'API de la fiche véhicule (rollManeuver) est introuvable.");
    return null;
  }
  if (!getPilot(vehicle)) {
    ui.notifications.warn(`${vehicle.name} n'a pas de pilote.`);
    return null;
  }
  const roll = await api.rollManeuver(vehicle, { mods });
  return { roll: roll ?? null, external: rollerMode() === "simple" };
}

export function getWounds(vehicle) {
  const api = svApi();
  if (api?.getWounds) return api.getWounds(vehicle);
  const w = vehicle?.system?.wounds ?? {};
  return { value: Number(w.value) || 0, max: Number(w.max) || 0, ignored: Number(w.ignored) || 0 };
}

/** Fixe les Blessures par la fiche véhicule (Épave au-delà du maximum) ; repli : écriture de la seule valeur. */
export async function setWounds(vehicle, value, reason) {
  const api = svApi();
  if (api?.setWounds) return api.setWounds(vehicle, Math.max(0, value), reason);
  return vehicle.update({ "system.wounds.value": Math.max(0, value) });
}

/**
 * Recharge le bouclier. Préfère api.replenishShields ; sinon remet la stat additionnelle du bouclier
 * (api.getShield) à son maximum, en conservant le type de la valeur stockée.
 * @returns {Promise<boolean>} true si fait
 */
export async function replenishShields(vehicle) {
  const api = svApi();
  if (api?.replenishShields) { await api.replenishShields(vehicle); return true; }
  const sh = api?.getShield?.(vehicle);
  if (!sh?.key || sh.max == null) return false;
  const stored = vehicle.system?.additionalStats?.[sh.key]?.value;
  const value = typeof stored === "string" ? String(sh.max) : Number(sh.max);
  await vehicle.update({ [`system.additionalStats.${sh.key}.value`]: value });
  return true;
}

export async function applyOutOfControl(vehicle) {
  const api = svApi();
  if (!api?.applyOutOfControl) return false;
  await api.applyOutOfControl(vehicle);
  return true;
}
