import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const NEW = "swade-arnoks-vehicle";
const notes = [];
let settings;

/** Faux document : flags, update qui fusionne les clés « a.b.c », documents incorporés. */
function doc(id, flags = {}, extra = {}) {
  const d = {
    id, flags: structuredClone(flags), updates: [], ...extra,
    async update(data, options) { d.updates.push({ data, options }); apply(d, data); },
    async updateEmbeddedDocuments(name, list, options) {
      const coll = { ActiveEffect: d.effects, Item: d.items, Token: d.tokens, Combatant: d.combatants }[name];
      for (const up of list) await coll.find((x) => x.id === up._id).update(up, options);
    }
  };
  return d;
}
function apply(d, data) {
  for (const [path, v] of Object.entries(data)) {
    if (path === "_id") continue;
    const keys = path.split(".");
    let o = d;
    for (const k of keys.slice(0, -1)) o = o[k] ??= {};
    o[keys.at(-1)] = structuredClone(v);
  }
}
const world = (docs) => Object.assign(docs, {
  documentClass: { async updateDocuments(list, options) { for (const up of list) await docs.find((x) => x.id === up._id).update(up, options); } }
});

let actor, item, effect, combat, message, clashMessage, synth, token;

beforeEach(() => {
  notes.length = 0;
  settings = new Map([
    [`${NEW}.migrationVersion`, 0],
    ["core.sheetClasses", { Actor: { vehicle: "swade-vehicle.SwadeVehicleSheet" } }]
  ]);
  effect = doc("e1", { "swade-vehicle": { vehicle: "Actor.v1" } });
  item = doc("i1", { "swade-vehicle": { classe: "lourde" } }, { effects: [] });
  actor = doc("v1", { "swade-vehicle": { postes: [{ id: "p1", occupant: "Actor.a" }] }, core: { sheetClass: "swade-vehicle.SwadeVehicleSheet" } },
    { effects: [effect], items: [item] });
  synth = doc("v2", { "swade-vehicle": { postes: ["delta"] }, [NEW]: { postes: ["base"] } }, { effects: [], items: [] });
  token = doc("t1", {}, { actorLink: false, actor: synth });
  combat = doc("c1", { "swade-chase": { chase: { active: true } }, "swade-vehicle": { heavyMetal: true }, "swade-clash": { state: { active: true, rounds: 5 } } }, { combatants: [doc("cb1", {})] });
  message = doc("m1", { "swade-chase": { complication: { kind: "control" } } });
  clashMessage = doc("m2", { "swade-clash": { spend: { kind: "damage" }, refunded: true } });

  globalThis.ui = { notifications: { info: (m) => notes.push(["info", m]), warn: (m) => notes.push(["warn", m]), error: (m) => notes.push(["error", m]) } };
  globalThis.game = {
    users: Object.assign(world([]), { activeGM: { isSelf: true } }),
    modules: new Map([[NEW, { active: true }]]),
    actors: world([actor]),
    items: world([]),
    scenes: [Object.assign(doc("s1"), { tokens: [token] })],
    combats: world([combat]),
    messages: world([message, clashMessage]),
    macros: [{ name: "Ouvrir poursuite", command: 'game.modules.get("swade-chase").api.open()' }, { name: "Autre", command: "1" }],
    settings: {
      register() {},
      get: (ns, k) => settings.get(`${ns}.${k}`),
      async set(ns, k, v) { settings.set(`${ns}.${k}`, v); },
      storage: new Map([["world", [{ key: "swade-vehicle.diceRoller", value: '"swade-tools"' }, { key: "swade-chase.launcher", value: "native" }, { key: "swade-clash.tokenImage", value: '"icons/svg/skull.svg"' }]]])
    }
  };
});

const { migrateLegacyData, migrateClientSettings, MIGRATION_VERSION } = await import("../../scripts/migration/service.js");

