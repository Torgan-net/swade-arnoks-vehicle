/**
 * Actions lancées par un utilisateur : jets (lanceur natif ou SWADE Tools), puis demande d'écriture au MJ.
 * Le MJ fait les jets des véhicules PNJ, Jokers comme Extras ; un joueur ceux de son pilote ou de son tireur.
 */

import { MODULE_ID, OUTCOME_LABELS, ICONS } from "../constants.js";
import { allowsTokenGain, cardInfo } from "../rules/cards.js";
import {
  complicationPenalty, suggestOutcome, concentrateBonus, RANGE_MODS, RANGE_LABELS, tokensForOutcome,
  supportValue, supportTotal, TEST_EFFECTS
} from "../rules/clash.js";
import { esc, signed, plural } from "../utils.js";
import { svApi, getPilot, isPlayerPilot, rollManeuver, weaponSkillName } from "../integrations/swade-vehicle.js";
import { rollSkill, rollAttribute, fireWeapon, findSkill } from "../integrations/swade-tools.js";
import { getState, currentClashRound, sideOf } from "./state.js";
import {
  canControl, canAct, maneuverMods, attackFor, usableWeapons, supportCandidates, sideActors
} from "./vehicles.js";
import { targetCombatant } from "./targeting.js";
import { post, chatButton } from "./chat.js";
import { request } from "./ops.js";

const { DialogV2 } = foundry.applications.api;

/**
 * Fait confirmer le résultat final d'un jet (relances avec Jetons comprises).
 * Avec SWADE Tools, aucun Roll n'est disponible : le joueur lit sa carte de résultat.
 * @param {{roll: object|null, external: boolean}|null} result
 * @returns {Promise<string|null>} outcome, ou null si abandon
 */
export async function confirmOutcome(title, result, choices) {
  if (!result) return null;
  if (!result.external && !result.roll) return null; // fenêtre de jet fermée sans lancer
  const suggested = suggestOutcome(result.roll);
  const def = choices.includes(suggested) ? suggested : suggested === "raise" && choices.includes("success") ? "success" : null;
  const content = result.external
    ? "<p>Lis le résultat dans la carte de SWADE Tools, après d'éventuelles relances, puis indique-le ici.</p>"
    : "<p>Confirme le résultat final du jet, après d'éventuelles relances.</p>";
  try {
    return await DialogV2.wait({
      window: { title },
      content,
      buttons: choices.map((a) => ({ action: a, label: OUTCOME_LABELS[a], default: a === def })),
      rejectClose: false
    });
  } catch { return null; }
}

/* ------------------------------------------------------------------ */
/* Soutiens en attente, fin de tour                                     */
/* ------------------------------------------------------------------ */

/** Un jet a-t-il vraiment eu lieu ? (fenêtre native fermée sans lancer = non) */
const rolled = (result) => !!result && (result.external || !!result.roll);

/** Modificateur « Soutien » en attente pour cet acteur (total plafonné à +4). */
function supportMods(st, actor) {
  const list = (st?.supports ?? []).filter((x) => x.beneficiary === actor?.uuid);
  const total = supportTotal(list);
  return list.length && total ? [{ label: `Soutien (${list.map((x) => x.from).join(", ")})`, value: total }] : [];
}

/** Après un jet de l'acteur, ses Soutiens sont utilisés. */
async function consumeSupport(combat, st, actor) {
  if (actor?.uuid && (st?.supports ?? []).some((x) => x.beneficiary === actor.uuid)) {
    await request("consumeSupport", { combatId: combat.id, actorUuid: actor.uuid });
  }
}

/** Après une action, propose de passer au rang suivant de l'ordre d'action (réglage par utilisateur). */
export async function promptEndTurn(combat, c) {
  let enabled = true;
  try { enabled = game.settings.get(MODULE_ID, "promptEndTurn"); } catch { /* réglage absent */ }
  if (!enabled || combat?.combatant?.id !== c?.id || !canAct(c)) return;
  const next = await DialogV2.confirm({
    window: { title: `Fin du tour : ${c.name}` },
    content: "<p>Action terminée. Passer au rang suivant de l'ordre d'action ?</p>",
    yes: { label: "Tour suivant", icon: "fa-solid fa-forward-step" },
    no: { label: "Rester (autres actions)", icon: "fa-solid fa-hand" },
    rejectClose: false
  });
  if (next) await request("nextTurn", { combatId: combat.id, combatantId: c.id });
}

