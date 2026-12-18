/**
 * Écritures du Clash : toujours exécutées par le MJ actif (socket du module), avec contrôle des droits de l'utilisateur
 * à l'origine de la demande.
 */

import { MODULE_ID, USES, ICONS } from "../constants.js";
import {
  defaultState, normalizeRounds, complicationLoss, spendCheck, tokensForOutcome, TEST_EFFECTS
} from "../rules/clash.js";
import { esc, plural } from "../utils.js";
import {
  getPilot, isPlayerPilot, getWounds, setWounds, replenishShields, applyOutOfControl
} from "../integrations/swade-vehicle.js";
import { askGM, onGM } from "../../poursuite/services/socket.js";
import { getState, saveState, resetState, currentClashRound, getPool, sideOf, vehicleCombatants } from "./state.js";
import { post, chatButton } from "./chat.js";
import { scheduleCheck } from "./turn.js";
import { userControlsCombatant } from "./vehicles.js";

/** Nom du traitement MJ sur le socket du module (le socket est ouvert par la partie poursuites). */
const GM_CHANNEL = "clash.op";

export function registerSocket() {
  onGM(GM_CHANNEL, (payload, user) => gmOp(payload.op, payload.data, user?.id));
}

/**
 * Demande une écriture au MJ.
 * @returns {Promise<boolean|string>} true si faite, false si refusée, "noop" si rien à faire
 */
export async function request(op, data) {
  if (game.user.isGM) return gmOp(op, data, game.user.id);
  if (!game.users.activeGM) {
    ui.notifications.warn("SWADE Clash : aucun MJ connecté, action impossible.");
    return false;
  }
  const result = await askGM(GM_CHANNEL, { op, data });
  if (result === null) ui.notifications.warn("SWADE Clash : le MJ n'a pas répondu, action peut-être non enregistrée.");
  return result ?? false;
}

