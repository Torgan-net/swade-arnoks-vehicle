/**
 * Intégration de SWADE Tools (module tiers sans API documentée ; comportement relevé dans son code
 * et dans celui de Token Action HUD, comme pour la fiche véhicule).
 *
 * Le choix du lanceur est celui de la fiche véhicule (réglage « Lanceur de dés ») : les manœuvres passent
 * par l'API de la fiche, donc un seul réglage gouverne tous les jets du véhicule.
 *
 * Modes :
 *  - "native"  : jets natifs du système SWADE ;
 *  - "simple"  : fenêtre de SWADE Tools (ses « jets simplifiés » sont actifs), modificateurs préremplis ;
 *  - "tagged"  : jet natif, puis message marqué pour que SWADE Tools l'habille (relances),
 *                comme le fait SWADE Tools lui-même quand ses jets simplifiés sont désactivés.
 *
 * Convention de retour des jets : { roll, external }.
 *  - roll : le Roll obtenu, ou null ;
 *  - external : true si le résultat n'arrive que dans la carte de SWADE Tools (aucun Roll disponible).
 * Un résultat null tout court signifie que le jet n'a pas pu être lancé.
 */

import { MODULE_ID, ST_ID } from "../constants.js";
import { signed } from "../utils.js";

export function rollerMode() {
  let choice = "swade";
  try { choice = game.settings.get(MODULE_ID, "diceRoller"); } catch { /* réglage absent */ }
  if (choice !== "swade-tools" || !game.modules.get(ST_ID)?.active) return "native";
  let simple = false;
  try { simple = !!game.settings.get(ST_ID, "simpleRolls"); } catch { /* réglage absent */ }
  if (simple && typeof game.swadetools?.skill === "function") return "simple";
  return "tagged";
}

export function rollerLabel() {
  return { native: "jets natifs SWADE", simple: "SWADE Tools", tagged: "jets natifs habillés par SWADE Tools" }[rollerMode()];
}

/** Les tirs passent par la fenêtre de tir de SWADE Tools dès qu'il est choisi (indépendant des jets simplifiés). */
export const swadeToolsWeapons = () => rollerMode() !== "native" && typeof game.swadetools?.item === "function";

/**
 * Préremplit le champ « Modificateur » (#mod) de la prochaine fenêtre de SWADE Tools avec le total des
 * modificateurs, et affiche leur détail dessous (SWADE Tools n'accepte pas de liste de modificateurs).
 */
export function prefillMods(mods, prefix = "Clash") {
  const active = (mods ?? []).filter((m) => m.value);
  if (!active.length) return;
  const total = active.reduce((t, m) => t + m.value, 0);
  const detail = active.map((m) => `${m.label} ${signed(m.value)}`).join(", ");
  Hooks.once("renderDialog", (app, html) => {
    const root = html?.[0] ?? html;
    const input = root?.querySelector?.("#mod");
    if (!input) return;
    input.value = total ? String(total) : "";
    input.title = detail;
    const note = document.createElement("p");
    note.className = "swc-st-note";
    note.textContent = `${prefix} : ${detail}`;
    (input.closest(".swadetools-formpart") ?? input.parentElement)?.after(note);
  });
}

/** Marque le prochain message de jet de cet utilisateur pour que SWADE Tools l'habille. */
export function tagNextRoll(rolltype = "skill") {
  Hooks.once("renderChatMessageHTML", (message, html, data) => {
    const author = data?.user?.id ?? message.author?.id ?? message.user?.id;
    if (author === game.user.id && message.isOwner) message.update({ [`flags.${ST_ID}.rolltype`]: rolltype });
  });
}

const slug = (s) => String(s ?? "").toLowerCase().trim().replace(/\s+/g, "-");

/** Compétence d'un acteur par swid ou par nom (anglais du système, ou libellé affiché). */
export function findSkill(actor, name) {
  const key = slug(name);
  return actor?.items?.find((i) => i.type === "skill" && (i.system?.swid === key || slug(i.name) === key)) ?? null;
}

/**
 * Jet de compétence avec le lanceur choisi.
 * @param {Actor} actor
 * @param {string} skillName  nom anglais du système (« Battle », « Shooting ») ou swid
 * @param {{label: string, value: number}[]} mods
 * @param {{ rof?: number, skillId?: string }} options
 * @returns {Promise<{roll: object|null, external: boolean}|null>}
 */
