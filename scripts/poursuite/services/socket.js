/**
 * Pont vers le MJ actif (sans socketlib) : les écritures d'état et l'application des conséquences
 * s'exécutent sur le client du MJ actif. Les messages « all » sont traités par tous les clients.
 */
import { MODULE_ID } from "../constants.js";

const gmHandlers = new Map();
const allHandlers = new Map();
const CHANNEL = `module.${MODULE_ID}`;
const pending = new Map();
let callId = 0;
const CALL_TIMEOUT = 15000;

export function onGM(name, fn) { gmHandlers.set(name, fn); }
export function onAll(name, fn) { allHandlers.set(name, fn); }

export function initSocket() {
  game.socket.on(CHANNEL, async (msg) => {
    if (!msg?.name && msg?.type !== "reply") return;
    try {
      if (msg.type === "gm") {
        if (!game.users.activeGM?.isSelf) return;
        await gmHandlers.get(msg.name)?.(msg.payload ?? {}, game.users.get(msg.userId));
      } else if (msg.type === "all") {
        await allHandlers.get(msg.name)?.(msg.payload ?? {});
      } else if (msg.type === "call") {
        // Appel avec réponse (askGM) : seul le MJ actif traite, puis renvoie le résultat au demandeur.
        if (!game.users.activeGM?.isSelf) return;
        let result = null;
        try { result = await gmHandlers.get(msg.name)?.(msg.payload ?? {}, game.users.get(msg.userId)); }
        finally { game.socket.emit(CHANNEL, { type: "reply", id: msg.id, to: msg.userId, result: result ?? null }); }
      } else if (msg.type === "reply") {
        if (msg.to === game.user.id) pending.get(msg.id)?.(msg.result);
      }
    } catch (err) {
      console.error(`${MODULE_ID} | socket ${msg.name}`, err);
    }
  });
}

/** Exécute un traitement sur le client du MJ actif. */
export async function asGM(name, payload = {}) {
  if (game.users.activeGM?.isSelf) return gmHandlers.get(name)?.(payload, game.user);
  if (!game.users.activeGM) {
    ui.notifications.warn("Aucun MJ connecté : l'action ne peut pas être enregistrée.");
    return null;
  }
  game.socket.emit(CHANNEL, { type: "gm", name, payload, userId: game.user.id });
  return null;
}

/**
 * Exécute un traitement sur le client du MJ actif et renvoie son résultat (null si aucun MJ, erreur ou délai dépassé).
 */
export function askGM(name, payload = {}, { timeout = CALL_TIMEOUT } = {}) {
  if (game.users.activeGM?.isSelf) return Promise.resolve(gmHandlers.get(name)?.(payload, game.user) ?? null);
  if (!game.users.activeGM) {
    ui.notifications.warn("Aucun MJ connecté : l'action ne peut pas être enregistrée.");
    return Promise.resolve(null);
  }
  const id = `${game.user.id}-${++callId}`;
  return new Promise((resolve) => {
    const done = (result) => { clearTimeout(timer); pending.delete(id); resolve(result ?? null); };
    const timer = setTimeout(() => done(null), timeout);
    pending.set(id, done);
    game.socket.emit(CHANNEL, { type: "call", id, name, payload, userId: game.user.id });
  });
}

/** Diffuse à tous les clients, y compris celui-ci. */
export async function broadcast(name, payload = {}) {
  game.socket.emit(CHANNEL, { type: "all", name, payload });
  return allHandlers.get(name)?.(payload);
}

/** Le demandeur peut-il agir pour ce combattant ? */
/** Le demandeur peut-il voir ce combattant (droit Observateur ou mieux) ? Lecture seule. */
export function canObserve(user, combatant) {
  if (!user || !combatant) return false;
  if (user.isGM) return true;
  return !!combatant.actor?.testUserPermission?.(user, "OBSERVER");
}

export function canControl(user, combatant) {
  if (!user || !combatant) return false;
  if (user.isGM) return true;
  return !!combatant.actor?.testUserPermission?.(user, "OWNER");
}
