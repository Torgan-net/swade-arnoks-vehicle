# Historique de swade-clash (avant la réunion)

Dernière version autonome : 0.6.0. Repris dans `swade-arnoks-vehicle` 0.2.0.

## 0.6.0

- **Fin du combat avec le Clash** : le bouton « Terminer » du MJ propose « Terminer aussi le combat du suivi » (coché par défaut) ; à la fin automatique après le dernier round, le MJ confirme la fin du combat. Le panneau se ferme chez tout le monde quand le combat est supprimé.

## 0.5.0

- **Ciblage** : avant chaque attaque ou Tir de réaction lancé depuis le Clash, la cible devient la cible de l'utilisateur ; les dégâts (carte native, SWADE Tools, Dégâts HM de swade-vehicle) visent donc le bon véhicule. Même chose pour la cible d'un Test.
- **Taking Actions** : les personnages hors véhicule présents dans le suivi de combat apparaissent dans le panneau et agissent à leur tour.
  - **Soutien** : un personnage nommé aide un allié (pilote, équipage ou personnage) ; +1, +2 sur une relance, −2 sur un échec critique, total plafonné à +4, ajouté automatiquement au prochain jet de l'allié lancé depuis le Clash puis consommé.
  - **Test** : jet contre un ennemi, bouton de résistance (attribut lié à la compétence), puis choix de l'effet (Distrait ou Vulnérable, + Secoué sur une relance), appliqué à la cible.
  - Sur la carte d'un véhicule, l'équipage nommé dispose des mêmes actions. Un joueur ne voit que ses personnages nommés ; le MJ voit tout le monde, Extras signalés (l'équipage anonyme ne peut ni soutenir ni tester).
- **Fin du tour** : après une action (gain de jetons, attaque, Soutien, Test, action limitée), proposition de passer au rang suivant de l'ordre d'action ; bouton « Fin du tour » permanent. Réglage par utilisateur pour désactiver la proposition. Exécuté par le MJ pour le combattant actif uniquement.
- 58 tests Node.

## 0.4.0

- **SWADE Tools** : les jets suivent le réglage « Lanceur de dés » de swade-vehicle.
  - Manœuvres (gain de jetons, Complication, oppositions) : par l'API de swade-vehicle, donc avec sa fenêtre.
  - Attaques et Tirs de réaction : fenêtre de tir de SWADE Tools, au nom du tireur du poste ; modificateurs du Clash préremplis.
  - Planning : fenêtre de compétence de SWADE Tools.
  - Sans jets simplifiés : jets natifs habillés par SWADE Tools (relances).
  - Le résultat est confirmé après lecture de la carte de SWADE Tools.
- **Tirs natifs** par l'action de l'arme (`itemChatCardHelper.handleAction`) plutôt qu'un simple jet de Tir.
- **Joker** : +2 aux attaques et aux manœuvres du véhicule qui a tiré un Joker (sauf si swade-vehicle l'ajoute déjà).
- **Evade** retire réellement une Blessure du véhicule ; sans Blessure, le jeton est conservé.
- **Damage** : boutons « +1 Blessure à <cible> » sur la carte de dépense (une seule fois).
- **Replenish Shields** : recharge la stat de bouclier lue par `getShield` de swade-vehicle.
- **Refonte** selon les bonnes pratiques du projet : règles pures (`rules/`), intégrations (`integrations/`), services, panneau et rendu séparés ; cible Foundry v14 uniquement.
- **Tests** : 46 tests Node (règles, écritures du MJ, rendu, SWADE Tools, chargement) et un lot Quench.
- API v1 documentée (`API.md`), annoncée par `Hooks.callAll("swade-clash.ready", api)`.
- Pied du panneau : lanceur de dés actif et version.

## 0.3.0

- Jets pour tous les véhicules (PNJ Joker ou Extra compris), manœuvre sur chaque ligne.
- Attaque avec portée, malus du Clash, armes fixes, Tir concentré ; Tir de réaction.
- Oppositions pour Escape et Intercept ; Planning.

## 0.2.0

- Panneau refait : carte « Au tour de », étapes guidées, ordre d'initiative.
- Section « Tirer sur… » : portée et malus d'après les cartes, la Maniabilité et la Vitesse.
- Tout pilote de type personnage a un pool, attribué ou non à un joueur.

## 0.1.1

- Alignement sur l'API v1 de swade-vehicle (`getTopSpeed`, `rollManeuver`).

## 0.1.0

- Première version : mise en place, panneau partagé, gain de jetons, Complications, dépenses.
