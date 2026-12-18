import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { MODULE_ID, VERSION } from "../../scripts/constants.js";

const root = new URL("../../", import.meta.url);
const m = JSON.parse(readFileSync(new URL("module.json", root), "utf8"));
const REPO = "https://github.com/Torgan-net/swade-arnoks-vehicle";

test("manifeste : identifiant et version identiques au code", () => {
  assert.equal(m.id, MODULE_ID);
  assert.equal(m.version, VERSION);
});

test("manifeste : liens de mise à jour Foundry cohérents avec la version", () => {
  assert.equal(m.url, REPO);
  assert.equal(m.bugs, `${REPO}/issues`);
  assert.equal(m.manifest, `${REPO}/releases/latest/download/module.json`);
  assert.equal(m.download, `${REPO}/releases/download/v${m.version}/module.zip`);
});

test("manifeste : fichiers déclarés présents", () => {
  for (const f of [...m.esmodules, ...m.styles, ...m.languages.map((l) => l.path)]) {
    assert.ok(existsSync(new URL(f, root)), f);
  }
});

test("manifeste : anciens modules déclarés en conflit", () => {
  assert.deepEqual(m.relationships.conflicts.map((c) => c.id).sort(), ["swade-chase", "swade-clash", "swade-vehicle"]);
});
