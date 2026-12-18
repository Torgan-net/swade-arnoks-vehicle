/**
 * Rendu HTML du panneau, en fonctions pures : elles ne reçoivent que des données simples (voir
 * ClashPanel._prepareContext) et ne touchent ni à game ni à foundry. Testées dans Node.
 */

import { USES, ICONS } from "../constants.js";
import { cardLabel, isRed, allowsTokenGain } from "../rules/cards.js";
import { spendCheck, complicationPenalty } from "../rules/clash.js";
import { esc, signed, plural } from "../utils.js";

/* ---------- Point d'entrée ---------- */

export function renderPanel(ctx) {
  if (!ctx.hasCombat) return empty("Aucun combat en cours.");
  if (!ctx.active) {
    if (!ctx.isGM) return empty(ctx.ended ? "Le Clash est terminé." : "Aucun Clash en cours.");
    return renderSetup(ctx) + footer(ctx);
  }
  return renderBanner(ctx) + renderFocus(ctx) + renderOrder(ctx) + footer(ctx);
}

const empty = (text) => `<div class="swc-empty"><i class="fa-solid fa-jet-fighter"></i><p>${esc(text)}</p></div>`;

const footer = (ctx) => `<footer class="swc-footer">Jets : ${esc(ctx.roller)} · Clash · swade-arnoks-vehicle v${esc(ctx.version)}</footer>`;

/* ---------- Briques ---------- */

export function cardHTML(k, size = "") {
  if (!k?.dealt) return `<span class="swc-card ${size} none">—</span>`;
  return `<span class="swc-card ${size} ${isRed(k) ? "red" : ""} ${k.joker ? "joker" : ""}">${esc(cardLabel(k))}</span>`;
}

function poolHTML(r, ctx, size) {
  const n = r.pool ?? 0;
  const max = size === "big" ? 10 : 5;
  const coins = n === 0 ? '<span class="swc-zero">0 jeton</span>'
    : n <= max ? Array.from({ length: n }, () => `<img src="${esc(ctx.img)}" alt="">`).join("")
      : `<img src="${esc(ctx.img)}" alt=""><span class="swc-count">×${n}</span>`;
  const adj = ctx.isGM ? `<span class="swc-adj">
      <button type="button" data-action="adjust" data-pilot="${r.pilot.id}" data-delta="-1" data-tooltip="Retirer un jeton">−</button>
      <button type="button" data-action="adjust" data-pilot="${r.pilot.id}" data-delta="1" data-tooltip="Ajouter un jeton">+</button></span>` : "";
  const tip = esc(`Clash Tokens de ${r.pilot.name} (${r.name})`);
  return `<div class="swc-pool ${size}" data-token="${r.tokenId}" data-tooltip="${tip}">
    ${size === "big" ? '<span class="swc-label">Clash Tokens</span>' : ""}<span class="swc-coins">${coins}</span>${adj}</div>`;
}

function spendButton(key, r, ctx, tile) {
  const u = USES[key];
  const check = spendCheck(u, { pool: r.pool, isTurn: r.isTurn, isGM: ctx.isGM });
  const tip = esc(`${u.text}${check.ok ? "" : ` — ${check.reason}`} (${u.cost} ${plural(u.cost, "jeton")}, ${u.limited ? "action limitée" : "action gratuite"})`);
  return `<button type="button" class="swc-btn ${tile ? "tile" : "small"}" data-action="spend" data-kind="${key}" data-combatant="${r.id}"
    ${check.ok ? "" : "disabled"} data-tooltip="${tip}"><i class="${ICONS[key]}"></i><span>${esc(u.label)}</span><span class="swc-costpill">${u.cost}</span></button>`;
}

const maneuverButton = (r, cls = "small") => `<button type="button" class="swc-btn ${cls}" data-action="maneuver" data-combatant="${r.id}" ${r.pilot ? "" : "disabled"}
  data-tooltip="Jet de manœuvre du pilote (opposition, objectif…), avec la Vitesse et le Joker du Clash"><i class="${ICONS.maneuver}"></i> Manœuvre</button>`;

function step(kind, icon, title, text, action = "") {
  return `<div class="swc-step ${kind}"><i class="${icon}"></i><div class="swc-step-body"><strong>${esc(title)}</strong><span>${esc(text)}</span></div>${action ? `<div class="swc-step-action">${action}</div>` : ""}</div>`;
}

const sideBadge = (side) => `<span class="swc-side side-${side}">Camp ${side}</span>`;

const isCharacter = (r) => r.kind === "character";

const supportChip = (r) => (r.support
  ? `<span class="swc-chip ${r.support > 0 ? "good" : "bad"}" ${r.supportUuid ? `data-action="clearSupport" data-uuid="${esc(r.supportUuid)}"` : ""}
      data-tooltip="Soutien en attente, ajouté à son prochain jet${r.supportUuid ? " (MJ : clic pour l'effacer)" : ""}">${signed(r.support)} Soutien</span>`
  : "");

