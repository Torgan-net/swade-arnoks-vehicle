# API de SWADE Arnok's Vehicle

Module `swade-arnoks-vehicle` 0.2.2. Il réunit les anciens modules `swade-vehicle` (fiche véhicule, API 1), `swade-chase` (poursuites, API 1) et `swade-clash` (Clash, API 1).

```js
const api = game.modules.get("swade-arnoks-vehicle")?.api;   // fiche véhicule : fonctions à la racine
api.poursuite.open();                                     // poursuites : sous api.poursuite
api.clash.open();                                         // Clash : sous api.clash
// ou, pour une macro chargée au démarrage (toutes les parties sont prêtes) :
Hooks.once("swade-arnoks-vehicle.ready", (api) => { /* … */ });
```

Correspondance avec les anciens modules :

| Avant | Maintenant |
|---|---|
| `game.modules.get("swade-vehicle").api.X` | `game.modules.get("swade-arnoks-vehicle").api.X` |
| `game.modules.get("swade-chase").api.X` | `game.modules.get("swade-arnoks-vehicle").api.poursuite.X` |
| `game.modules.get("swade-clash").api.X` | `game.modules.get("swade-arnoks-vehicle").api.clash.X` |
| `Hooks.once("swade-vehicle.ready", …)`, `Hooks.once("swade-chase.ready", …)`, `Hooks.once("swade-clash.ready", …)` | `Hooks.once("swade-arnoks-vehicle.ready", …)` |
| `flags["swade-vehicle"]`, `flags["swade-chase"]`, `flags["swade-clash"]` | `flags["swade-arnoks-vehicle"]` (repris par la migration) |

