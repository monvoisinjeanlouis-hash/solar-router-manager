# Solar Router Manager

Intégration Home Assistant pour les routeurs solaires **F1ATB** (RMS sur ESP32, firmware officiel **17.x**, testé sur le format de la 17.16). Elle lit le routeur en local, sans cloud ni modification du firmware, et ajoute :

- un **panneau latéral** « Routeur solaire » : vue d'ensemble en direct, planning 24 h de chaque action, toute la configuration du routeur, et (administrateurs) les **ordres** et l'**édition des actions** ;
- une **carte Lovelace** `solar-router-manager-card` : mêmes informations en plus compact ;
- des **règles** qui changent le mode ou les seuils d'une action tant que des conditions de Home Assistant sont remplies, sans automatisation à écrire ;
- des **services** pour piloter les actions depuis vos automatisations ;
- des **capteurs** : puissance réseau, énergies soutirée/injectée (jour et total), seconde sonde, températures, ouverture et heures équivalentes de chaque action, tarif, signal Wi-Fi, durée de fonctionnement.

## Installation

### Marketplace (dépôt personnalisé)
1. Marketplace → menu ⋮ → *Dépôts personnalisés* → `https://github.com/monvoisinjeanlouis-hash/solar-router-manager`, catégorie *Intégration*.
2. Installez **Solar Router Manager**, puis redémarrez Home Assistant.

### Manuelle
Copiez `custom_components/solar_router_manager` dans le dossier `config/custom_components/` de Home Assistant, puis redémarrez.

### Configuration
*Paramètres → Appareils et services → Ajouter une intégration → Solar Router Manager*, puis saisissez l'adresse IP (ou le nom d'hôte) du routeur et choisissez la **source des données en direct** :

- **HTTP** : Home Assistant interroge le serveur web du routeur (intervalle réglable, 10 s par défaut).
- **MQTT** : Home Assistant écoute le JSON que le routeur publie, sans aucune requête vers l'ESP32. Il faut que le MQTT soit activé dans le routeur (période d'envoi supérieure à 0) et que l'intégration MQTT soit configurée dans Home Assistant. Les topics se déduisent de la configuration du routeur (`<préfixe état>/<nom appareil>_state` et `…/Available`) : il n'y a rien à saisir.

Dans les deux modes, la configuration du routeur est lue en HTTP au démarrage, toutes les 30 min et via le bouton ⟳ du panneau.

Les options permettent de changer de mode, de régler l'intervalle HTTP, de créer ou non les capteurs et d'afficher ou masquer le panneau latéral.
En MQTT, la création des capteurs est désactivée par défaut, car l'auto-découverte du routeur crée déjà les siens : le panneau et la carte fonctionnent sans eux. Le signal Wi-Fi n'étant pas publié en MQTT, ce capteur n'existe qu'en mode HTTP.

#### Pourquoi l'adresse IP est demandée en mode MQTT

Le JSON publié en MQTT ne contient que les mesures et l'état des actions. Le reste n'est disponible que sur le serveur web du routeur. L'adresse sert donc à :

- **identifier le routeur** à l'ajout : version du firmware (17.x minimum), adresse MAC (identifiant unique de l'appareil), MQTT activé ou non ;
- **trouver les topics** à écouter : le nom d'appareil et le préfixe sont lus dans la configuration (`/ParaFixe`) ;
- **lire la configuration** : titres, modes, périodes et seuils des actions, source de mesure. Sans elle, le JSON MQTT ne peut être interprété, et le panneau, la carte et les règles ne peuvent pas fonctionner ;
- **écrire sur le routeur** quand MQTT ne suffit pas : modifier, ajouter ou supprimer une action, annuler une modification, ou envoyer un ordre si le routeur n'est pas abonné à MQTT (voir [Transport des ordres](#ordres-et-modification-des-actions)) ;
- proposer le **lien vers l'interface web** du routeur sur la fiche de l'appareil.

## La carte

La carte est chargée automatiquement, sans ressource à ajouter. Dans un tableau de bord : *Ajouter une carte → Solar Router Manager*, ou en YAML :

