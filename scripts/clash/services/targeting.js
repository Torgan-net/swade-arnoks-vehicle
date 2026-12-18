/**
 * Ciblage : avant un tir du Clash, la cible devient la cible de l'utilisateur, pour que les dégâts
 * (carte native, SWADE Tools, Dégâts HM de la fiche véhicule) visent le bon véhicule.
 */

export function targetCombatant(c) {
  const token = c?.token?.object;
  if (!token) {
    ui.notifications.warn(`${c?.name ?? "La cible"} n'est pas sur la scène affichée : cible son jeton à la main pour les dégâts.`);
    return false;
  }
  try {
    if (typeof canvas?.tokens?.setTargets === "function") canvas.tokens.setTargets([token.id], { mode: "replace" });
    else if (typeof token.setTarget === "function") token.setTarget(true, { releaseOthers: true, groupSelection: false });
    else game.user.updateTokenTargets?.([token.id]);
    return true;
  } catch (err) {
    console.warn("swade-arnoks-vehicle | clash | ciblage impossible", err);
    return false;
  }
}
