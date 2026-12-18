# SWADE Arnok's Vehicle

Pour **Foundry VTT v14** et le système **SWADE 6.x**, en français (terminologie VF). Un seul module pour jouer les véhicules et les poursuites : une fiche véhicule complète, et un panneau qui guide chaque tour de poursuite.

## La fiche véhicule

Une fiche alternative pour les acteurs de type Véhicule, du skateboard à la station spatiale. Elle sépare deux moments : la **Conception** (on construit le véhicule une fois) et l'**Utilisation** (on joue avec, en combat ou en poursuite). Un cadenas évite les modifications accidentelles.

- **Fiche technique qui se calcule toute seule** : Échelle et Blessures max d'après la Taille, Classe du véhicule et Classe de chaque arme. Chaque valeur calculée peut être forcée, et la fiche indique d'où vient une valeur modifiée par un effet.
- **Postes et équipage** : pilote, artilleurs, autres postes. On glisse un acteur sur un poste ; les jets (manœuvre, tir, compétence du poste, actions des mods) partent de la fiche, au nom de l'occupant, avec la Maniabilité et le malus de Blessures du véhicule.
- **Extras sans tracas** : un Extra déposé sur un poste devient une copie propre au véhicule, supprimée quand elle ne sert plus ; un Joker ou un PJ est utilisé tel quel.
- **Soutiens** : servants, pourvoyeurs, mécano… chacun apporte un bonus au prochain jet du poste (jet de groupe, ou jet de compétence d'un acteur), cumulable jusqu'à +4.
- **Passagers** : personnages à bord sans poste, groupes d'Extras (« × 12 »), passagers anonymes, contrôle de la capacité. Ils subissent les états du véhicule comme l'équipage.
- **Accès des joueurs** : les joueurs dont un personnage est à bord voient la fiche automatiquement, en lecture seule.
- **Blessures, états et épave** : pastilles de Blessures, Distrait et Vulnérable propagés à tout l'équipage, épave au-delà du maximum.
- **Dégâts guidés** : une carte de chat enchaîne encaissement, application, jet de manœuvre, puis **Perte de contrôle** et **Dégradations critiques** tirées sur vos tables et appliquées en effets actifs, avec un bouton Réparer.
- **Heavy Metal** : résolution par Classe d'arme contre Classe de cible et type d'ogive, au choix pour tout un combat ou ponctuellement.
- **Bouclier et énergie** : encaisser, recharger en urgence ou complètement ; gérer l'énergie et la détourner vers les armes, la propulsion ou les boucliers.
- **Et aussi** : Jeton du Joker distribué aux Jokers à bord, journal daté de tout ce qui arrive au véhicule, cargaison et mods.

Tous les détails : [docs/vehicule-fonctionnement.md](docs/vehicule-fonctionnement.md).

## Les poursuites

Un panneau partagé (bouton « Poursuite » du suivi de combat) : chaque joueur voit ses participants, le MJ voit tout.

- **Les actions possibles, expliquées** : se déplacer, gêner un adversaire, se protéger, actions habituelles, avec la cadence, l'effet, la raison quand une action n'est pas disponible, et la règle en un clic (« ? »).
- **Le livre appliqué à la lettre** : limites par tour ou par round (Changer de position, Lever le pied, Se dérober…), Fuir à partir de 4 cartes d'écart, Repousser, Éperonner et Aborder seulement sur la même carte.
- **La piste lue sur la scène** : avec Complete Card Management, le module lit les cartes posées, rattache les jetons, calcule les écarts et la Portée, et déplace les jetons sans les empiler.
- **Complications au trèfle** : annonce dans le chat avec le modificateur et la conséquence, jet, puis Échec critique et Perte de contrôle appliqués.
- **Tout type de monture** : à pied, monté ou en chariot, bateau, avion ou vaisseau, véhicule de la fiche (pilote, Vitesse et Dégradations lus automatiquement).
- **Fin de tour sûre** : avertissement s'il reste des actions ou une Complication non résolue.
- **Jets natifs SWADE ou SWADE Tools**, au choix.

## Ensemble

La poursuite lit la fiche véhicule : le pilote, la Vitesse maximale avec les Dégradations, le jet de manœuvre avec la Maniabilité et les Blessures. Les Pertes de contrôle d'une poursuite sont tirées et appliquées sur la fiche.

## Installation

Manifeste : `https://github.com/Torgan-net/swade-arnoks-vehicle/releases/latest/download/module.json`

Modules recommandés : **Complete Card Management** (piste de poursuite) et **SWADE Tools** (lanceur de jets).

**Vous utilisiez swade-vehicle et swade-chase ?** Désactivez-les dans le monde, activez ce module et rechargez : vos postes, passagers, journaux, poursuites en cours et réglages sont repris automatiquement, une seule fois. Les macros qui appellent encore les anciens modules sont listées pour que vous les corrigiez (correspondance dans [API.md](API.md)). Pensez à essayer sur une copie du monde.

## Pour aller plus loin

- [API.md](API.md) : appeler le module depuis une macro.
- [CHANGELOG.md](CHANGELOG.md) : versions.
- [docs/developpement.md](docs/developpement.md) : structure du code, tests, publication.