```yaml
type: custom:solar-router-manager-card
# entry_id: ...        # facultatif : le routeur à afficher s'il y en a plusieurs
show_live: true        # puissance réseau, sondes, températures, tarif
show_actions: true     # état de chaque action et son planning 24 h
detailed: false        # détail des périodes (seuils, conditions, sortie)
show_settings: false   # résumé de la configuration
```

## Ce qui est lu sur le routeur

Le serveur web de l'ESP32 traite les requêtes une par une, et l'intégration ne lui en envoie jamais deux à la fois.

| Donnée                                             | Mode HTTP                               | Mode MQTT                         |
|----------------------------------------------------|-----------------------------------------|-----------------------------------|
| Puissances, énergies, températures, tarif          | `/ajax_data` à chaque interrogation     | topic d'état, à chaque publication |
| Ouverture, forçage et heures équivalentes des actions | `/ajax_etatActions` à chaque interrogation | topic d'état                    |
| Disponibilité                                      | réponse ou non du routeur               | topic `…/Available` (`online`/`offline`) |
| Carte : Wi-Fi, mémoire, derniers messages          | `/ajax_dataESP32` toutes les 5 min      | non publiés (seule la durée de fonctionnement l'est) |
| Configuration complète (`parametres.json`)         | `/ParaFixe` toutes les 30 min, ou bouton ⟳ | idem                           |

Avec l'intervalle par défaut, le mode HTTP envoie environ 12 requêtes par minute. À titre de comparaison, la page d'accueil du routeur ouverte dans un navigateur en envoie environ 47. En mode MQTT, il n'y a qu'une requête toutes les 30 minutes (`/ParaFixe`). L'intervalle d'interrogation des options n'y est pas utilisé.

S'y ajoutent, dans les deux modes, quelques requêtes déclenchées par une action :

| Événement | Requêtes |
|---|---|
| Bouton ⟳ du panneau | `/ParaFixe` |
| Ordre envoyé par MQTT (mode, seuils, début ou fin d'une règle) | `/ParaFixe` environ 5 s après, pour relire ce que le routeur a enregistré |
| Forçage en HTTP | `/ForceAction` |
| Écriture des actions en HTTP | `/ParaFixe`, `/ParaNew`, `/ParaFixe` pour vérifier, puis une relecture |

Les règles vérifient leurs conditions toutes les minutes, mais dans Home Assistant : le routeur n'est contacté qu'au début ou à la fin d'une règle.

## Ordres et modification des actions

Réservé aux administrateurs de Home Assistant, dans l'onglet **Actions** du panneau :

- **Forcer On / Forcer Off** pendant 30 min à 8 h, et **Auto** pour annuler un forçage ;
- **Modifier** une action, ou **Ajouter une action** (10 au maximum) : titre, mode, sortie (GPIO local ou ordre HTTP distant), temporisation, régulation PID, et jusqu'à 8 périodes sur 24 h avec leurs seuils et leurs conditions (température, autre action et tarif, ces deux premières en paramétrage Expert) ;
- **Annuler la dernière modification** : remet les actions telles qu'elles étaient avant le dernier enregistrement.

Les mêmes ordres existent en services : `solar_router_manager.force_action`, `solar_router_manager.set_action_mode` et `solar_router_manager.set_action_threshold`.

**Transport des ordres.** Si le routeur est abonné à MQTT (case « Souscrire » cochée dans sa page MQTT), les forçages, changements de mode et changements de seuils partent par MQTT sur le topic `<nom d'appareil>/<titre de l'action>`, sans `retain`. Le routeur enregistre lui-même les changements de mode et de seuils. Sinon, les forçages utilisent `/ForceAction` en HTTP. Le panneau indique pour chaque action le transport utilisé (« ordres par MQTT » ou « ordres par HTTP »).

**Écriture de la configuration.** Le reste des modifications (titre, sortie, périodes, conditions, ajout et suppression d'actions) passe par `/ParaNew`, comme la page Paramètres du routeur. Le firmware y remplace *tous* les paramètres, Wi-Fi compris. L'intégration relit donc `parametres.json` juste avant l'écriture, ne change que les actions, puis relit le résultat pour vérifier qu'il a bien été enregistré. Les mots de passe restent en mémoire le temps de l'écriture et ne sont jamais stockés. Les actions précédentes sont gardées dans le stockage de Home Assistant pour permettre l'annulation.

> **Sécurité.** Sur le firmware F1ATB, `/ParaFixe` est servi **sans authentification** et contient les mots de passe Wi-Fi, MQTT et Enphase. L'intégration ne les recopie jamais : ni dans les entités, ni dans le panneau, ni dans les diagnostics. En revanche, toute machine de votre réseau peut les lire directement sur le routeur.

## Règles : changer une action selon des conditions

Une règle remplace une automatisation du type « si la batterie dépasse 94 %, passer le chauffe-eau en demi-sinus avec un seuil à 0 W et 50 % d'ouverture au maximum ». Elle se crée, se modifie et se supprime (administrateurs) dans l'onglet **Règles** du panneau, ou sur la carte de l'intégration (*Paramètres → Appareils et services → Solar Router Manager → Ajouter une règle*). Les deux endroits manipulent les mêmes règles :

- **Action** : l'action du routeur à modifier ;
- **Conditions** : les conditions de Home Assistant (état numérique, état, heure, modèle, et/ou…). La règle commence quand elles sont toutes remplies ;
- **Conditions de fin** (facultatif) : la règle se termine quand elles sont toutes remplies, ce qui permet une hystérésis (début au-dessus de 94 %, fin en dessous de 90 %). Sans elles, la règle se termine dès que les conditions ne sont plus remplies ;
- **Mode pendant la règle** et/ou **période** (numérotée à partir de 1) avec son **seuil**, son **ouverture maximale** ou, pour un relais On/Off, son seuil **Off au-dessus de** ;
- **Remettre les réglages à la fin de la règle** (coché par défaut) : à la fin, l'action retrouve son mode et ses seuils d'avant. Si la case est décochée, le changement est conservé.

Les règles passent par le même transport que les ordres (MQTT si le routeur est abonné, sinon une écriture HTTP). Le routeur n'est écrit qu'au début et à la fin d'une règle : un réglage modifié à la main pendant la règle est conservé jusqu'à sa fin. Les conditions sont vérifiées à chaque changement d'état des entités citées, et toutes les minutes pour les conditions d'heure. Si plusieurs règles visent la même action, elles s'appliquent dans l'ordre où elles ont commencé, et les réglages d'origine ne sont remis qu'à la fin de la dernière. L'état des règles en cours est conservé après un redémarrage de Home Assistant. Une écriture refusée par le routeur est retentée à la vérification suivante. L'onglet **Actions** affiche « règle … en cours » sur les actions concernées. Dans le panneau, les conditions se saisissent avec l'éditeur de conditions de Home Assistant. S'il ne peut pas être chargé, une saisie simplifiée prend le relais : une entité au-dessus de, en dessous de ou égale à une valeur, ou du JSON pour des conditions plus complexes. Le bouton « Annuler la dernière modification » ne tient pas compte des règles.

L'onglet **Règles** affiche l'état de chaque règle :

- **en attente** (bleu) : la règle est valide, mais ses conditions de début ne sont pas remplies. Elle n'a rien changé sur le routeur ;
- **en cours** (ambre) : la règle a commencé et son changement est appliqué à l'action. Elle redevient « en attente » à sa fin ;
- **invalide** (rouge) : la règle ne peut pas être utilisée, par exemple parce qu'une condition est mal formée ou que le changement serait refusé par le routeur (mode ou période inexistants, valeur hors limites). Le motif s'affiche en rouge sous la règle et dans le journal de Home Assistant.

Exemple, équivalent à l'automatisation ci-dessus : action *Chauffe-eau*, condition « état numérique de `sensor.ab2000_09650_soc_level` au-dessus de 94 », mode *Demi-sinus*, période 1, seuil 0 W, ouverture maximale 50 %.

## Développement

```sh
python -m venv .venv && . .venv/bin/activate
pip install -r requirements_test.txt
pytest
ruff check custom_components tests
```

- `custom_components/solar_router_manager/routers/f1atb.py` : client et analyseurs F1ATB, sans dépendance à Home Assistant (le format est relevé dans `Server.ino` et `Stockage.ino` des sources F1ATB).
- `frontend/solar-router-manager.js` : panneau et carte, un seul fichier JavaScript sans dépendance, qui affiche l'instantané envoyé par le WebSocket `solar_router_manager/subscribe`.