/** Exécutée côté MJ. Chaque opération vérifie les droits de `userId`. */
export async function gmOp(op, data, userId) {
  const user = game.users.get(userId);
  const combat = game.combats.get(data?.combatId);
  if (!user || !combat) return false;
  const isGM = user.isGM;
  const st = getState(combat) ?? defaultState();
  const c = data.combatantId ? combat.combatants.get(data.combatantId) : null;
  const vehicle = c?.actor ?? null;
  const pilot = getPilot(vehicle);
  const owns = isGM || !!pilot?.testUserPermission(user, "OWNER");
  const round = currentClashRound(combat, st);

  switch (op) {
    case "start": {
      if (!isGM) return false;
      const fresh = {
        ...defaultState(), active: true,
        rounds: normalizeRounds(data.rounds),
        hazardous: !!data.hazardous,
        objectives: String(data.objectives ?? ""),
        sides: data.sides ?? {},
        startRound: Math.max(combat.round, 1)
      };
      await resetState(combat, fresh);
      await post(`<h3>Clash — ${fresh.rounds} rounds</h3>${fresh.objectives ? `<p><strong>Objectifs :</strong> ${esc(fresh.objectives)}</p>` : ""}`);
      scheduleCheck(combat);
      return true;
    }

    case "end": {
      if (!isGM) return false;
      st.active = false; st.ended = true;
      await saveState(combat, st);
      await post(`<h3>Clash terminé</h3>${data.endCombat ? "<p>Le combat est terminé.</p>" : ""}`);
      if (data.endCombat) await combat.delete(); // fin du combat du suivi (déjà confirmée par le MJ)
      return true;
    }

    case "adjust": {
      if (!isGM || !data.pilotId) return false;
      st.pools[data.pilotId] = Math.max(0, getPool(st, data.pilotId) + Number(data.delta || 0));
      await saveState(combat, st);
      return true;
    }

    case "gain": {
      if (!st.active || !c || !owns || !isPlayerPilot(pilot)) return false;
      if (!isGM && st.gained[c.id] === round) return false;
      const n = tokensForOutcome(data.outcome);
      st.gained[c.id] = round;
      st.pools[pilot.id] = getPool(st, pilot.id) + n;
      await saveState(combat, st);
      await post(n
        ? `<p><strong>${esc(pilot.name)}</strong> gagne ${n} Clash ${plural(n, "Token")} (${st.pools[pilot.id]} au total).</p>`
        : `<p><strong>${esc(pilot.name)}</strong> ne gagne aucun Clash Token.</p>`, { speaker: vehicle });
      return true;
    }

    case "complication": {
      if (!c || !owns) return false;
      const comp = st.complications[c.id];
      if (!comp || comp.status !== "pending") return false;
      const outcome = ["success", "raise", "failure", "critfail"].includes(data.outcome) ? data.outcome : "failure";
      comp.status = outcome === "raise" ? "success" : outcome;
      let lost = 0;
      if (comp.status !== "success" && isPlayerPilot(pilot)) {
        lost = complicationLoss(outcome, getPool(st, pilot.id));
        st.pools[pilot.id] = getPool(st, pilot.id) - lost;
      }
      await saveState(combat, st);
      if (comp.status === "success") {
        await post(`<p>Complication surmontée : <strong>${esc(vehicle.name)}</strong> agit normalement.</p>`, { speaker: vehicle });
        return true;
      }
      await post(`<p>Complication ratée${outcome === "critfail" ? " (échec critique)" : ""} : `
        + `${isPlayerPilot(pilot) ? `${esc(pilot.name)} perd ${lost} Clash ${plural(lost, "Token")}, ` : ""}`
        + `Perte de contrôle pour <strong>${esc(vehicle.name)}</strong>.</p>`, { speaker: vehicle });
      if (!(await applyOutOfControl(vehicle))) {
        await post("<p>la fiche véhicule ne fournit pas <code>applyOutOfControl</code> : tire la Perte de contrôle depuis la fiche.</p>", { whisperGM: true });
      }
      return true;
    }

    case "spend": return spend(combat, st, c, vehicle, pilot, { isGM, owns, kind: data.kind });

    case "refund": {
      if (!isGM) return false;
      const msg = game.messages.get(data.messageId);
      const sp = msg?.getFlag(MODULE_ID, "spend");
      if (!sp || msg.getFlag(MODULE_ID, "refunded")) return false;
      const cb = game.combats.get(sp.combatId);
      const s2 = getState(cb);
      if (!cb || !s2) return false;
      s2.pools[sp.pilotId] = getPool(s2, sp.pilotId) + sp.cost;
      await saveState(cb, s2);
      await msg.setFlag(MODULE_ID, "refunded", true);
      return true;
    }

    case "addSupport": {
      // Soutien : pour le compte d'un acteur que l'utilisateur possède (ou le MJ), valeur de la règle uniquement.
      const actor = fromUuidSync(data.actorUuid);
      const value = Number(data.value);
      if (!actor || !data.beneficiaryUuid || ![-2, 1, 2].includes(value)) return false;
      if (!isGM && !actor.testUserPermission(user, "OWNER")) return false;
      st.supports = [...(st.supports ?? []), { beneficiary: data.beneficiaryUuid, from: actor.name, value }];
      await saveState(combat, st);
      return true;
    }

    case "consumeSupport": {
      // Le bénéficiaire (ou le MJ) vient de faire son jet : ses Soutiens sont utilisés.
      const actor = fromUuidSync(data.actorUuid);
      if (!isGM && !actor?.testUserPermission(user, "OWNER")) return false;
      const before = st.supports?.length ?? 0;
      st.supports = (st.supports ?? []).filter((x) => x.beneficiary !== data.actorUuid);
      if (st.supports.length === before) return "noop";
      await saveState(combat, st);
      return true;
    }

    case "clearSupport": {
      if (!isGM) return false;
      st.supports = (st.supports ?? []).filter((x) => x.beneficiary !== data.actorUuid);
      await saveState(combat, st);
      return true;
    }

    case "applyTest": {
      // Effets d'un Test réussi sur la cible : MJ ou propriétaire du testeur, une seule fois.
      const msg = game.messages.get(data.messageId);
      const t = msg?.getFlag(MODULE_ID, "test");
      const effect = TEST_EFFECTS[data.effect];
      if (!t || !effect || msg.getFlag(MODULE_ID, "testApplied")) return false;
      if (!isGM && !fromUuidSync(t.actorUuid)?.testUserPermission(user, "OWNER")) return false;
      const target = fromUuidSync(t.targetUuid);
      if (!target) return false;
      for (const name of effect.statuses) {
        const id = statusIdFor(name);
        if (id) await target.toggleStatusEffect(id, { active: true });
      }
      await msg.setFlag(MODULE_ID, "testApplied", data.effect);
      await post(`<p>Test réussi : <strong>${esc(target.name)}</strong> est ${esc(effect.label)}.</p>`);
      return true;
    }

    case "nextTurn": {
      // Fin du tour : seulement pour le combattant actif, par l'un de ses contrôleurs ou le MJ.
      const cur = combat.combatant;
      if (!cur || cur.id !== data.combatantId) return false;
      if (!isGM && !userControlsCombatant(cur, user)) return false;
      await combat.nextTurn();
      return true;
    }

    case "bonusWound": {
      // Damage : +1 Blessure à la cible de l'attaque, une seule fois par jeton dépensé.
      const msg = game.messages.get(data.messageId);
      const sp = msg?.getFlag(MODULE_ID, "spend");
      if (!sp || sp.kind !== "damage" || msg.getFlag(MODULE_ID, "applied")) return false;
      if (!isGM && !game.actors.get(sp.pilotId)?.testUserPermission(user, "OWNER")) return false;
      const tgt = game.combats.get(sp.combatId)?.combatants.get(data.targetId);
      if (!tgt?.actor) return false;
      const w = getWounds(tgt.actor);
      await setWounds(tgt.actor, (w?.value ?? 0) + 1, "Damage (Clash Token)");
      await msg.setFlag(MODULE_ID, "applied", tgt.id);
      return true;
    }
  }
  return false;
}

