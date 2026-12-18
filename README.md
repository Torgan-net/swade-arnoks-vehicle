# SWADE Arnok's Véhicule

Module Foundry VTT **v14** pour le système **SWADE 6.x** (VF). Il réunit deux anciens modules :

- **Fiche véhicule** (ancien `swade-vehicle`) : fiche alternative des acteurs véhicule (postes, équipage, passagers, jets de manœuvre et de tir, mods à action, Heavy Metal, bouclier, énergie, Dégradations critiques, journal). Fonctionnement détaillé : [docs/vehicule-fonctionnement.md](docs/vehicule-fonctionnement.md).
- **Poursuites** (ancien `swade-chase`) : panneau de poursuite (bouton « Poursuite » du suivi de combat), actions possibles avec explications, Complications, lecture de la piste de cartes posée avec Complete Card Management.

API : [API.md](API.md). Versions : [CHANGELOG.md](CHANGELOG.md).

## Installation

Manifeste : `https://github.com/Torgan-net/swade-arnoks-vehicule/releases/latest/download/module.json`

### Remplacer swade-vehicle et swade-chase

1. Dans le monde : **désactiver** `swade-vehicle` et `swade-chase`, activer `swade-arnoks-vehicule`. Ne pas désinstaller les anciens avant d'avoir vérifié la reprise.
2. Recharger. Au premier lancement, le MJ actif reprend une fois les données des anciens modules (postes, passagers, journal, Dégradations, état des poursuites, fiche choisie, réglages). Une notification résume la reprise et liste les macros du monde qui appellent encore `swade-vehicle` ou `swade-chase`.
3. Corriger ces macros (voir la correspondance dans [API.md](API.md)).
4. Les anciens flags restent sur les documents : revenir aux anciens modules reste possible.

Non repris : les compendiums (documents hors monde).

## Structure

```
scripts/
  main.js            point d'entrée : charge les deux parties, migration, hook « swade-arnoks-vehicule.ready »
  constants.js       identifiant, version, anciens identifiants
  migration/         reprise des données des anciens modules (rules.js pur, service.js Foundry)
  vehicule/          fiche véhicule : rules/, services/, integrations/, sheets/, api.js, settings.js
  poursuite/         poursuites : rules/, services/, integrations/, apps/
templates/  styles/  lang/
tests/
  unit/              manifeste et migration
  vehicule/          tests de la fiche véhicule (unit/, helpers/)
  poursuite/         tests des poursuites (unit/, helpers/)
  tools/             vérifications avant livraison
docs/                fonctionnement de la fiche, historiques des anciens modules
```

Règle : une règle de jeu est une fonction pure d'un dossier `rules/`. Les `services/` lisent les documents, appellent les règles et écrivent.

## Développement

Prérequis : Node 18 ou plus (et Python 3 pour la vérification des imports). Aucune dépendance à installer.

```sh
npm test          # tous les tests Node (faux Foundry)
npm run check     # syntaxe, gabarits Handlebars, versions concordantes, imports cohérents (scripts/vehicule)
python3 -I tests/tools/fix-imports.py .   # recalcule les imports nommés de scripts/vehicule après un déplacement de code
```

Publication : incrémenter la version dans `module.json` et `scripts/constants.js` (et `download`), compléter `CHANGELOG.md`, puis pousser le tag `vX.Y.Z` : le workflow publie `module.json` et `module.zip`.

## Ce que le module écrit

Données propres au module sous `flags.swade-arnoks-vehicule` :

- acteur véhicule : postes, occupants, Classe forcée, options, journal (200 entrées), Dégradations, énergie, bonus de soutien, passagers, droits d'observation accordés ;
- instances d'Extras créées pour un véhicule : `instanceOf` (modèle), `instanceFor` (véhicule) ;
- combat : `chase`, `units`, `bumps` (poursuite), `heavyMetal`, `jokerAwards` (véhicule) ;
- messages : `dmg` (carte de dégâts), `complication` (poursuite).

Écritures système de la fiche véhicule : `system.crew.members` (synchronisé avec les postes), `system.status.*`, `system.wounds.value` (jusqu'à max + 1 : épave), caractéristiques de l'onglet Conception une valeur à la fois, `system.additionalStats.shield`, `ownership` (Observateur pour les joueurs à bord), effets « Dégradations critiques » et « Gestion de l'énergie ». Sur les membres d'équipage : états Distrait, Vulnérable et Secoué marqués par le véhicule, Jetons (Joker à l'initiative). Les écritures de poursuite passent par le MJ actif (socket du module).

Les champs de la fiche n'ont pas d'attribut `name` : la soumission de formulaire n'écrit jamais rien.
