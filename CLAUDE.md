# CLAUDE.md — SWADE Arnok's Véhicule

Module Foundry VTT **v14** pour le système **SWADE 6.x**, qui réunit la fiche véhicule (ancien `swade-vehicle` 0.8.1) et l'aide aux poursuites (ancien `swade-chase` 0.4.12). Usage personnel d'Arnok (Torgan.net).

- Identifiant : `swade-arnoks-vehicule` · titre : SWADE Arnok's Véhicule.
- Dépôt : `Torgan-net/swade-arnoks-vehicule`. Sources d'origine : `Torgan-net/monde-foundry`, dossier `Macros/V14/modules/swade-vehicle` et `…/swade-chase` (gelés depuis la fusion du 18/12/2026).
- Version courante : voir `module.json` (0.1.0 à la rédaction de ce fichier).
- **Langue de travail : français, vouvoiement.** Terminologie VF officielle de SWADE.
- Modules frères : `swade-arnoks-macros` (SAM), `swade-arnok-westmarches` (SAW), `swade-arnok-tweaks`.

## Architecture

- JavaScript natif, **modules ES, aucun build, aucune dépendance npm** (`package.json` ne sert qu'aux tests).
- `scripts/main.js` : importe `vehicule/main.js` puis `poursuite/main.js`, lance la migration au `ready`, puis le hook `swade-arnoks-vehicule.ready`.
- `scripts/constants.js` : `MODULE_ID`, `VERSION`, `LEGACY_IDS`. Les `constants.js` des deux parties les réexportent.
- `scripts/vehicule/` et `scripts/poursuite/` : chacun garde sa structure d'origine (`rules/` pur, `services/` Foundry, `integrations/`, `sheets/` ou `apps/`).
- `scripts/migration/` : `rules.js` (pur) et `service.js` (reprise unique des flags et réglages des anciens modules).
- API : la fiche véhicule à la racine de `game.modules.get(MODULE_ID).api` (posée au hook `init`), les poursuites sous `api.poursuite` (ajoutée au hook `ready`). La poursuite appelle la fiche véhicule par `game.modules.get(MODULE_ID).api`.
- Un seul socket (`module.swade-arnoks-vehicule`), utilisé par la poursuite.
- Interfaces : **DialogV2** et **ApplicationV2** uniquement.

## Migration (à ne pas casser)

- Réglage monde `migrationVersion` (0 → `MIGRATION_VERSION`). Exécutée par le MJ actif, reportée tant que `swade-vehicle` ou `swade-chase` est actif.
- Les anciens flags sont recopiés, jamais effacés ; les anciennes valeurs l'emportent (cas des acteurs de jetons non liés).
- Écritures passées avec l'option `swvMigration: true` : le journal du véhicule (`preUpdateActor`) et la synchronisation d'équipage (`updateActor`) les ignorent. Tout nouveau hook `update*` qui réagit aux flags doit faire de même.
- Clés de flags des deux parties : aucune collision à ce jour (véhicule : `postes`, `passengers`, `journal`, `crits`, `power`, `heavyMetal`, `dmg`… ; poursuite : `chase`, `units`, `bumps`, `complication`). Vérifier avant d'en ajouter une.

## Conventions du projet

- Détecter atouts, capacités et compétences par `system.swid` (repli sur le nom), jamais par le nom seul.
- **Ne jamais deviner un chemin de données SWADE** : le vérifier par dump console avec Arnok.
- Écrire des valeurs précises, jamais l'objet `system` entier.
- Un seul MJ pour les automatismes : `game.users.activeGM?.isSelf`.
- Utiliser les pipelines natifs SWADE pour les jets afin de conserver jetons, dé Joker et malus.
- Crédits des auteurs d'origine conservés dans chaque fichier.

## Workflow : le test d'abord

1. Écrire ou modifier le test qui décrit le résultat attendu ; vérifier qu'il échoue.
2. Modifier le code au minimum pour le faire passer.
3. Relancer **toute** la suite, puis nettoyer.
4. Commandes : `npm test` (tous les `tests/**/*.test.js`) et `npm run check` (syntaxe, gabarits, versions, imports de `scripts/vehicule`).
5. Chaque livraison : version **partout** (`module.json` dont `download`, `scripts/constants.js`, en-tête de `API.md`), entrée de `CHANGELOG.md`, puis tests + check. `tests/unit/manifest.test.js` vérifie la cohérence.
6. Dire clairement ce qui n'a **pas** été essayé dans Foundry : seuls les tests Node tournent ici.

## Publier une version

```bash
git add -A && git commit -m "0.x.y : …"
git push
git tag v0.x.y && git push origin v0.x.y
```

Le workflow `.github/workflows/release.yml` vérifie tag = version, lance tests et check, zippe `module.json scripts templates styles lang API.md CHANGELOG.md README.md LICENSE` et publie la release. Côté Foundry : redémarrage complet du serveur, puis Ctrl+F5 chez les joueurs.

## État (au 18/12/2026)

- Fusion faite, tous les tests Node passent. **Rien n'a encore été essayé dans Foundry.**
- À essayer en jeu : chargement sans les anciens modules, migration sur une copie de monde (postes, passagers, journal, poursuite en cours, fiche choisie, réglages), fiche véhicule, panneau de poursuite (MJ et joueur), jets de manœuvre véhicule depuis la poursuite.
- Point non vérifié : lecture des réglages monde stockés (`game.settings.storage.get("world")`, valeur JSON ou brute) et du réglage `core.sheetClasses` en v14.
