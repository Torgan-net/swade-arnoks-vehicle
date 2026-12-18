import test from "node:test";
import assert from "node:assert/strict";
import {
  mergedFlags, flagUpdate, migrateSheetClass, migrateSheetClasses, readSettingValue, SETTING_KEYS
} from "../../scripts/migration/rules.js";

const NEW = "swade-arnoks-vehicle";
const OLD = ["swade-vehicle", "swade-chase", "swade-clash"];

test("flags : rien à reprendre sans ancien espace de noms", () => {
  assert.equal(mergedFlags({ core: { x: 1 } }, OLD, NEW), null);
  assert.equal(mergedFlags(undefined, OLD, NEW), null);
  assert.equal(flagUpdate({ [NEW]: { postes: [] } }, OLD, NEW), null);
});

test("flags : swade-vehicle et swade-chase réunis sous le nouvel identifiant", () => {
  const flags = {
    "swade-vehicle": { postes: [{ id: "p1", occupant: "Actor.a" }], journal: [{ t: 1, text: "x" }] },
    "swade-chase": { chase: { active: true }, units: { c1: { status: "in" } } }
  };
  assert.deepEqual(mergedFlags(flags, OLD, NEW), {
    postes: [{ id: "p1", occupant: "Actor.a" }], journal: [{ t: 1, text: "x" }],
    chase: { active: true }, units: { c1: { status: "in" } }
  });
});

test("flags : l'état du Clash (swade-clash) est repris avec les autres", () => {
  const flags = { "swade-clash": { state: { active: true, pools: { a1: 2 } } }, "swade-chase": { chase: { active: false } } };
  assert.deepEqual(mergedFlags(flags, OLD, NEW), { state: { active: true, pools: { a1: 2 } }, chase: { active: false } });
});

test("flags : l\'ancienne valeur l'emporte (acteur de jeton non lié dont le delta surcharge la base)", () => {
  const flags = { "swade-vehicle": { postes: ["delta"], crits: { handling: 1 } }, [NEW]: { postes: ["base"], power: 2 } };
  assert.deepEqual(mergedFlags(flags, OLD, NEW), { postes: ["delta"], crits: { handling: 1 }, power: 2 });
});

test("flags : déjà repris → aucune écriture", () => {
  const flags = { "swade-vehicle": { postes: [{ id: "p1" }] }, [NEW]: { postes: [{ id: "p1" }], power: 1 } };
  assert.equal(flagUpdate(flags, OLD, NEW), null);
});

test("flags : les anciennes données ne sont pas modifiées", () => {
  const old = { postes: [{ id: "p1" }] };
  const flags = { "swade-vehicle": old };
  const up = flagUpdate(flags, OLD, NEW);
  up[`flags.${NEW}`].postes[0].id = "changé";
  assert.equal(old.postes[0].id, "p1");
});

test("fiche : la fiche choisie pour un acteur suit le nouvel identifiant", () => {
  assert.equal(migrateSheetClass("swade-vehicle.SwadeVehicleSheet", OLD, NEW), `${NEW}.SwadeVehicleSheet`);
  assert.equal(migrateSheetClass("swade.CharacterSheet", OLD, NEW), null);
  assert.equal(migrateSheetClass("", OLD, NEW), null);
  const up = flagUpdate({ core: { sheetClass: "swade-vehicle.SwadeVehicleSheet" } }, OLD, NEW);
  assert.deepEqual(up, { "flags.core.sheetClass": `${NEW}.SwadeVehicleSheet` });
});

test("fiche par défaut (core.sheetClasses)", () => {
  const cfg = { Actor: { vehicle: "swade-vehicle.SwadeVehicleSheet", character: "swade.CharacterSheet" }, Item: {} };
  assert.deepEqual(migrateSheetClasses(cfg, OLD, NEW), {
    Actor: { vehicle: `${NEW}.SwadeVehicleSheet`, character: "swade.CharacterSheet" }, Item: {}
  });
  assert.equal(cfg.Actor.vehicle, "swade-vehicle.SwadeVehicleSheet");
  assert.equal(migrateSheetClasses({ Actor: { vehicle: "swade.VehicleSheet" } }, OLD, NEW), null);
  assert.equal(migrateSheetClasses(null, OLD, NEW), null);
});

test("réglages repris : clés anciennes → nouvelles", () => {
  assert.deepEqual(SETTING_KEYS, {
    "swade-vehicle.diceRoller": "diceRoller",
    "swade-vehicle.tableOutOfControl": "tableOutOfControl",
    "swade-vehicle.tableCritical": "tableCritical",
    "swade-chase.launcher": "launcher",
    "swade-clash.tokenImage": "tokenImage"
  });
});

test("valeur de réglage : JSON lu si possible, sinon telle quelle", () => {
  assert.equal(readSettingValue('"swade-tools"'), "swade-tools");
  assert.equal(readSettingValue("RollTable.abc"), "RollTable.abc");
  assert.equal(readSettingValue("swade"), "swade");
  assert.equal(readSettingValue(true), true);
  assert.equal(readSettingValue(undefined), undefined);
});
