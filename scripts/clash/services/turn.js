/**
 * Automatismes de tour, exécutés par un seul client : le MJ actif.
 * - fin du Clash après le dernier round ;
 * - Complication quand c'est le tour d'un véhicule dont la carte est un trèfle (PJ ou PNJ).
 */

import { isClub, cardInfo, cardLabel } from "../rules/cards.js";
import { isOver, complicationPenalty } from "../rules/clash.js";
import { esc, signed } from "../utils.js";
import { ICONS } from "../constants.js";
import { getPilot } from "../integrations/swade-vehicle.js";
import { getState, saveState, currentClashRound } from "./state.js";
import { post, chatButton } from "./chat.js";

let timer = null;

/** Les cartes sont redistribuées juste après le changement de round : on attend que tout soit posé. */
export function scheduleCheck(combat, delay = 400) {
  if (!game.users.activeGM?.isSelf || !combat) return;
  clearTimeout(timer);
  timer = setTimeout(() => checkTurn(combat).catch((e) => console.error("swade-arnoks-vehicle | clash |", e)), delay);
}

export async function checkTurn(combat) {
  const st = getState(combat);
  if (!st?.active) return;
  const round = currentClashRound(combat, st);
  if (isOver(round, st.rounds)) {
    st.active = false; st.ended = true;
    await saveState(combat, st);
    await post(`<h3>Clash terminé</h3><p>Les ${st.rounds} rounds sont écoulés.</p>`);
    // Fin du combat du suivi, après confirmation du MJ (suppression irréversible).
    const endCombat = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Clash terminé" },
      content: `<p>Les ${st.rounds} rounds du Clash sont écoulés. Terminer aussi le combat du suivi ?</p>`,
      yes: { label: "Terminer le combat", icon: "fa-solid fa-flag-checkered" },
      no: { label: "Garder le combat", icon: "fa-solid fa-hand" },
      rejectClose: false
    });
    if (endCombat) await combat.delete();
    return;
  }
  const c = combat.combatant;
  if (!c || c.actor?.type !== "vehicle") return;
  const k = cardInfo(c);
  if (!isClub(k) || st.complications[c.id]?.round === round) return;

  st.complications[c.id] = { round, status: "pending" };
  await saveState(combat, st);
  const malus = complicationPenalty(st.hazardous);
  const pilot = getPilot(c.actor);
  await post(`<h3>Complication — ${esc(c.actor.name)} ${esc(cardLabel(k))}</h3>`
    + `<p>${pilot ? `<strong>${esc(pilot.name)}</strong>` : "Le pilote"} doit d'abord réussir un jet de manœuvre à ${signed(malus)} (action gratuite). `
    + "En cas d'échec : perte de 1 Clash Token (2 sur un échec critique) et jet de Perte de contrôle.</p>"
    + "<p class=\"swc-muted\">Le pilote peut se mettre en attente, mais doit agir avant la fin du round.</p>"
    + `<div class="swc-buttons">${chatButton("complication", `Jet de manœuvre (${signed(malus)})`, { combat: combat.id, combatant: c.id }, { icon: ICONS.maneuver })}</div>`,
  { speaker: c.actor });
}
