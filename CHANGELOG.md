# Journal des versions

## 0.1.0 — 18/12/2026

Premier module commun : réunit `swade-vehicle` 0.8.1 (fiche véhicule) et `swade-chase` 0.4.12 (poursuites), sans changement de règles.

- Identifiant `swade-arnoks-vehicule`. Code dans `scripts/vehicule/` et `scripts/poursuite/`, un seul point d'entrée `scripts/main.js`.
- API commune : fonctions de la fiche véhicule à la racine (inchangées), poursuites sous `api.poursuite`. Un seul hook `swade-arnoks-vehicule.ready`. La poursuite appelle la fiche véhicule par l'API commune.
- Migration au premier lancement (MJ actif, une seule fois) : flags `swade-vehicle` et `swade-chase` recopiés sous `swade-arnoks-vehicule` (acteurs du monde et de jetons non liés, objets, effets, jetons, combats, combattants, messages, utilisateurs), fiche choisie et fiche par défaut, réglages (`diceRoller`, `tableOutOfControl`, `tableCritical`, `launcher`, `autoOpen`). Les anciens flags restent en place. Les macros du monde qui citent un ancien identifiant sont signalées au MJ. Relance manuelle : `api.migrer({ force: true })`.
- Les écritures de la migration (option `swvMigration`) n'ajoutent rien au journal du véhicule et ne relancent pas la synchronisation d'équipage.
- Manifeste : `swade-vehicle` et `swade-chase` déclarés en conflit ; la migration est reportée tant que l'un d'eux est actif.
- Outillage : `npm run check` et `fix-imports.py` fonctionnent sous Windows (chemins), `fix-imports.py` lit les réexportations et analyse `scripts/vehicule`.

Historique des anciens modules : `docs/vehicule-changelog.md`, `docs/poursuite-changelog.md`.