/** Soutien, Test et Fin du tour, pour qui contrôle un acteur de ce combattant. */
function actionsSection(r) {
  if (!r.canAct) return "";
  return `<div class="swc-crew">
    <div class="swc-label">${isCharacter(r) ? "Actions" : "Équipage nommé (Taking Actions)"}</div>
    <div class="swc-crewbtns">
      <button type="button" class="swc-btn" data-action="support" data-combatant="${r.id}" data-tooltip="Aider un allié : +1, ou +2 sur une relance, à son prochain jet"><i class="fa-solid fa-handshake-angle"></i> Soutien</button>
      <button type="button" class="swc-btn" data-action="test" data-combatant="${r.id}" data-tooltip="Tester un ennemi : Distrait ou Vulnérable, et Secoué sur une relance"><i class="fa-solid fa-masks-theater"></i> Test</button>
      <button type="button" class="swc-btn ghost endturn" data-action="endTurn" data-combatant="${r.id}" data-tooltip="Passer au rang suivant de l'ordre d'action"><i class="fa-solid fa-forward-step"></i> Fin du tour</button>
    </div></div>`;
}

/* ---------- Bandeau ---------- */

export function renderBanner(ctx) {
  const r = Math.max(ctx.round, 1);
  const pips = Array.from({ length: ctx.rounds }, (_, i) => `<span class="swc-pip ${i < r ? "on" : ""} ${i === r - 1 ? "now" : ""}"></span>`).join("");
  const gm = ctx.isGM ? `<span class="swc-gmtools">
      <button type="button" class="swc-btn ghost small" data-action="planning" data-tooltip="Jet de Battle avant le Clash : 1 ou 2 jetons pour un allié"><i class="fa-solid fa-chess"></i> Planning</button>
      <button type="button" class="swc-btn ghost small" data-action="end"><i class="fa-solid fa-flag"></i> Terminer</button></span>` : "";
  return `<header class="swc-banner">
    <div class="swc-banner-main">
      <span class="swc-title">Clash</span>
      <span class="swc-roundtxt">Round <strong>${r}</strong> / ${ctx.rounds}</span>
      ${ctx.hazardous ? '<span class="swc-tag"><i class="fa-solid fa-triangle-exclamation"></i> Hazardous</span>' : ""}
      ${gm}
    </div>
    <div class="swc-pips">${pips}</div>
    ${ctx.objectives ? `<div class="swc-objectives"><i class="fa-solid fa-bullseye"></i> ${esc(ctx.objectives)}</div>` : ""}
  </header>`;
}

/* ---------- Tour en cours ---------- */

export function renderFocus(ctx) {
  const r = ctx.current;
  if (!r) return '<section class="swc-focus empty"><p>Ce n\'est le tour de personne. Avance le suivi de combat.</p></section>';
  if (isCharacter(r)) return renderCharacterFocus(r);
  const malus = complicationPenalty(ctx.hazardous);
  const steps = [];

  if (r.complication === "pending") {
    steps.push(step("warn", "fa-solid fa-triangle-exclamation", "Complication (trèfle)",
      `Avant d'agir, le pilote réussit un jet de manœuvre à ${signed(malus)}. Échec : −1 Clash Token (−2 sur un échec critique) et Perte de contrôle.`,
      r.control ? `<button type="button" class="swc-btn danger" data-action="complication" data-combatant="${r.id}"><i class="${ICONS.maneuver}"></i> Jet de Complication (${signed(malus)})</button>`
        : '<span class="swc-wait">En attente du pilote</span>'));
  } else if (r.complication) {
    const ok = r.complication === "success";
    steps.push(step(ok ? "ok" : "bad", ok ? "fa-solid fa-check" : "fa-solid fa-xmark",
      ok ? "Complication surmontée" : "Complication ratée", ok ? "Le véhicule agit normalement." : "Perte de contrôle appliquée."));
  }

  if (!r.pj) {
    steps.push(step("info", "fa-solid fa-robot", "Véhicule PNJ",
      "Il agit normalement (manœuvre, attaques) ; il ne gagne pas de Clash Tokens.", r.control ? maneuverButton(r) : ""));
  } else if (allowsTokenGain(r.card)) {
    const why = r.card.joker ? "Joker" : r.card.suit === 3 ? "Cœur" : "Carreau";
    steps.push(step(r.gained ? "ok" : "go", "fa-solid fa-coins", `${why} : gagner des Clash Tokens`,
      r.gained ? "Tentative déjà faite ce round." : "Action limitée : jet de manœuvre. Succès = 1 jeton, relance = 2.",
      r.control && r.canGain ? `<button type="button" class="swc-btn primary" data-action="gain" data-combatant="${r.id}"><i class="${ICONS.gain}"></i> Gagner des jetons</button>` : ""));
  } else if (r.complication !== "pending") {
    steps.push(step("info", "fa-solid fa-circle-info", "Pas de gain de jetons", "Seuls un Joker, un Cœur ou un Carreau permettent d'en gagner.", r.control ? maneuverButton(r) : ""));
  }

  const limited = r.pj && r.control
    ? `<div class="swc-limited"><div class="swc-label">Actions limitées (dépense de jetons)</div><div class="swc-grid">${
      ["escape", "intercept", "objective", "shields"].map((k) => spendButton(k, r, ctx, true)).join("")}</div></div>` : "";

  return `<section class="swc-focus side-${r.side}" data-token="${r.tokenId}">
    <div class="swc-focus-head">
      <img class="swc-focus-token" src="${esc(r.img)}" alt="" data-action="focus" data-combatant="${r.id}" data-tooltip="Centrer la vue">
      ${cardHTML(r.card, "big")}
      <div class="swc-focus-names">
        <div class="swc-kicker">Au tour de</div>
        <div class="swc-vname">${esc(r.name)}</div>
        <div class="swc-pname"><i class="fa-solid fa-user-astronaut"></i> ${r.pilot ? esc(r.pilot.name) : "<em>sans pilote</em>"} ${sideBadge(r.side)}</div>
      </div>
    </div>
    ${r.pj ? `<div class="swc-focus-pool">${poolHTML(r, ctx, "big")}</div>` : ""}
    <div class="swc-steps">${steps.join("")}</div>
    ${renderTargets(r)}
    ${limited}
    ${actionsSection(r)}
  </section>`;
}

