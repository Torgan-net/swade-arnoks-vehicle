/**
 * Panneau partagé du Clash (ApplicationV2). Il prépare des données simples, le rendu est fait par
 * apps/views.js, et les clics sont délégués à services/actions.js.
 */

import { MODULE_ID, VERSION, USES } from "../constants.js";
import { cardInfo, allowsTokenGain } from "../rules/cards.js";
import { supportTotal } from "../rules/clash.js";
import { getPilot, isPlayerPilot } from "../integrations/swade-vehicle.js";
import { rollerLabel } from "../integrations/swade-tools.js";
import { getState, currentClashRound, clashCombatants, isVehicleCombatant, sideOf, getPool } from "../services/state.js";
import { canControl, canAct, attackFor, usableWeapons } from "../services/vehicles.js";
import {
  doComplication, doGain, doManeuver, doSpend, doAttack, doPlanning, doSupport, doTest, doEndTurn
} from "../services/actions.js";
import { request } from "../services/ops.js";
import { renderPanel } from "./views.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;

export class ClashPanel extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "swade-clash-panel",
    classes: ["swade-clash"],
    window: { title: "Clash", icon: "fa-solid fa-jet-fighter", resizable: true },
    position: { width: 540, height: "auto" },
    actions: {
      start: ClashPanel.#onStart,
      end: ClashPanel.#onEnd,
      adjust: ClashPanel.#onAdjust,
      gain: ClashPanel.#withCombatant(doGain),
      complication: ClashPanel.#withCombatant(doComplication),
      maneuver: ClashPanel.#withCombatant(doManeuver),
      spend: ClashPanel.#onSpend,
      attack: ClashPanel.#onAttack,
      planning: ClashPanel.#onPlanning,
      support: ClashPanel.#withCombatant(doSupport),
      test: ClashPanel.#withCombatant(doTest),
      endTurn: ClashPanel.#withCombatant(doEndTurn),
      clearSupport: ClashPanel.#onClearSupport,
      focus: ClashPanel.#onFocus
    }
  };

  static instance = null;

  static open() {
    this.instance ??= new ClashPanel();
    return this.instance.render({ force: true });
  }

  /** Redessine si ouvert ; ouvre chez tout le monde quand un Clash est actif. */
  static refresh() {
    if (getState()?.active && !this.instance?.rendered) return this.open();
    if (this.instance?.rendered) this.instance.render();
  }

  /** Données simples pour les vues. */
  async _prepareContext() {
    const combat = game.combat;
    const st = getState(combat);
    const round = st ? currentClashRound(combat, st) : 0;
    const byId = new Map();
    const supportFor = (actor) => supportTotal((st?.supports ?? []).filter((x) => x.beneficiary === actor?.uuid));
    const rows = clashCombatants(combat).map((c) => {
      const vehicle = isVehicleCombatant(c);
      const pilot = vehicle ? getPilot(c.actor) : null;
      const pj = vehicle && isPlayerPilot(pilot);
      const supported = vehicle ? pilot : c.actor;
      const support = supportFor(supported);
      const card = cardInfo(c);
      const isTurn = combat?.combatant?.id === c.id;
      const control = canControl(c);
      const comp = st?.complications?.[c.id];
      const gained = st?.gained?.[c.id] === round;
      const row = {
        id: c.id, tokenId: c.tokenId, name: c.name, kind: vehicle ? "vehicle" : "character",
        canAct: canAct(c), support, supportUuid: support && game.user.isGM ? supported?.uuid : null,
        img: c.token?.texture?.src ?? c.img ?? c.actor?.img,
        side: sideOf(st, c), isTurn, control, defeated: !!c.isDefeated,
        pilot: pilot ? { id: pilot.id, name: pilot.name } : null, pj,
        pool: pj ? getPool(st, pilot.id) : null,
        card,
        complication: vehicle && comp?.round === round ? comp.status : null,
        gained,
        canGain: !!st?.active && pj && control && allowsTokenGain(card) && (game.user.isGM || (isTurn && !gained))
      };
      byId.set(c.id, { row, c });
      return row;
    }).sort((a, b) => (b.card.initiative ?? -1) - (a.card.initiative ?? -1));

    let current = rows.find((r) => r.isTurn) ?? null;
    if (current && st?.active && current.kind === "vehicle") {
      const att = byId.get(current.id).c;
      current = {
        ...current,
        foes: rows.filter((o) => o.kind === "vehicle" && o.side !== current.side && !o.defeated)
          .map((o) => ({ ...o, attack: attackFor(att, byId.get(o.id).c) })),
        canAttack: usableWeapons(att.actor).some((w) => w.canFire && w.shooter)
      };
    }

    return {
      hasCombat: !!combat, active: !!st?.active, ended: !!st?.ended, started: !!combat?.started,
      isGM: game.user.isGM, img: game.settings.get(MODULE_ID, "tokenImage"),
      round, rounds: st?.rounds ?? 5, hazardous: !!st?.hazardous, objectives: st?.objectives ?? "",
      rows, current, roller: rollerLabel(), version: VERSION
    };
  }

  async _renderHTML(ctx) {
    return renderPanel(ctx);
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  _onRender() {
    // Survol d'une ligne ou d'un pool : met en évidence le jeton du véhicule, comme le suivi de combat.
    for (const node of this.element.querySelectorAll("[data-token]")) {
      node.addEventListener("mouseenter", (ev) => hoverToken(node.dataset.token, ev, true));
      node.addEventListener("mouseleave", (ev) => hoverToken(node.dataset.token, ev, false));
    }
  }

  /* ---------- Actions ---------- */

  static #withCombatant(fn) {
    return async function (event, target) {
      const combat = game.combat;
      const c = combat?.combatants.get(target.dataset.combatant);
      if (c) await fn(combat, c);
    };
  }

  static async #onStart() {
    const combat = game.combat;
    if (!combat?.started) return ui.notifications.warn("Lance le combat d'abord.");
    const el = this.element;
    const sides = {};
    for (const s of el.querySelectorAll('select[name="side"]')) sides[s.dataset.combatant] = s.value;
    await request("start", {
      combatId: combat.id,
      rounds: el.querySelector('input[name="rounds"]:checked')?.value ?? "5",
      hazardous: !!el.querySelector('input[name="hazardous"]')?.checked,
      objectives: el.querySelector('textarea[name="objectives"]')?.value ?? "",
      sides
    });
  }

  static async #onEnd() {
    let choice;
    try {
      choice = await DialogV2.wait({
        window: { title: "Terminer le Clash" },
        content: `<p>Mettre fin au Clash maintenant ?</p>
          <label class="swc-check"><input type="checkbox" name="endCombat" checked> Terminer aussi le combat du suivi</label>`,
        buttons: [
          { action: "end", label: "Terminer", icon: "fa-solid fa-flag", default: true,
            callback: (e, b) => ({ endCombat: !!b.form.elements.endCombat?.checked }) },
          { action: "cancel", label: "Annuler" }
        ],
        rejectClose: false
      });
    } catch { return; }
    if (choice?.endCombat === undefined) return;
    await request("end", { combatId: game.combat.id, endCombat: choice.endCombat });
  }

  static async #onAdjust(event, target) {
    await request("adjust", { combatId: game.combat.id, pilotId: target.dataset.pilot, delta: Number(target.dataset.delta) });
  }

  static async #onSpend(event, target) {
    const combat = game.combat;
    const c = combat?.combatants.get(target.dataset.combatant);
    const use = USES[target.dataset.kind];
    if (c && use) await doSpend(combat, c, target.dataset.kind, use);
  }

  static async #onAttack(event, target) {
    const combat = game.combat;
    const att = combat?.combatants.get(target.dataset.combatant);
    const tgt = combat?.combatants.get(target.dataset.target);
    if (att && tgt) await doAttack(combat, att, tgt);
  }

  static async #onClearSupport(event, target) {
    if (game.user.isGM && target.dataset.uuid) await request("clearSupport", { combatId: game.combat.id, actorUuid: target.dataset.uuid });
  }

  static async #onPlanning() {
    if (game.combat) await doPlanning(game.combat);
  }

  static async #onFocus(event, target) {
    const t = game.combat?.combatants.get(target.dataset.combatant)?.token?.object;
    if (!t) return;
    if (t.isOwner) t.control({ releaseOthers: true });
    canvas.animatePan({ x: t.center.x, y: t.center.y, duration: 250 });
  }
}

function hoverToken(tokenId, event, on) {
  const t = canvas?.tokens?.get(tokenId);
  if (!t?.visible) return;
  try {
    if (on) t._onHoverIn(event, { hoverOutOthers: true });
    else t._onHoverOut(event);
  } catch { /* méthodes internes de Foundry indisponibles : sans effet */ }
}