export async function doEndTurn(combat, c) {
  const done = await request("nextTurn", { combatId: combat.id, combatantId: c.id });
  if (done === false) ui.notifications.warn("Impossible de passer au tour suivant (ce n'est plus le tour de ce combattant ?).");
}

export async function doComplication(combat, c) {
  const st = getState(combat);
  if (st?.complications?.[c.id]?.status !== "pending") return ui.notifications.info("Cette Complication est déjà résolue.");
  if (!canControl(c)) return ui.notifications.warn("Seul le pilote (ou le MJ) peut faire ce jet.");
  const malus = complicationPenalty(st.hazardous);
  const pilot = getPilot(c.actor);
  const result = await rollManeuver(c.actor, maneuverMods(combat, st, c, [{ label: "Complication", value: malus }, ...supportMods(st, pilot)]));
  if (rolled(result)) await consumeSupport(combat, st, pilot);
  const outcome = await confirmOutcome(`Complication : ${c.name}`, result, ["critfail", "failure", "success"]);
  if (outcome) await request("complication", { combatId: combat.id, combatantId: c.id, outcome });
}

export async function doGain(combat, c) {
  const st = getState(combat);
  if (!st?.active) return;
  if (!canControl(c)) return ui.notifications.warn("Seul le pilote (ou le MJ) peut tenter de gagner des jetons.");
  if (!isPlayerPilot(getPilot(c.actor))) return ui.notifications.warn("Les véhicules PNJ ne gagnent pas de Clash Tokens.");
  if (!game.user.isGM && combat.combatant?.id !== c.id) return ui.notifications.warn("Uniquement pendant le tour du véhicule.");
  if (!allowsTokenGain(cardInfo(c))) return ui.notifications.warn("Il faut un Joker, un Cœur ou un Carreau.");
  if (!game.user.isGM && st.gained[c.id] === currentClashRound(combat, st)) return ui.notifications.warn("Déjà tenté ce round.");
  const pilot = getPilot(c.actor);
  const result = await rollManeuver(c.actor, maneuverMods(combat, st, c, supportMods(st, pilot)));
  if (rolled(result)) await consumeSupport(combat, st, pilot);
  const outcome = await confirmOutcome(`Clash Tokens : ${c.name}`, result, ["failure", "success", "raise"]);
  if (!outcome) return;
  await request("gain", { combatId: combat.id, combatantId: c.id, outcome });
  await promptEndTurn(combat, c);
}

/** Manœuvre libre (opposition, objectif…), pour tout véhicule : PJ, PNJ Joker ou Extra. */
export async function doManeuver(combat, c) {
  if (!canControl(c)) return ui.notifications.warn("Seul le pilote (ou le MJ) peut faire ce jet.");
  const st = getState(combat);
  const pilot = getPilot(c.actor);
  const result = await rollManeuver(c.actor, maneuverMods(combat, st, c, supportMods(st, pilot)));
  if (!rolled(result)) return;
  await consumeSupport(combat, st, pilot);
  await promptEndTurn(combat, c); // seulement si c'est le tour de ce véhicule (pas pour une opposition)
}

export async function doSpend(combat, c, kind, use) {
  if (use.cost > 1) {
    const ok = await DialogV2.confirm({
      window: { title: use.label }, content: `<p>Dépenser ${use.cost} Clash Tokens ?</p>`, rejectClose: false
    });
    if (!ok) return;
  }
  const done = await request("spend", { combatId: combat.id, combatantId: c.id, kind });
  if (done === false) return ui.notifications.warn("Dépense refusée (jetons insuffisants ou hors du tour).");
  // Les actions limitées avec jet (Escape, Intercept, Objective) proposent la fin du tour après la manœuvre.
  if (done === true && use.limited && !use.roll) await promptEndTurn(combat, c);
}

/* ------------------------------------------------------------------ */
/* Attaque                                                              */
/* ------------------------------------------------------------------ */