test("migration : flags, fiche choisie, réglages et version enregistrée", async () => {
  const res = await migrateLegacyData();
  assert.deepEqual(actor.flags[NEW], { postes: [{ id: "p1", occupant: "Actor.a" }] });
  assert.equal(actor.flags.core.sheetClass, `${NEW}.SwadeVehicleSheet`);
  assert.deepEqual(actor.flags["swade-vehicle"].postes, [{ id: "p1", occupant: "Actor.a" }], "anciens flags conservés");
  assert.deepEqual(effect.flags[NEW], { vehicle: "Actor.v1" });
  assert.deepEqual(item.flags[NEW], { classe: "lourde" });
  assert.deepEqual(synth.flags[NEW], { postes: ["delta"] }, "le delta du jeton non lié l'emporte");
  assert.deepEqual(combat.flags[NEW], { chase: { active: true }, heavyMetal: true, state: { active: true, rounds: 5 } });
  assert.deepEqual(clashMessage.flags[NEW], { spend: { kind: "damage" }, refunded: true });
  assert.equal(settings.get(`${NEW}.tokenImage`), "icons/svg/skull.svg");
  assert.deepEqual(message.flags[NEW], { complication: { kind: "control" } });
  assert.equal(combat.combatants[0].updates.length, 0, "rien à écrire sans ancien flag");
  assert.equal(settings.get(`${NEW}.diceRoller`), "swade-tools");
  assert.equal(settings.get(`${NEW}.launcher`), "native");
  assert.deepEqual(settings.get("core.sheetClasses"), { Actor: { vehicle: `${NEW}.SwadeVehicleSheet` } });
  assert.equal(settings.get(`${NEW}.migrationVersion`), MIGRATION_VERSION);
  assert.deepEqual(res.macros, ["Ouvrir poursuite"]);
  assert.ok(notes.some(([t, m]) => t === "warn" && m.includes("Ouvrir poursuite")));
});

test("migration : écritures marquées swvMigration (journal et équipage les ignorent)", async () => {
  await migrateLegacyData();
  assert.equal(actor.updates[0].options.swvMigration, true);
});

test("migration : chaque écriture reçoit son propre objet d'options (Foundry y écrit parent)", async () => {
  await migrateLegacyData();
  const all = [actor, effect, item, synth, combat, message].flatMap((d) => d.updates.map((u) => u.options));
  assert.ok(all.length > 3);
  assert.equal(new Set(all).size, all.length, "un objet d'options par appel");
  for (const o of all) assert.deepEqual(Object.keys(o).sort(), ["render", "swvMigration"]);
});

test("migration : une seule fois", async () => {
  await migrateLegacyData();
  actor.updates.length = 0;
  assert.equal(await migrateLegacyData(), null);
  assert.equal(actor.updates.length, 0);
});

test("migration : seulement le MJ actif", async () => {
  game.users.activeGM = { isSelf: false };
  assert.equal(await migrateLegacyData(), null);
  assert.equal(actor.flags[NEW], undefined);
});

test("migration : reportée si un ancien module est encore actif", async () => {
  game.modules.set("swade-vehicle", { active: true });
  assert.equal(await migrateLegacyData(), null);
  assert.equal(actor.flags[NEW], undefined);
  assert.equal(settings.get(`${NEW}.migrationVersion`), 0);
  assert.ok(notes.some(([t, m]) => t === "error" && m.includes("swade-vehicle")));
});

test("migration : un réglage déjà défini sous le nouvel identifiant n'est pas écrasé", async () => {
  game.settings.storage.get("world").push({ key: `${NEW}.launcher`, value: '"auto"' });
  settings.set(`${NEW}.launcher`, "auto");
  await migrateLegacyData();
  assert.equal(settings.get(`${NEW}.launcher`), "auto");
});

test("réglage client : autoOpen recopié s'il n'existe pas encore", () => {
  const store = new Map([["swade-chase.autoOpen", "false"], ["swade-clash.promptEndTurn", "false"]]);
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  migrateClientSettings(storage);
  assert.equal(store.get(`${NEW}.autoOpen`), "false");
  assert.equal(store.get(`${NEW}.promptEndTurn`), "false");
  store.set(`${NEW}.autoOpen`, "true");
  migrateClientSettings(storage);
  assert.equal(store.get(`${NEW}.autoOpen`), "true");
});
