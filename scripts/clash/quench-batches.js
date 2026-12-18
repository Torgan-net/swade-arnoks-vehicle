/**
 * Tests d'intégration dans Foundry (module Quench). Chargé seulement si Quench est actif.
 * Les documents de test sont créés puis supprimés : aucune donnée de campagne n'est touchée.
 */

import { MODULE_ID } from "./constants.js";
import { cardInfo, isClub, allowsTokenGain } from "./rules/cards.js";
import { attackModifiers, concentrateBonus } from "./rules/clash.js";
import { getState, saveState } from "./services/state.js";
import { topSpeed, getPilot, effectiveHandling } from "./integrations/swade-vehicle.js";
import { rollerMode } from "./integrations/swade-tools.js";

Hooks.on("quenchReady", (quench) => {
  quench.registerBatch(`${MODULE_ID}.clash-rules`, (context) => {
    const { describe, it, assert } = context;
    describe("Règles du Clash dans Foundry", () => {
      it("cartes du dump SWADE 6", () => {
        assert.isTrue(isClub(cardInfo({ initiative: 6.1, system: { suitValue: 1, cardValue: 6 } })));
        assert.isTrue(allowsTokenGain(cardInfo({ initiative: 99.4, system: { suitValue: 4, cardValue: 99, hasJoker: true } })));
      });
      it("attaque et Tir concentré", () => {
        const a = attackModifiers({ card: { initiative: 3 }, handling: 0, speed: 1 }, { card: { initiative: 9 }, handling: 1, speed: 2 });
        assert.deepEqual(a.ranges, ["long"]);
        assert.equal(a.total, -4);
        assert.equal(concentrateBonus([{ id: "a", classe: "V", shooting: true }, { id: "b", classe: "IV", shooting: true }], "a"), 1);
      });
    });
  }, { displayName: "SWADE Clash : règles" });

  quench.registerBatch(`${MODULE_ID}.clash-integration`, (context) => {
    const { describe, it, assert, before, after } = context;
    describe("Intégration Foundry", () => {
      let vehicle, combat;
      before(async () => {
        vehicle = await Actor.create({ name: "[Quench] Clash véhicule", type: "vehicle" });
        combat = await Combat.create({ scene: null });
      });
      after(async () => {
        await combat?.delete();
        await vehicle?.delete();
      });

      it("API publiée", () => {
        const api = game.modules.get(MODULE_ID).api.clash;
        assert.equal(api.version, 1);
        assert.isFunction(api.open);
      });

      it("lecture d'un véhicule sans équipage", () => {
        assert.isNull(getPilot(vehicle));
        assert.isNumber(topSpeed(vehicle));
        assert.isNumber(effectiveHandling(vehicle));
      });

      it("état stocké dans les flags du Combat", async () => {
        await saveState(combat, { active: true, rounds: 10, pools: { x: 2 } });
        const st = getState(combat);
        assert.equal(st.rounds, 10);
        assert.equal(st.pools.x, 2);
        assert.isObject(st.complications); // complété par l'état par défaut
        assert.isArray(st.supports);
      });

      it("lanceur de dés reconnu", () => {
        assert.include(["native", "simple", "tagged"], rollerMode());
      });
    });
  }, { displayName: "SWADE Clash : intégration" });
});