function attackDialogContent(att, tgt, info, weapons, reaction) {
  const options = weapons.map((w, i) => {
    const blocked = w.fixed && !info.fixedAllowed;
    const conc = concentrateBonus(weapons, w.id);
    const parts = [w.classe ? `Classe ${w.classe}` : null, w.shooter ? w.shooter.name : "sans tireur",
      w.fixed ? "fixe" : null, conc ? `concentré +${conc}` : null].filter(Boolean);
    const off = blocked || !w.shooter || !w.canFire;
    return `<option value="${w.id}" ${off ? "disabled" : ""}>${esc(w.name)} — ${esc(parts.join(" · "))}${blocked ? " (interdite : carte inférieure)" : ""}</option>`;
  }).join("");
  const ranges = reaction ? ["short"] : info.ranges;
  const rangeInputs = ranges.map((r, i) => `<label><input type="radio" name="range" value="${r}" ${i === 0 ? "checked" : ""}>
      ${RANGE_LABELS[r]} (${signed(RANGE_MODS[r])})${r === "short" && !reaction ? " <small>la cible pourra riposter</small>" : ""}${reaction ? " <small>Tir de réaction</small>" : ""}</label>`).join("");
  const mods = [...info.mods.map((m) => `<li>${signed(m.value)} ${esc(m.label)} (cible meilleure)</li>`),
    info.joker ? `<li>${signed(info.joker)} Joker</li>` : ""].join("") || "<li>Aucun</li>";
  return `<div class="swc-dialog">
      <p><strong>${esc(att.name)}</strong> → <strong>${esc(tgt.name)}</strong></p>
      <label class="swc-dl">Arme<select name="weapon">${options}</select></label>
      <fieldset><legend>Portée</legend>${rangeInputs}</fieldset>
      <label><input type="checkbox" name="concentrate"> Tir concentré <small>(bonus indiqué à côté de l'arme ; le véhicule n'attaque aucune autre cible)</small></label>
      <div class="swc-dl">Modificateurs du Clash<ul>${mods}</ul></div>
      <p class="swc-dhelp">La Vitesse classique ne s'applique pas dans un Clash. Les autres modificateurs habituels se règlent dans la fenêtre de jet.</p>
    </div>`;
}

export async function doAttack(combat, att, tgt, { reaction = false } = {}) {
  const info = attackFor(att, tgt);
  const weapons = usableWeapons(att.actor);
  if (!weapons.some((w) => w.canFire && w.shooter)) return ui.notifications.warn("Aucune arme que tu peux utiliser sur ce véhicule.");

  let choice;
  try {
    choice = await DialogV2.wait({
      window: { title: reaction ? `Tir de réaction : ${att.name}` : `Attaque : ${att.name}` },
      content: attackDialogContent(att, tgt, info, weapons, reaction),
      buttons: [{
        action: "fire", label: "Tirer", icon: "fa-solid fa-crosshairs", default: true,
        callback: (event, button) => {
          const f = button.form;
          return {
            weaponId: f.elements.weapon?.value,
            range: f.querySelector('input[name="range"]:checked')?.value ?? (reaction ? "short" : info.ranges[0]),
            concentrate: !!f.elements.concentrate?.checked
          };
        }
      }],
      rejectClose: false
    });
  } catch { return; }
  if (!choice?.weaponId) return;

  const w = weapons.find((x) => x.id === choice.weaponId);
  if (!w?.shooter) return;
  if (w.fixed && !info.fixedAllowed) return ui.notifications.warn("Arme fixe : impossible de viser un véhicule à la meilleure carte.");

  const mods = info.mods.map((m) => ({ label: `Clash : ${m.label}`, value: m.value }));
  const rangeMod = RANGE_MODS[choice.range] ?? 0;
  if (rangeMod) mods.push({ label: `Portée ${RANGE_LABELS[choice.range]}`, value: rangeMod });
  const conc = choice.concentrate ? concentrateBonus(weapons, w.id) : 0;
  if (conc) mods.push({ label: "Tir concentré", value: conc });
  if (info.joker) mods.push({ label: "Joker", value: info.joker });
  const st = getState(combat);
  mods.push(...supportMods(st, w.shooter));

  // La cible du Clash devient la cible de l'utilisateur : les dégâts (carte, SWADE Tools, Dégâts HM) la reprennent.
  targetCombatant(tgt);

  const result = await fireWeapon(att.actor, w, w.shooter, mods, {
    svApi: svApi(), skillName: weaponSkillName(w), rof: Number(w.item?.system?.rof) || 1
  });
  if (!result) return;
  if (rolled(result)) await consumeSupport(combat, st, w.shooter);

  const reactBtn = !reaction && choice.range === "short"
    ? `<div class="swc-buttons">${chatButton("reaction", `Tir de réaction de ${esc(tgt.name)}`, { combat: combat.id, combatant: tgt.id, target: att.id }, { icon: "fa-solid fa-reply" })}</div>` : "";
  await post(`<h3>${reaction ? "Tir de réaction" : "Attaque"} : ${esc(att.name)} → ${esc(tgt.name)}</h3>`
    + `<p>${esc(w.name)} (${esc(w.shooter.name)}) · portée ${RANGE_LABELS[choice.range] ?? "?"}`
    + `${mods.length ? ` · ${mods.map((m) => `${signed(m.value)} ${esc(m.label)}`).join(", ")}` : ""}.</p>`
    + "<p class=\"swc-muted\">Si l'attaque touche, résous les dégâts (carte du jet, ou Dégâts / Dégâts HM sur la fiche du véhicule).</p>"
    + reactBtn, { speaker: att.actor });
  if (!reaction) await promptEndTurn(combat, att);
}