Autres fonctions : `api.migrer({ force: true })` relance la reprise des données des anciens modules (MJ actif ; les anciens flags l'emportent sur les nouveaux, à n'utiliser que juste après l'installation).

# Fiche véhicule (racine de l'API)

Version de l'API : **1** (`api.version`).

## Conventions

- Chaque fonction accepte **un acteur véhicule, un jeton (Token ou TokenDocument) ou un UUID**. Si la référence n'est pas un véhicule, la fonction renvoie `null`, `0` ou `[]` selon son type de retour.
- Les valeurs « actuelles » incluent les effets actifs (Dégradations critiques) tels que le système les calcule.
- Les fonctions de lecture n'écrivent rien. Les fonctions de la section **Actions** écrivent sur le véhicule : elles exigent le MJ ou un propriétaire du véhicule.
- Les noms d'armes sont renvoyés sans le suffixe « (Classe V) » ; la Classe est toujours calculée, jamais lue dans le nom.

## Identification et équipage

| Fonction | Renvoie |
|---|---|
| `isVehicle(ref)` | `true` si `ref` désigne un acteur de type `vehicle` |
| `getVehicle(ref)` | l'acteur véhicule, ou `null` |
| `getPostes(ref)` | tableau de postes (voir ci-dessous) |
| `getCrew(ref)` | `[{ uuid, role, actor, weapons }]` d'après `system.crew.members` (rôles natifs `operator`, `gunner`, `other`) |
| `getPilot(ref)` | l'acteur occupant le premier poste Pilote ; à défaut, le premier membre natif de rôle `operator` ; sinon `null` |
| `getManeuverSkill(ref)` | `{ key, label }` (ex. `{ key: "Piloting", label: "Pilotage" }`), ou `null` si non définie |

Un poste renvoyé par `getPostes` :

```js
{
  id, label,
  type,          // "pilote" | "artilleur" | "autre"
  role,          // rôle natif correspondant : "operator" | "gunner" | "other"
  skill,         // compétence du poste (celle du véhicule pour un pilote), ou null
  occupantUuid, occupant,   // UUID et acteur (null si vacant ou introuvable)
  weapons, mods,            // objets du véhicule rattachés au poste
  supports,      // [{ id, label, count, die, mod, skill, actor, actorUuid }] — actor : Actor ou null
                 //   skill : compétence saisie, ou celle du poste par défaut
  support,       // premier soutien (compatibilité) ou null
  supportBonus   // bonus cumulé des soutiens en attente (somme, plafonnée à +4 ; peut être négatif)
}
```

## Caractéristiques actuelles

| Fonction | Renvoie |
|---|---|
| `getCurrentHandling(ref)` | Maniabilité actuelle (base + Dégradations critiques) |
| `getWoundPenalty(ref)` | malus de Blessures du véhicule : −1 par Blessure non ignorée, −3 au plus |
| `getManeuverModifiers(ref)` | `[{ label, value }]` à passer à un jet de manœuvre (Maniabilité, Blessures ; les valeurs nulles sont omises) |
| `getTopSpeed(ref)` | `{ value, unit }` (Vitesse actuelle, Dégradations comprises) |
| `getToughness(ref)` | `{ total, armor }` |
| `getWounds(ref)` | `{ value, max, ignored, wrecked }` ; `value` peut valoir max + 1 (véhicule détruit) |
| `hasJoker(ref)` | `true` si le véhicule a tiré un Joker dans un combat en cours (+2 pour son pilote) |
| `getEnergy(ref)` | `{ enabled, value, max }` |
| `getStatus(ref)` | copie de `system.status` (`isOutOfControl`, `isWrecked`, `isDistracted`, `isVulnerable`) |
| `getShield(ref)` | `{ key, value, max }` du bouclier (stat additionnelle `shield`), ou `null` si le véhicule n'en a pas ; max = moitié des Blessures de base d'après la Taille |
| `getPower(ref)` | gestion de l'énergie : `{ state, label, mods, systems }` ; `mods` = `{ handling, soak, weaponDamage, weaponWounds }` à appliquer (Maniabilité déjà incluse dans `getCurrentHandling`) |
| `getCriticals(ref)` | `{ handling, speed, destroyed }` : nombre de Dégradations de guidage et de propulsion, identifiants des armes détruites |

## Classes et armement

| Fonction | Renvoie |
|---|---|
| `getClasse(ref)` | Classe du véhicule (forcée, sinon calculée d'après la Résistance totale), ex. `"IV"` |
| `getWeapons(ref, { includeDestroyed = false })` | armes véhiculaires (voir ci-dessous) ; les armes détruites sont exclues par défaut |
| `getWeaponClasse(item)` | Classe d'une arme (forcée, sinon calculée), ou `null` si ce n'est pas une arme lourde |
| `computeVehicleClasse(actor)` / `computeWeaponClasse(item)` | calcul brut, sans tenir compte d'une Classe forcée |

Une arme renvoyée par `getWeapons` :

```js
{
  item, id, name,
  classe,        // "I" à "VII", ou null
  classeValue,   // moyenne des dés + PA, arrondie au supérieur (bonus fixes ignorés)
  isHeavy,       // Arme lourde
  fixed,         // arme fixe (case de l'onglet Conception)
  energyBased,   // arme à énergie (concernée par la gestion de l'énergie)
  warhead,       // ogive : "", "ap", "emp", "he", "nuclear", "phase", "plasma"
  destroyed,
  postes,        // [{ id, label }] des postes auxquels l'arme est rattachée
  operator       // acteur qui la sert : occupant d'un de ces postes, sinon membre natif affecté, sinon null
}
```

## Heavy Metal

| Fonction | Renvoie |
|---|---|
| `isHeavyMetal(ref)` | `true` si le véhicule est engagé dans un combat marqué Heavy Metal |
| `getHeavyMetalCombat(ref)` | ce combat, ou `null` |
| `resolveHeavyMetal({ weaponClass, targetClass, raise, warhead, targetArmor, d3 })` | `{ noEffect, wounds, maneuver, extraCritical, electronicsOut, steps, weaponClass, targetClass }` |
| `WARHEADS` | clés et libellés des ogives |

`resolveHeavyMetal` est un calcul pur : il ne lance rien (sauf le d3 si `d3` n'est pas fourni) et n'écrit rien.

## Actions

| Fonction | Effet |
|---|---|
| `rollManeuver(ref, { mods = [] })` | jet de manœuvre du pilote via le `rollSkill` natif, avec `getManeuverModifiers` plus `mods` |
| `applyOutOfControl(ref)` | tire sur la table de Perte de contrôle et applique ses effets ; renvoie le total du 2d6 |
| `applyCritical(ref, { collision, rerollCrew })` | tire une Dégradation critique et applique ses effets ; renvoie le total du 2d6 |
| `setWounds(ref, valeur, motif)` | fixe les Blessures ; au-delà du maximum, le véhicule devient une Épave (message dans le chat) |
| `appendJournal(ref, texte | [textes])` | ajoute des entrées au journal du véhicule |
| `fireWeapon(ref, weaponId, { shooter, mods })` | tir d'une arme du véhicule (voir ci-dessous) ; renvoie `{ vehicle, weapon, shooter, poste, mods, via }` ou `null` |
| `getPassengers(ref)` | passagers : `[{ uuid, actor, name, count, group, statuses }]` ; `count` : nombre de personnes (1 pour un acteur lié) ; `group` : nombre modifiable (Extras) ; `statuses` : identifiants des états |
| `getPassengerLoad(ref)` | `{ named, anonymous, total, max, over, free }` : passagers nommés, anonymes, total, places, surcharge, places libres |
| `addPassenger(ref, acteur ou uuid, { count })` | ajoute un passager (MJ) ; renvoie l'UUID retenu (instance pour un Extra non lié) ou `null` |
| `setPassengerCount(ref, acteur ou uuid, n)` | nombre de personnes d'un groupe d'Extras (MJ) ; sans effet sur un acteur lié |
| `removePassenger(ref, acteur ou uuid)` | fait descendre un passager (MJ) |
| `replenishShields(ref)` | recharge complète du bouclier, avec une entrée au journal ; renvoie `{ value, max }`, ou `null` sans bouclier ou sans droits (MJ ou propriétaire) |

### fireWeapon

```js
const r = await api.fireWeapon(vehicle, weaponId, { shooter, mods: [{ label: "Clash", value: -2 }] });
```

- `weaponId` : identifiant de l'objet arme du véhicule (ou l'objet lui-même).
- `shooter` (facultatif) : acteur, jeton ou UUID. Par défaut : l'occupant du poste auquel l'arme est rattachée.
- `mods` (facultatif) : `[{ label, value }]`, ajoutés au jet.
- Le poste occupé par le tireur apporte, avant `mods`, le +2 Joker (poste pilote) et ses bonus de soutien en attente, qui sont consommés. Un tireur qui n'occupe aucun poste n'en reçoit pas.
- Le jet passe par le même chemin que le bouton « Tir » de la fiche : fenêtre de tir de SWADE Tools si ce lanceur est choisi, sinon le pipeline natif de SWADE (cadence, munitions), sinon le jet du module (compétence de l'arme, modificateur de l'arme, cadence).
- `via` indique le lanceur utilisé : `"swade-tools"`, `"native"` ou `"module"`. Le résultat du jet est dans le chat (le module ne le renvoie pas).
- Renvoie `null` avec un avertissement si le véhicule ou l'arme est introuvable, si l'arme est détruite, ou s'il n'y a pas de tireur.

## Exemple

```js
const api = game.modules.get("swade-arnoks-vehicle").api;
const ship = canvas.tokens.controlled[0];
console.log(api.getPilot(ship)?.name, api.getCurrentHandling(ship), api.getClasse(ship));
for (const w of api.getWeapons(ship)) console.log(w.name, w.classe, w.fixed ? "fixe" : "", w.operator?.name);
await api.rollManeuver(ship, { mods: [{ label: "Terrain difficile", value: -2 }] });
```

# Poursuites (`api.poursuite`)

Version de l'API : **1** (`api.poursuite.version`).

| Fonction | Effet / renvoie |
|---|---|
| `open()` | ouvre le panneau de poursuite |
| `start(combat = game.combat)` | démarre la poursuite (MJ) et ouvre le panneau chez tous |
| `end(combat = game.combat)` | termine la poursuite (le combat continue) |
| `readTrack(scene)` | cartes de poursuite de la scène, ordonnées : `{ id, suit, value, x, y, w, h, cx, cy, index }` |
| `view(combat)` | `{ chase, track, round, units }` ; `units` : `Map` combatantId → `{ combatant, unit, loc, actionCard, side }` |
| `actions(combatantId, combat)` | actions possibles de l'unité (voir `rules/maneuvers.js`) |
| `rules` | règles pures : `cards`, `complication`, `maneuvers`, `track` |

### Données de poursuite

- `combat.flags["swade-arnoks-vehicle"].chase` : `{ active, type, interval, cityStreets, rooftops }`
- `combat.flags["swade-arnoks-vehicle"].units[combatantId]` : `{ mode, status, npcCrew, marks, complicationRound, offTrackAck, turn, boardedBy, mountTokenId, complication }` ; `complication` = `{ round, suit, state, suggested, result }` ; `turn` = `{ round, planned, free, standard, exclusive }`
- `ChatMessage.flags["swade-arnoks-vehicle"].complication` : état d'une Complication.

Toutes les écritures passent par le MJ actif (socket du module).

# Clash (`api.clash`)

Version de l'API : **1** (`api.clash.version`). Ancien module : `swade-clash` (dernière version autonome 0.6.0).

```js
const clash = game.modules.get("swade-arnoks-vehicle").api.clash;
clash.isActive();   // un Clash est-il en cours dans le combat actif ?
```

## Fonctions

| Fonction | Renvoie |
|---|---|
| `open()` | ouvre le panneau du Clash |
| `getState(combat = game.combat)` | copie de l'état du Clash (voir ci-dessous), ou `null` |
| `isActive(combat = game.combat)` | `true` si un Clash est en cours dans ce combat |
| `getPool(pilote, combat = game.combat)` | Clash Tokens d'un pilote (acteur, id ou UUID) |
| `USES` | usages des jetons : `{ cost, label, limited, refund, roll, text }` par clé (`damage`, `evade`, `escape`, `intercept`, `objective`, `shields`) |
| `rules` | règles pures (`cardInfo`, `isClub`, `allowsTokenGain`, `attackModifiers`, `concentrateBonus`, `speedPenalty`, …) |

L'API ne propose que des lectures. Toutes les écritures passent par le panneau ou les cartes de chat et sont exécutées par le MJ.

## État (flags du Combat : `flags.swade-arnoks-vehicle.state`)

```js
{
  active, ended,
  rounds,          // 5 ou 10
  startRound,      // round du combat au démarrage (round de Clash = round - startRound + 1)
  hazardous,       // Complications à −4
  objectives,      // texte
  sides,           // { combatantId: "A" | "B" }
  pools,           // { pilotActorId: nombre de jetons }
  gained,          // { combatantId: round de Clash de la dernière tentative de gain }
  complications,   // { combatantId: { round, status: "pending" | "success" | "failure" | "critfail" } }
  supports         // [{ beneficiary: actorUuid, from, value }] : Soutiens en attente (liste : les UUID contiennent des points)
}
```

## Dépendances

- **Fiche véhicule** (racine de l'API) : pilote, Maniabilité, Vitesse, Blessures, armes, manœuvre, Perte de contrôle, bouclier. Lue exclusivement dans `scripts/clash/integrations/swade-vehicle.js`. Le Clash utilise `fireWeapon(ref, weaponId, { shooter, mods })` et `replenishShields(ref)` de la fiche.
- **SWADE Tools** (facultatif) : choisi par le réglage « Lanceur de dés » du module. Voir `scripts/clash/integrations/swade-tools.js`.
- **Socket du module** : écritures exécutées par le MJ actif, avec réponse au demandeur (`askGM`, `scripts/poursuite/services/socket.js`). Plus de dépendance à socketlib.
