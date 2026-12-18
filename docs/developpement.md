# Notes Techniques

Notes techniques du module (structure, tests, publication, données écrites). Présentation des fonctionnalités : [README.md](../README.md).

## Structure

```text
scripts/
  main.js            point d'entrée : charge les trois parties, migration, hook « swade-arnoks-vehicle.ready »
  constants.js       identifiant, version, anciens identifiants
  migration/         reprise des données des anciens modules (rules.js pur, service.js Foundry)
  vehicule/          fiche véhicule : rules/, services/, integrations/, sheets/, api.js, settings.js
  poursuite/         poursuites : rules/, services/, integrations/, apps/ (socket du module : services/socket.js)
  clash/             Clash : rules/, services/, integrations/ (adaptateur de la fiche), apps/, api.js, quench-batches.js
templates/  styles/  lang/
tests/
  unit/              manifeste et migration
  vehicule/          tests de la fiche véhicule (unit/, helpers/)
  poursuite/         tests des poursuites (unit/, helpers/)
  clash/             tests du Clash (unit/, helpers/)
  tools/             vérifications avant livraison
docs/                fonctionnement de la fiche, historiques des anciens modules (vehicule, poursuite, clash)
```

Règle : une règle de jeu est une fonction pure d'un dossier `rules/`. Les `services/` lisent les documents, appellent les règles et écrivent.

## Développement

Prérequis : Node 22 ou plus (le glob de `npm test` exige Node 21 minimum ; la CI utilise 22) (et Python 3 pour la vérification des imports). Aucune dépendance à installer.

```sh
npm test          # tous les tests Node (faux Foundry)
npm run check     # syntaxe, gabarits Handlebars, versions concordantes, imports cohérents (scripts/vehicule)
python3 -I tests/tools/fix-imports.py .   # recalcule les imports nommés de scripts/vehicule après un déplacement de code
```

Publication : incrémenter la version dans `module.json` (dont `download`), `scripts/constants.js` et l’en-tête de `API.md`, compléter `CHANGELOG.md`, puis pousser le tag `vX.Y.Z` : le workflow publie `module.json` et `module.zip`.

## Ce que le module écrit

Données propres au module sous `flags.swade-arnoks-vehicle` :

- acteur véhicule : postes, occupants, Classe forcée, options, journal (200 entrées), Dégradations, énergie, bonus de soutien, passagers, droits d'observation accordés ;
- instances d'Extras créées pour un véhicule : `instanceOf` (modèle), `instanceFor` (véhicule) ;
- combat : `chase`, `units`, `bumps` (poursuite), `heavyMetal`, `jokerAwards` (véhicule), `state` (Clash : jetons, camps, Complications, Soutiens) ;
- messages : `dmg` (carte de dégâts), `complication` (poursuite), `spend`, `refunded`, `test`, `testApplied`, `applied` (Clash).

Écritures système de la fiche véhicule : `system.crew.members` (synchronisé avec les postes), `system.status.*`, `system.wounds.value` (jusqu'à max + 1 : épave), caractéristiques de l'onglet Conception une valeur à la fois, `system.additionalStats.shield`, `ownership` (Observateur pour les joueurs à bord), effets « Dégradations critiques » et « Gestion de l'énergie ». Sur les membres d'équipage : états Distrait, Vulnérable et Secoué marqués par le véhicule, Jetons (Joker à l'initiative). Les écritures de poursuite et de Clash passent par le MJ actif (socket du module ; `askGM` renvoie le résultat au demandeur).

Les champs de la fiche n'ont pas d'attribut `name` : la soumission de formulaire n'écrit jamais rien.
