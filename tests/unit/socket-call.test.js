/** Appel du MJ avec réponse (askGM) : trajet joueur → MJ actif → joueur, sur le socket du module. */
import test from "node:test";
import assert from "node:assert/strict";

const CHANNEL = "module.swade-arnoks-vehicle";

/** Faux client : mémorise le gestionnaire du socket et les messages émis. */
function client({ id, isGM }) {
  const c = { sent: [], handler: null };
  globalThis.game = {
    user: { id, isGM },
    users: Object.assign(new Map([["p1", { id: "p1", isGM: false }]]), { activeGM: { isSelf: isGM } }),
    socket: { on: (ch, fn) => { if (ch === CHANNEL) c.handler = fn; }, emit: (ch, msg) => { assert.equal(ch, CHANNEL); c.sent.push(msg); } }
  };
  globalThis.ui = { notifications: { warn() {} } };
  return c;
}

test("askGM : la demande part du joueur, le MJ répond, le joueur reçoit le résultat", async () => {
  const { initSocket, onGM, askGM } = await import("../../scripts/poursuite/services/socket.js");
  const seen = [];
  onGM("op", (payload, user) => { seen.push([payload, user?.id]); return payload.ok; });

  const player = client({ id: "p1", isGM: false });
  initSocket();
  const pending = askGM("op", { ok: "fait" });
  const [call] = player.sent;
  assert.equal(call.type, "call");
  assert.equal(call.userId, "p1");

  const gm = client({ id: "gm", isGM: true });
  initSocket();
  await gm.handler(call);
  assert.deepEqual(seen, [[{ ok: "fait" }, "p1"]], "traité par le MJ, au nom du joueur");
  const [reply] = gm.sent;
  assert.deepEqual({ type: reply.type, id: reply.id, to: reply.to, result: reply.result }, { type: "reply", id: call.id, to: "p1", result: "fait" });

  globalThis.game = player.game ?? globalThis.game;
  client({ id: "p1", isGM: false }); // même identité de joueur : le gestionnaire du premier client reste celui qui attend
  await player.handler({ ...reply, to: "autre" });
  await player.handler(reply);
  assert.equal(await pending, "fait");
});

test("askGM : un client non MJ ne traite pas les appels", async () => {
  const { initSocket, onGM } = await import("../../scripts/poursuite/services/socket.js");
  let ran = false;
  onGM("op2", () => { ran = true; });
  const p = client({ id: "p2", isGM: false });
  initSocket();
  await p.handler({ type: "call", id: "z", name: "op2", payload: {}, userId: "p1" });
  assert.equal(ran, false);
  assert.equal(p.sent.length, 0);
});

test("askGM : MJ actif local = exécution directe ; sans MJ = null et avertissement", async () => {
  const warnings = [];
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m) } };
  const { onGM, askGM } = await import("../../scripts/poursuite/services/socket.js");
  onGM("direct", (p) => p.x * 2);

  globalThis.game = { user: { id: "gm" }, users: { activeGM: { isSelf: true } }, socket: { on() {}, emit() { throw new Error("pas d'émission"); } } };
  assert.equal(await askGM("direct", { x: 4 }), 8);

  globalThis.game = { user: { id: "p1" }, users: { activeGM: null }, socket: { on() {}, emit() { throw new Error("pas d'émission"); } } };
  assert.equal(await askGM("direct", { x: 4 }), null);
  assert.equal(warnings.length, 1);
});

test("askGM : délai dépassé = null", async () => {
  globalThis.ui = { notifications: { warn() {} } };
  const { askGM } = await import("../../scripts/poursuite/services/socket.js");
  globalThis.game = { user: { id: "p1" }, users: { activeGM: { isSelf: false } }, socket: { on() {}, emit() {} } };
  assert.equal(await askGM("silence", {}, { timeout: 10 }), null);
});