/* ------------------------------------------------------------------ */
/* Planning                                                             */
/* ------------------------------------------------------------------ */

/** Jet de Battle (ou autre) avant le Clash : 1 jeton pour un allié, 2 sur une relance. MJ uniquement. */
export async function doPlanning(combat) {
  if (!game.user.isGM) return;
  const recipients = [...new Map(combat.combatants
    .filter((c) => c.actor?.type === "vehicle")
    .map((c) => getPilot(c.actor)).filter(isPlayerPilot).map((p) => [p.id, p])).values()];
  if (!recipients.length) return ui.notifications.warn("Aucun pilote PJ ne peut recevoir de jetons.");
  const rollers = game.actors.filter((a) => a.type === "character");
  const opts = (list) => list.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("");

  let pick;
  try {
    pick = await DialogV2.wait({
      window: { title: "Planning" },
      content: `<div class="swc-dialog">
        <p>Si les héros ont un bon plan, l'un d'eux fait un jet de Battle (ou d'une compétence appropriée). Succès : 1 Clash Token pour un allié, relance : 2.</p>
        <label class="swc-dl">Qui fait le jet<select name="roller">${opts(rollers)}</select></label>
        <label class="swc-dl">Qui reçoit les jetons<select name="recipient">${opts(recipients)}</select></label>
      </div>`,
      buttons: [{ action: "ok", label: "Choisir la compétence", default: true,
        callback: (e, b) => ({ roller: b.form.elements.roller.value, recipient: b.form.elements.recipient.value }) }],
      rejectClose: false
    });
  } catch { return; }
  if (!pick) return;
  const roller = game.actors.get(pick.roller);
  const recipient = game.actors.get(pick.recipient);
  if (!roller || !recipient) return;
  const skills = roller.items.filter((i) => i.type === "skill").sort((a, b) => a.name.localeCompare(b.name));
  const battle = findSkill(roller, "Battle");

  let skillId;
  try {
    skillId = await DialogV2.wait({
      window: { title: `Planning : ${roller.name}` },
      content: `<div class="swc-dialog"><label class="swc-dl">Compétence<select name="skill">
        ${skills.map((s) => `<option value="${s.id}" ${s === battle ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
        <option value="" ${battle ? "" : "selected"}>Jet non entraîné (d4−2)</option></select></label></div>`,
      buttons: [{ action: "roll", label: "Lancer", icon: ICONS.gain, default: true, callback: (e, b) => b.form.elements.skill.value }],
      rejectClose: false
    });
  } catch { return; }
  if (skillId == null) return;

  // skillId vide : jet non entraîné (aucune compétence ne correspond à ce nom).
  const st = getState(combat);
  const mods = supportMods(st, roller);
  const result = skillId ? await rollSkill(roller, null, mods, { skillId }) : await rollSkill(roller, "__unskilled__", mods);
  if (rolled(result)) await consumeSupport(combat, st, roller);
  const outcome = await confirmOutcome("Planning", result, ["failure", "success", "raise"]);
  if (!outcome) return;
  const n = tokensForOutcome(outcome);
  if (n) await request("adjust", { combatId: combat.id, pilotId: recipient.id, delta: n });
  await post(n
    ? `<p><strong>Planning</strong> : ${esc(roller.name)} réussit, ${esc(recipient.name)} reçoit ${n} Clash ${plural(n, "Token")}.</p>`
    : `<p><strong>Planning</strong> : ${esc(roller.name)} échoue, aucun Clash Token.</p>`);
}

/* ------------------------------------------------------------------ */
/* Taking Actions : Soutien et Test                                     */
/* ------------------------------------------------------------------ */

const ATTRIBUTE_LABELS = { agility: "Agilité", smarts: "Intellect", spirit: "Âme", strength: "Force", vigor: "Vigueur" };
const opts = (list, selected) => list.map((x) => `<option value="${esc(x.uuid)}" ${x.uuid === selected ? "selected" : ""}>${esc(x.name)}</option>`).join("");

/** Choix de l'acteur, de l'autre partie (allié ou ennemi), puis de la compétence. */
async function pickActorTargetSkill(c, others, { title, otherLabel, intro, defaultSkill }) {
  const candidates = supportCandidates(c);
  if (!candidates.length) {
    ui.notifications.warn("Aucun personnage nommé que tu contrôles ne peut agir ici (l'équipage anonyme ne peut ni soutenir ni tester).");
    return null;
  }
  if (!others.length) { ui.notifications.warn("Personne à choisir dans l'autre camp."); return null; }
  let pick;
  try {
    pick = await DialogV2.wait({
      window: { title },
      content: `<div class="swc-dialog"><p>${intro}</p>
        <label class="swc-dl">Qui agit<select name="actor">${opts(candidates)}</select></label>
        <label class="swc-dl">${otherLabel}<select name="other">${opts(others)}</select></label></div>`,
      buttons: [{ action: "ok", label: "Choisir la compétence", default: true,
        callback: (e, b) => ({ actor: b.form.elements.actor.value, other: b.form.elements.other.value }) }],
      rejectClose: false
    });
  } catch { return null; }
  if (!pick) return null;
  const actor = candidates.find((x) => x.uuid === pick.actor)?.actor;
  const other = others.find((x) => x.uuid === pick.other);
  if (!actor || !other) return null;
  if (other.uuid === actor.uuid) { ui.notifications.warn("Un personnage ne peut pas se soutenir lui-même."); return null; }

  const skills = actor.items.filter((i) => i.type === "skill").sort((a, b) => a.name.localeCompare(b.name));
  const def = findSkill(actor, defaultSkill);
  let skillId;
  try {
    skillId = await DialogV2.wait({
      window: { title: `${title} : ${actor.name}` },
      content: `<div class="swc-dialog"><label class="swc-dl">Compétence<select name="skill">
        ${skills.map((sk) => `<option value="${sk.id}" ${sk === def ? "selected" : ""}>${esc(sk.name)}</option>`).join("")}
        <option value="" ${skills.length ? "" : "selected"}>Jet non entraîné (d4−2)</option></select></label></div>`,
      buttons: [{ action: "roll", label: "Lancer", icon: ICONS.gain, default: true, callback: (e, b) => b.form.elements.skill.value }],
      rejectClose: false
    });
  } catch { return null; }
  if (skillId == null) return null;
  return { actor, other, skill: skillId ? actor.items.get(skillId) : null };
}

async function rollFor(actor, skill, mods) {
  return skill ? rollSkill(actor, null, mods, { skillId: skill.id }) : rollSkill(actor, "__unskilled__", mods);
}

/** Soutien : jet d'une compétence appropriée ; +1, +2 sur une relance, −2 sur un échec critique, au prochain jet de l'allié. */
export async function doSupport(combat, c) {
  const st = getState(combat);
  if (!st?.active) return;
  const allies = sideActors(combat, st, sideOf(st, c));
  const pick = await pickActorTargetSkill(c, allies, {
    title: "Soutien", otherLabel: "Allié soutenu", defaultSkill: "Repair",
    intro: "Un personnage nommé aide un allié : succès +1, relance +2 (échec critique −2) à son prochain jet. Total plafonné à +4."
  });
  if (!pick) return;
  const result = await rollFor(pick.actor, pick.skill, supportMods(st, pick.actor));
  if (rolled(result)) await consumeSupport(combat, st, pick.actor);
  const outcome = await confirmOutcome(`Soutien : ${pick.actor.name}`, result, ["critfail", "failure", "success", "raise"]);
  if (!outcome) return;
  const value = supportValue(outcome);
  if (value) await request("addSupport", { combatId: combat.id, actorUuid: pick.actor.uuid, beneficiaryUuid: pick.other.uuid, value });
  await post(value
    ? `<p><strong>Soutien</strong> : ${esc(pick.actor.name)} → ${esc(pick.other.name)} (${pick.skill ? esc(pick.skill.name) : "non entraîné"}) : <strong>${signed(value)}</strong> à son prochain jet.</p>`
    : `<p><strong>Soutien</strong> : ${esc(pick.actor.name)} ne parvient pas à aider ${esc(pick.other.name)}.</p>`);
  await promptEndTurn(combat, c);
}

/** Test : jet opposé ; succès = Distrait ou Vulnérable, relance = en plus Secoué. */
export async function doTest(combat, c) {
  const st = getState(combat);
  if (!st?.active) return;
  const side = sideOf(st, c);
  const foes = sideActors(combat, st, side === "A" ? "B" : "A");
  const pick = await pickActorTargetSkill(c, foes, {
    title: "Test", otherLabel: "Ennemi testé", defaultSkill: "Taunt",
    intro: "Un personnage nommé teste un ennemi (Provocation, Intimidation, Pilotage pour une feinte…). La cible résiste avec l'attribut lié à la compétence."
  });
  if (!pick) return;
  const result = await rollFor(pick.actor, pick.skill, supportMods(st, pick.actor));
  if (!rolled(result)) return;
  await consumeSupport(combat, st, pick.actor);

  const attribute = pick.skill?.system?.attribute ?? "smarts";
  const attrLabel = ATTRIBUTE_LABELS[attribute] ?? attribute;
  // La cible du Test devient aussi la cible de l'utilisateur.
  const targetCombatantDoc = combat.combatants.get(pick.other.combatantId);
  if (targetCombatantDoc) targetCombatant(targetCombatantDoc);
  await post(`<h3>Test : ${esc(pick.actor.name)} → ${esc(pick.other.name)}</h3>`
    + `<p>${pick.skill ? esc(pick.skill.name) : "Jet non entraîné"} contre ${esc(attrLabel)}. Succès : Distrait ou Vulnérable ; relance : en plus Secoué.</p>`
    + `<div class="swc-buttons">${chatButton("resist", `Résistance de ${esc(pick.other.actor.name)} (${esc(attrLabel)})`, { target: pick.other.uuid, attribute }, { icon: "fa-solid fa-shield" })}`
    + `${chatButton("test-result", "Résultat du Test", {}, { icon: "fa-solid fa-gavel" })}</div>`,
  { speaker: pick.actor, flags: { test: { combatId: combat.id, actorUuid: pick.actor.uuid, targetUuid: pick.other.uuid } } });
  await promptEndTurn(combat, c);
}

export async function doResist(targetUuid, attribute) {
  const actor = fromUuidSync(targetUuid);
  if (!actor) return ui.notifications.warn("Cible introuvable.");
  if (!game.user.isGM && !actor.isOwner) return ui.notifications.warn("Seul le MJ ou le joueur de la cible fait ce jet.");
  await rollAttribute(actor, attribute);
}

/** Résultat d'un Test (MJ ou joueur du testeur) : choix de l'effet. */
export async function doTestResult(message) {
  const choices = [{ action: "none", label: "Échec : aucun effet" },
    ...Object.entries(TEST_EFFECTS).map(([key, e]) => ({ action: key, label: e.label }))];
  let effect;
  try {
    effect = await DialogV2.wait({
      window: { title: "Résultat du Test" },
      content: "<p>Compare les deux jets. Succès : choisis Distrait ou Vulnérable ; relance : la cible est en plus Secouée.</p>",
      buttons: choices, rejectClose: false
    });
  } catch { return; }
  if (!effect || effect === "none") return;
  const done = await request("applyTest", { messageId: message.id, combatId: message.getFlag(MODULE_ID, "test")?.combatId, effect });
  if (done === false) ui.notifications.warn("Effet déjà appliqué, ou action refusée.");
}