/** Identifiant d'état SWADE (distracted, vulnerable, shaken), tel que déclaré dans CONFIG.statusEffects. */
function statusIdFor(name) {
  const ids = (globalThis.CONFIG?.statusEffects ?? []).map((e) => e.id);
  return ids.find((id) => id === name) ?? ids.find((id) => id?.startsWith(name.slice(0, 5))) ?? null;
}

/** Dépense de jetons et effet associé. */
async function spend(combat, st, c, vehicle, pilot, { isGM, owns, kind }) {
  const use = USES[kind];
  if (!st.active || !use || !c || !owns || !isPlayerPilot(pilot)) return false;
  const check = spendCheck(use, { pool: getPool(st, pilot.id), isTurn: combat.combatant?.id === c.id, isGM });
  if (!check.ok) return false;

  // Evade : il faut une Blessure à annuler, sinon le jeton est conservé.
  let wounds = null;
  if (kind === "evade") {
    wounds = getWounds(vehicle);
    if (!(wounds?.value > 0)) {
      await post(`<p><strong>${esc(vehicle.name)}</strong> n'a aucune Blessure à annuler : jeton conservé.</p>`, { speaker: vehicle });
      return "noop";
    }
  }

  st.pools[pilot.id] = getPool(st, pilot.id) - use.cost;
  await saveState(combat, st);

  const buttons = [];
  let effect = esc(use.text);
  if (kind === "evade") {
    await setWounds(vehicle, wounds.value - 1, "Evade (Clash Token)");
    effect = `1 Blessure annulée (${wounds.value - 1} restante${wounds.value - 1 > 1 ? "s" : ""}).`;
  } else if (kind === "shields") {
    if (await replenishShields(vehicle)) effect = "Boucliers rechargés.";
    else {
      effect = "Recharge les boucliers à la main (la fiche véhicule ne fournit pas cette fonction ou le véhicule n'a pas de bouclier).";
    }
  } else if (kind === "damage") {
    const side = sideOf(st, c);
    for (const o of vehicleCombatants(combat).filter((o) => sideOf(st, o) !== side && !o.isDefeated)) {
      buttons.push(chatButton("bonus-wound", `+1 Blessure à ${esc(o.name)}`, { target: o.id }, { icon: ICONS.damage }));
    }
    effect = `${esc(use.text)} Clique sur la cible une fois les dégâts de l'attaque appliqués.`;
  }
  if (use.roll) {
    buttons.push(chatButton("maneuver", `Jet de manœuvre : ${esc(vehicle.name)}`, { combat: combat.id, combatant: c.id }, { icon: ICONS.maneuver }));
  }
  if (kind === "escape" || kind === "intercept") {
    const side = sideOf(st, c);
    for (const o of vehicleCombatants(combat).filter((o) => sideOf(st, o) !== side && !o.isDefeated)) {
      buttons.push(chatButton("maneuver", `Opposition : ${esc(o.name)}`, { combat: combat.id, combatant: o.id }, { icon: ICONS.maneuver }));
    }
  }
  if (use.refund) buttons.push(chatButton("refund", "Échec : rendre les jetons", {}, { gmOnly: true }));

  const left = st.pools[pilot.id];
  const msg = await post(`<h3>${esc(use.label)} <span class="swc-cost">−${use.cost}</span></h3>`
    + `<p><strong>${esc(pilot.name)}</strong> (${esc(vehicle.name)}) : ${effect}</p>`
    + `<p class="swc-muted">Reste ${left} ${plural(left, "jeton")}.</p>`
    + (buttons.length ? `<div class="swc-buttons">${buttons.join("")}</div>` : ""),
  { speaker: vehicle, flags: { spend: { combatId: combat.id, pilotId: pilot.id, cost: use.cost, kind } } });
  return !!msg;
}