/** Tour d'un personnage hors véhicule : ses actions habituelles (Taking Actions). */
function renderCharacterFocus(r) {
  return `<section class="swc-focus side-${r.side}" data-token="${r.tokenId}">
    <div class="swc-focus-head">
      <img class="swc-focus-token" src="${esc(r.img)}" alt="" data-action="focus" data-combatant="${r.id}" data-tooltip="Centrer la vue">
      ${cardHTML(r.card, "big")}
      <div class="swc-focus-names">
        <div class="swc-kicker">Au tour de</div>
        <div class="swc-vname">${esc(r.name)} ${supportChip(r)}</div>
        <div class="swc-pname"><i class="fa-solid fa-person"></i> Personnage ${sideBadge(r.side)}</div>
      </div>
    </div>
    <div class="swc-steps">${step("info", "fa-solid fa-person-running", "Personnage hors véhicule",
      "Il agit normalement : soutenir un allié, tester un ennemi, ou ses autres actions depuis sa fiche (tir personnel…). Il ne gagne pas de Clash Tokens.")}</div>
    ${actionsSection(r)}
  </section>`;
}

/** Portée et malus contre chaque véhicule adverse, avec bouton d'attaque. */
export function renderTargets(r) {
  if (!r.foes?.length) return "";
  const lines = r.foes.map((o) => {
    const a = o.attack;
    const chips = [
      `<span class="swc-chip ${a.better ? "good" : "bad"}"><i class="fa-solid fa-ruler-horizontal"></i> ${a.better ? "Courte ou Moyenne" : "Longue"}</span>`,
      ...a.mods.map((m) => `<span class="swc-chip bad">${signed(m.value)} ${esc(m.label)}</span>`),
      a.joker ? `<span class="swc-chip good">${signed(a.joker)} Joker</span>` : "",
      a.fixedAllowed ? "" : '<span class="swc-chip bad"><i class="fa-solid fa-ban"></i> Armes fixes</span>',
      a.reactionAtShort ? '<span class="swc-chip info" data-tooltip="Si tu tires à Courte portée, la cible peut riposter (Tir de réaction) après ton attaque."><i class="fa-solid fa-reply"></i> Réaction à Courte</span>' : ""
    ].join("");
    return `<li data-token="${o.tokenId}">
      ${cardHTML(o.card)}
      <img src="${esc(o.img)}" alt="">
      <div class="swc-names"><div class="swc-vname">${esc(o.name)}</div><div class="swc-chips">${chips}</div></div>
      <span class="swc-total ${a.total ? "bad" : ""}" data-tooltip="Malus du Clash au jet d'attaque (hors portée et autres modificateurs)">${signed(a.total)}</span>
      ${r.canAttack ? `<button type="button" class="swc-btn primary small" data-action="attack" data-combatant="${r.id}" data-target="${o.id}"><i class="fa-solid fa-crosshairs"></i> Attaquer</button>` : ""}
    </li>`;
  }).join("");
  return `<div class="swc-attack"><div class="swc-label">Tirer sur… (portée et malus du Clash)</div><ul class="swc-targets">${lines}</ul></div>`;
}

