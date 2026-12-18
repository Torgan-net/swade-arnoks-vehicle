/** API publique du Clash : game.modules.get("swade-arnoks-vehicle").api.clash (voir API.md). */

import { API_VERSION, VERSION, USES } from "./constants.js";
import * as cards from "./rules/cards.js";
import * as clash from "./rules/clash.js";
import { getState, getPool } from "./services/state.js";
import { ClashPanel } from "./apps/clash-panel.js";

export function buildApi() {
  return Object.freeze({
    version: API_VERSION,
    moduleVersion: VERSION,
    /** Ouvre le panneau du Clash. */
    open: () => ClashPanel.open(),
    /** État du Clash d'un combat (copie), ou null. */
    getState: (combat = game.combat) => getState(combat),
    /** Un Clash est-il en cours dans ce combat ? */
    isActive: (combat = game.combat) => !!getState(combat)?.active,
    /** Clash Tokens d'un pilote (acteur, id ou UUID). */
    getPool: (pilotRef, combat = game.combat) => {
      const id = typeof pilotRef === "string" ? (fromUuidSync(pilotRef)?.id ?? pilotRef) : pilotRef?.id;
      return getPool(getState(combat), id);
    },
    /** Usages des jetons (coûts, actions limitées). */
    USES,
    /** Règles pures, utilisables par d'autres modules ou macros. */
    rules: Object.freeze({ ...cards, ...clash })
  });
}
