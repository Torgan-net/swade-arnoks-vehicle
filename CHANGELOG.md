# Journal des versions

## 0.2.2 — 18/12/2026

- Migration : correction de l'arrêt « ChatMessage is not a valid embedded Document within the Token Document ». Les écritures de la migration partageaient un seul objet d'options, dans lequel Foundry inscrit le parent ; la mise à jour des messages héritait du dernier jeton traité. Chaque écriture reçoit maintenant ses propres options. Une migration interrompue se relance au chargement suivant (reprises idempotentes).
- Les avertissements de dépréciation `driver.id` (système SWADE) et l'erreur `swade-tools.noWoundFatigueIcon` (module swade-tools) pendant la migration ne viennent pas de ce module et ne l'interrompent pas.

## 0.2.1 — 18/12/2026

- Manifeste : Quench n'est plus recommandé (module non vérifié pour Foundry v14). Les lots Quench restent dans le code et ne servent que si Quench est installé.

## 0.2.0 — 18/12/2026

Intégration de `swade-clash` 0.6.0 (scènes de Clash du Science Fiction Companion), sans changement de règles.

- Code dans `scripts/clash/`, styles dans `styles/clash.css`, tests dans `tests/clash/`. API sous `api.clash` (fiche véhicule à la racine, poursuites sous `api.poursuite`).
- Le Clash lit la fiche véhicule directement (plus de `swade-vehicle` à installer) et suit le réglage « Lanceur de dés » du module.
- **Plus de dépendance à socketlib** : les écritures du MJ passent par le socket du module. Nouveau `askGM` (`scripts/poursuite/services/socket.js`) : appel du MJ actif avec réponse au demandeur (délai de 15 s).
- Migration (version 2) : flags `swade-clash` (état des combats, cartes de chat : jetons dépensés, remboursements, Tests) recopiés sous `swade-arnoks-vehicle` ; réglages `tokenImage` (monde) et `promptEndTurn` (client) repris. Les mondes déjà migrés en version 1 reprennent leurs données Clash au prochain lancement.
- Manifeste : `swade-clash` déclaré en conflit (à désactiver) ; Quench recommandé. Lots Quench du Clash : `clash-rules` et `clash-integration`.
- Historique de l'ancien module : `docs/clash-changelog.md`.

## 0.1.0 — 18/12/2026

Premier module commun : réunit `swade-vehicle` 0.8.1 (fiche véhicule) et `swade-chase` 0.4.12 (poursuites), sans changement de règles.

- Identifiant `swade-arnoks-vehicle`. Code dans `scripts/vehicule/` et `scripts/poursuite/`, un seul point d'entrée `scripts/main.js`.
- API commune : fonctions de la fiche véhicule à la racine (inchangées), poursuites sous `api.poursuite`. Un seul hook `swade-arnoks-vehicle.ready`. La poursuite appelle la fiche véhicule par l'API commune.
- Migration au premier lancement (MJ actif, une seule fois) : flags `swade-vehicle` et `swade-chase` recopiés sous `swade-arnoks-vehicle` (acteurs du monde et de jetons non liés, objets, effets, jetons, combats, combattants, messages, utilisateurs), fiche choisie et fiche par défaut, réglages (`diceRoller`, `tableOutOfControl`, `tableCritical`, `launcher`, `autoOpen`). Les anciens flags restent en place. Les macros du monde qui citent un ancien identifiant sont signalées au MJ. Relance manuelle : `api.migrer({ force: true })`.
- Les écritures de la migration (option `swvMigration`) n'ajoutent rien au journal du véhicule et ne relancent pas la synchronisation d'équipage.
- Manifeste : `swade-vehicle` et `swade-chase` déclarés en conflit ; la migration est reportée tant que l'un d'eux est actif.
- Outillage : `npm run check` et `fix-imports.py` fonctionnent sous Windows (chemins), `fix-imports.py` lit les réexportations et analyse `scripts/vehicule`.

Historique des anciens modules : `docs/vehicule-changelog.md`, `docs/poursuite-changelog.md`, `docs/clash-changelog.md`.