export async function rollSkill(actor, skillName, mods = [], { rof, skillId } = {}) {
  if (!actor) return null;
  const skill = skillId ? actor.items.get(skillId) : findSkill(actor, skillName);
  const additionalMods = mods.filter((m) => m.value).map((m) => ({ label: m.label, value: m.value }));
  const mode = rollerMode();
  if (mode === "simple" && skill && !(rof > 1)) {
    prefillMods(mods);
    await game.swadetools.skill(actor, skill?.id ?? skillName);
    return { roll: null, external: true };
  }
  if (mode === "tagged") tagNextRoll("skill");
  let roll = null;
  if (skill) roll = await actor.rollSkill(skill.id, { additionalMods, ...(rof > 1 ? { rof } : {}) });
  else if (typeof actor.makeUnskilledAttempt === "function") roll = await actor.makeUnskilledAttempt({ additionalMods });
  else {
    ui.notifications.warn(`${actor.name} n'a pas la compétence ${skillName}.`);
    return null;
  }
  return { roll: roll ?? null, external: false };
}

/**
 * Jet d'attribut (résistance à un Test). SWADE Tools n'expose pas de fenêtre d'attribut documentée :
 * on l'utilise si elle existe, sinon jet natif (habillé par SWADE Tools s'il est choisi).
 */
export async function rollAttribute(actor, attribute) {
  if (!actor) return null;
  const mode = rollerMode();
  if (mode === "simple" && typeof game.swadetools?.attribute === "function") {
    await game.swadetools.attribute(actor, attribute);
    return { roll: null, external: true };
  }
  if (mode !== "native") tagNextRoll("attribute");
  const roll = await actor.rollAttribute(attribute);
  return { roll: roll ?? null, external: false };
}

/**
 * Tir d'une arme de véhicule par `shooter`.
 * Ordre de préférence :
 *  1. api.fireWeapon de la fiche véhicule, s'il existe (même chemin que la fiche) ;
 *  2. fenêtre de tir de SWADE Tools : il fait tirer l'opérateur du véhicule (system.operator), donc on
 *     désigne le tireur comme opérateur le temps que SWADE Tools construise sa fenêtre (synchrone) ;
 *  3. action native de l'arme (game.swade.itemChatCardHelper.handleAction) ;
 *  4. jet de compétence simple, en dernier recours.
 */
export async function fireWeapon(vehicle, weapon, shooter, mods = [], { svApi = null, skillName = "Shooting", rof = 1 } = {}) {
  if (svApi?.fireWeapon) {
    const r = await svApi.fireWeapon(vehicle, weapon.id, { shooter, mods });
    return { roll: r ?? null, external: true };
  }
  if (swadeToolsWeapons()) {
    prefillMods(mods);
    const sys = vehicle.system;
    const own = Object.getOwnPropertyDescriptor(sys, "operator");
    let overridden = false;
    try {
      Object.defineProperty(sys, "operator", { value: shooter, configurable: true, writable: true });
      overridden = true;
    } catch (err) {
      console.warn(`${MODULE_ID} | opérateur non modifiable : SWADE Tools fera tirer le pilote`, err);
    }
    let pending;
    try { pending = game.swadetools.item(vehicle, weapon.id); }
    finally {
      if (overridden) { if (own) Object.defineProperty(sys, "operator", own); else delete sys.operator; }
    }
    await pending;
    return { roll: null, external: true };
  }
  const additionalMods = mods.filter((m) => m.value).map((m) => ({ label: m.label, value: m.value }));
  const helper = game.swade?.itemChatCardHelper;
  if (weapon.item && typeof helper?.handleAction === "function") {
    try {
      const r = await helper.handleAction(weapon.item, shooter, "formula", { additionalMods });
      return { roll: (Array.isArray(r) ? r[0] : r) ?? null, external: false };
    } catch (err) {
      console.warn(`${MODULE_ID} | action native de l'arme impossible, repli sur un jet de compétence`, err);
    }
  }
  return rollSkill(shooter, skillName, mods, { rof });
}
