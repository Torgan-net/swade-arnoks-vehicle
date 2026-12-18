/**
 * Faux objets Foundry pour tester les services dans Node (niveau 1 bis).
 * installStubs() pose game, foundry, ui, Hooks, CONST, ChatMessage, socketlib sur globalThis
 * et renvoie de quoi inspecter ce qui a été écrit.
 */

class Collection extends Map {
  filter(fn) { return [...this.values()].filter(fn); }
  find(fn) { return [...this.values()].find(fn); }
  map(fn) { return [...this.values()].map(fn); }
  some(fn) { return [...this.values()].some(fn); }
}

/** Document minimal avec flags. */
export class FakeDoc {
  constructor(data = {}) {
    Object.assign(this, data);
    this.flags ??= {};
    this.updates = [];
  }
  getFlag(scope, key) { return structuredClone(this.flags?.[scope]?.[key]); }
  async setFlag(scope, key, value) {
    this.flags[scope] ??= {};
    const prev = this.flags[scope][key];
    // setFlag fusionne les objets, comme Foundry
    this.flags[scope][key] = prev && typeof prev === "object" && typeof value === "object"
      ? deepMerge(structuredClone(prev), structuredClone(value)) : structuredClone(value);
  }
  async unsetFlag(scope, key) { if (this.flags[scope]) delete this.flags[scope][key]; }
  async update(data) { this.updates.push(data); return this; }
  async delete() { this.deleted = true; return this; }
  testUserPermission(user) { return user.isGM || (this.owners ?? []).includes(user.id); }
}

function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b)) {
    a[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? deepMerge(a[k], v) : v;
  }
  return a;
}

export function makeActor({ id, name, type = "character", owners = [], skills = [], system = {} }) {
  const items = new Collection(skills.map((s) => [s.id, { type: "skill", ...s }]));
  const actor = new FakeDoc({ id, name, type, owners, system, items, rolls: [] });
  actor.rollSkill = async (skillId, opts) => { actor.rolls.push({ skillId, opts }); return { total: 6, successes: 1 }; };
  actor.makeUnskilledAttempt = async (opts) => { actor.rolls.push({ unskilled: true, opts }); return { total: 2, successes: 0 }; };
  return actor;
}

export function makeCombatant({ id, actor, initiative, card = {}, disposition = 1 }) {
  return {
    id, actor, name: actor.name, tokenId: `tok-${id}`, initiative, isDefeated: false,
    system: card, token: { disposition, texture: { src: `${id}.png` } }
  };
}

export function makeCombat({ id = "combat1", combatants = [], round = 1, turnId = null }) {
  const combat = new FakeDoc({ id, round, started: true, combatants: new Collection(combatants.map((c) => [c.id, c])) });
  for (const c of combatants) c.parent = combat;
  Object.defineProperty(combat, "combatant", { get: () => combat.combatants.get(combat.turnId) ?? null, configurable: true });
  combat.turnId = turnId;
  return combat;
}

/**
 * @param {{ user?: object, users?: object[], actors?: object[], combats?: object[], svApi?: object|null,
 *   settings?: object, modules?: object, swadetools?: object|null }} opts
 */
export function installStubs(opts = {}) {
  const log = { chat: [], notifications: [], hooks: {}, once: [] };
  const user = opts.user ?? { id: "gm", isGM: true, name: "MJ" };
  const users = new Collection([user, ...(opts.users ?? [])].map((u) => [u.id, u]));
  const actors = new Collection((opts.actors ?? []).map((a) => [a.id, a]));
  const combats = new Collection((opts.combats ?? []).map((c) => [c.id, c]));
  const messages = new Collection();
  const settings = { "swade-arnoks-vehicle.tokenImage": "token.svg", ...(opts.settings ?? {}) };
  const modules = new Map(Object.entries({
    "swade-arnoks-vehicle": { active: true, api: opts.svApi ?? null },
    ...(opts.modules ?? {})
  }));

  globalThis.game = {
    user, users, actors, combats, messages, modules,
    combat: opts.combats?.[0] ?? null,
    settings: {
      get: (scope, key) => {
        const k = `${scope}.${key}`;
        if (!(k in settings)) throw new Error(`setting ${k} absent`);
        return settings[k];
      },
      register: (scope, key, cfg) => { settings[`${scope}.${key}`] = cfg.default; }
    },
    swade: opts.swade ?? {},
    swadetools: opts.swadetools ?? undefined
  };
  users.activeGM = user.isGM ? { ...user, isSelf: true } : (opts.users ?? []).find((u) => u.isGM) ?? null;

  globalThis.Hooks = {
    on: (name, fn) => { (log.hooks[name] ??= []).push(fn); },
    once: (name, fn) => { log.once.push({ name, fn }); (log.hooks[name] ??= []).push(fn); },
    callAll: (name, ...args) => { for (const fn of log.hooks[name] ?? []) fn(...args); }
  };
  globalThis.ui = { notifications: {
    warn: (m) => log.notifications.push(["warn", m]),
    error: (m) => log.notifications.push(["error", m]),
    info: (m) => log.notifications.push(["info", m])
  } };
  globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, NEUTRAL: 0, HOSTILE: -1 } };
  globalThis.fromUuidSync = (uuid) => actors.find((a) => a.uuid === uuid || a.id === uuid) ?? null;

  let msgId = 0;
  globalThis.ChatMessage = {
    create: async (data) => {
      const m = new FakeDoc({ id: `msg${++msgId}`, ...data });
      messages.set(m.id, m);
      log.chat.push(m);
      return m;
    },
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name ?? "MJ" }),
    getWhisperRecipients: () => [user]
  };

  class ApplicationV2 {
    static DEFAULT_OPTIONS = {};
    render() { this.rendered = true; return this; }
  }
  const DialogV2 = {
    wait: async (cfg) => (opts.dialogAnswer ? opts.dialogAnswer(cfg) : null),
    confirm: async () => true
  };
  globalThis.foundry = {
    applications: { api: { ApplicationV2, DialogV2 } },
    utils: { mergeObject: (a, b, { inplace = true } = {}) => deepMerge(inplace ? a : structuredClone(a), structuredClone(b)) }
  };
  globalThis.document ??= undefined;
  return log;
}