/* ---------- Ordre d'initiative ---------- */

export function renderOrder(ctx) {
  const rows = ctx.rows.map((r) => {
    const tools = r.control && !isCharacter(r) ? `<div class="swc-free">
        ${r.pj ? ["damage", "evade"].map((k) => spendButton(k, r, ctx, false)).join("") : ""}
        ${maneuverButton(r)}</div>` : "";
    const who = isCharacter(r) ? "personnage" : r.pilot ? esc(r.pilot.name) : "<em>sans pilote</em>";
    const badgeRight = r.pj ? poolHTML(r, ctx, "small") : `<span class="swc-npc">${isCharacter(r) ? "Perso" : "PNJ"}</span>`;
    const badge = r.complication === "pending" ? '<span class="swc-mini warn" data-tooltip="Complication en attente"><i class="fa-solid fa-triangle-exclamation"></i></span>' : "";
    return `<li class="swc-row ${r.isTurn ? "turn" : ""} side-${r.side} ${r.defeated ? "defeated" : ""}" data-token="${r.tokenId}">
      ${cardHTML(r.card)}
      <img class="swc-token" src="${esc(r.img)}" alt="" data-action="focus" data-combatant="${r.id}" data-tooltip="Centrer la vue">
      <div class="swc-names">
        <div class="swc-vname">${esc(r.name)} ${badge} ${supportChip(r)}</div>
        <div class="swc-pname">${who} · ${sideBadge(r.side)}</div>
      </div>
      <div class="swc-right">${badgeRight}${tools}</div>
    </li>`;
  }).join("");
  return `<section class="swc-order"><div class="swc-label">Ordre d'initiative</div><ol class="swc-rows">${rows}</ol>
    <p class="swc-help"><i class="fa-solid fa-circle-info"></i> Damage et Evade sont des actions gratuites, utilisables à tout moment par le pilote.</p></section>`;
}

/* ---------- Mise en place ---------- */

export function renderSetup(ctx) {
  const rows = ctx.rows.map((r) => `<li class="swc-setup-row">
      <img src="${esc(r.img)}" alt="">
      <div class="swc-names"><div class="swc-vname">${esc(r.name)}</div>
        <div class="swc-pname">${isCharacter(r) ? "personnage hors véhicule"
          : r.pilot ? `${esc(r.pilot.name)}${r.pj ? "" : " (PNJ)"}` : '<span class="swc-warn">sans pilote : assigne-le dans la fiche</span>'}</div></div>
      <select name="side" data-combatant="${r.id}">
        <option value="A" ${r.side === "A" ? "selected" : ""}>Camp A</option>
        <option value="B" ${r.side === "B" ? "selected" : ""}>Camp B</option>
      </select></li>`).join("");
  const ready = rows && ctx.started;
  return `<form class="swc-setup">
    <header class="swc-banner"><div class="swc-banner-main"><span class="swc-title">Nouveau Clash</span></div></header>
    <ol class="swc-howto">
      <li>Ajoute les véhicules (et les personnages hors véhicule) au suivi de combat, puis lance le combat.</li>
      <li>Choisis la durée, les objectifs et le camp de chaque véhicule.</li>
      <li>Démarre : le panneau s'ouvre chez tous les joueurs.</li>
    </ol>
    <div class="swc-field"><span class="swc-label">Durée</span>
      <div class="swc-seg">
        <label><input type="radio" name="rounds" value="5" checked><span>5 rounds<small>raid, poursuite courte</small></span></label>
        <label><input type="radio" name="rounds" value="10"><span>10 rounds<small>bataille, duel, patrouille</small></span></label>
      </div></div>
    <label class="swc-check"><input type="checkbox" name="hazardous"> Environnement dangereux <small>(Complications à −4 au lieu de −2)</small></label>
    <label class="swc-field"><span class="swc-label">Objectifs</span><textarea name="objectives" rows="2" placeholder="Ex. : détruire le cargo avant qu'il n'atteigne le portail"></textarea></label>
    <div class="swc-field"><span class="swc-label">Véhicules engagés</span>
      ${rows ? `<ul class="swc-setup-list">${rows}</ul>` : '<p class="swc-warn">Aucun véhicule dans le suivi de combat.</p>'}</div>
    ${ctx.started ? "" : '<p class="swc-warn"><i class="fa-solid fa-triangle-exclamation"></i> Lance le combat avant de démarrer le Clash.</p>'}
    <button type="button" class="swc-btn primary wide" data-action="start" ${ready ? "" : "disabled"}><i class="fa-solid fa-play"></i> Démarrer le Clash</button>
  </form>`;
}
