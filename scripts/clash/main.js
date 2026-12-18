/**
 * SWADE Arnok's Vehicle – partie « Clash » (ancien module swade-clash) : scènes de Clash du
 * Science Fiction Companion (Foundry v14, SWADE 6.x).
 *
 * main.js : enregistrement uniquement (réglages, socket, API, hooks).
 * L'API est publiée sous api.clash (game.modules.get(MODULE_ID).api), à côté de la fiche véhicule.
 * Rien ici ne dépend de la partie poursuites, hormis son socket (écritures du MJ).
 *  - rules/         règles pures (testées dans Node)
 *  - integrations/  fiche véhicule (données et actions du véhicule), SWADE Tools (lanceur de dés)
 *  - services/      état (flags du Combat), écritures MJ (socket du module), tours, actions des utilisateurs
 *  - apps/          panneau partagé (ApplicationV2) et son rendu
 */

import { MODULE_ID, VERSION } from "./constants.js";
import { buildApi } from "./api.js";
import { ClashPanel } from "./apps/clash-panel.js";
import { getState } from "./services/state.js";
import { registerSocket, request } from "./services/ops.js";
import { scheduleCheck } from "./services/turn.js";
import { doComplication, doManeuver, doAttack, doResist, doTestResult } from "./services/actions.js";
import { svApi } from "./integrations/swade-vehicle.js";

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "tokenImage", {
    name: "Visuel des Clash Tokens",
    hint: "Image utilisée pour représenter un Clash Token dans le panneau partagé. Le lanceur de dés (SWADE ou SWADE Tools) est celui du réglage « Lanceur de dés » de la fiche véhicule.",
    scope: "world", config: true, type: String, default: "icons/svg/target.svg",
    filePicker: "image",
    onChange: () => ClashPanel.instance?.rendered && ClashPanel.instance.render()
  });
});

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "promptEndTurn", {
    name: "Proposer de passer au tour suivant",
    hint: "Après une action (gain de jetons, attaque, Soutien, Test, action limitée), propose de passer au rang suivant de l'ordre d'action.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

Hooks.once("ready", () => {
  registerSocket();
  // API commune : la fiche véhicule (posée au hook init) reste à la racine, le Clash est sous api.clash.
  const mod = game.modules.get(MODULE_ID);
  mod.api = Object.assign(mod.api ?? {}, { clash: buildApi() });
  if (!svApi()) console.warn(`${MODULE_ID} | API de la fiche véhicule absente : manœuvres et Perte de contrôle indisponibles.`);
  console.log(`${MODULE_ID} | Clash v${VERSION} prêt`);
  if (getState()?.active) ClashPanel.open();
});

/* ---------- Synchronisation du panneau et automatismes de tour ---------- */

const rerender = () => ClashPanel.instance?.rendered && ClashPanel.instance.render();

Hooks.on("updateCombat", (combat, changed) => {
  if (combat === game.combat) ClashPanel.refresh();
  if ("turn" in changed || "round" in changed) scheduleCheck(combat);
});
Hooks.on("updateCombatant", (cbt, changed) => {
  if (cbt.parent === game.combat) ClashPanel.refresh();
  if ("initiative" in changed && cbt.parent?.combatant?.id === cbt.id) scheduleCheck(cbt.parent);
});
Hooks.on("createCombatant", () => ClashPanel.refresh());
Hooks.on("deleteCombatant", () => ClashPanel.refresh());
Hooks.on("deleteCombat", () => {
  if (!ClashPanel.instance?.rendered) return;
  if (game.combat) ClashPanel.instance.render();
  else ClashPanel.instance.close();
});
Hooks.on("updateActor", rerender);
Hooks.on("updateItem", rerender);

/* ---------- Bouton dans le suivi de combat ---------- */

Hooks.on("renderCombatTracker", (app, html) => {
  const el = html instanceof HTMLElement ? html : html?.[0];
  if (!el || el.querySelector(".swc-open")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "swc-open";
  btn.innerHTML = '<i class="fa-solid fa-jet-fighter"></i> Clash';
  btn.addEventListener("click", () => ClashPanel.open());
  const header = el.querySelector(".combat-tracker-header") ?? el.querySelector("header") ?? el;
  header.append(btn);
});

/* ---------- Boutons des cartes de chat ---------- */

Hooks.on("renderChatMessageHTML", (message, html) => {
  for (const btn of html.querySelectorAll("[data-swc-action]")) {
    const action = btn.dataset.swcAction;
    if (btn.dataset.gmOnly && !game.user.isGM) { btn.remove(); continue; }
    const spend = message.getFlag(MODULE_ID, "spend");
    if (action === "refund" && message.getFlag(MODULE_ID, "refunded")) {
      btn.disabled = true; btn.textContent = "Jetons rendus"; continue;
    }
    const test = message.getFlag(MODULE_ID, "test");
    if (action === "resist") {
      const target = fromUuidSync(btn.dataset.target);
      if (!game.user.isGM && !target?.isOwner) { btn.remove(); continue; }
    }
    if (action === "test-result") {
      if (!game.user.isGM && !fromUuidSync(test?.actorUuid)?.isOwner) { btn.remove(); continue; }
      if (message.getFlag(MODULE_ID, "testApplied")) { btn.disabled = true; btn.textContent = "Effet appliqué"; continue; }
    }
    if (action === "bonus-wound") {
      if (!game.user.isGM && !game.actors.get(spend?.pilotId)?.isOwner) { btn.remove(); continue; }
      const applied = message.getFlag(MODULE_ID, "applied");
      if (applied) { btn.disabled = true; if (applied === btn.dataset.target) btn.textContent += " ✓"; continue; }
    }
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (action === "refund") return request("refund", { messageId: message.id, combatId: spend?.combatId });
      if (action === "bonus-wound") return request("bonusWound", { messageId: message.id, combatId: spend?.combatId, targetId: btn.dataset.target });
      if (action === "resist") return doResist(btn.dataset.target, btn.dataset.attribute);
      if (action === "test-result") return doTestResult(message);
      const combat = game.combats.get(btn.dataset.combat);
      const c = combat?.combatants.get(btn.dataset.combatant);
      if (!c) return ui.notifications.warn("Ce véhicule n'est plus dans le combat.");
      if (action === "complication") return doComplication(combat, c);
      if (action === "maneuver") return doManeuver(combat, c);
      if (action === "reaction") {
        const tgt = combat.combatants.get(btn.dataset.target);
        if (tgt) return doAttack(combat, c, tgt, { reaction: true });
      }
    });
  }
});

/* ---------- Tests d'intégration (actifs seulement si le module Quench est installé) ---------- */

import "./quench-batches.js";
