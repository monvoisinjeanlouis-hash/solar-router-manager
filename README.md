# Solar Router Manager

Intégration Home Assistant pour les routeurs solaires **F1ATB** (RMS sur ESP32, firmware officiel **17.x**, testé sur le format de la 17.16). Elle lit le routeur en local, sans cloud ni modification du firmware, et ajoute :

- un **panneau latéral** « Routeur solaire » : vue d'ensemble en direct, planning 24 h de chaque action, et toute la configuration du routeur ;
- une **carte Lovelace** `solar-router-manager-card` : mêmes informations en plus compact ;
- des **capteurs** : puissance réseau, énergies soutirée/injectée (jour et total), seconde sonde, températures, ouverture et heures équivalentes de chaque action, tarif, signal Wi-Fi, durée de fonctionnement.

## Installation

### HACS (dépôt personnalisé)
1. HACS → menu ⋮ → *Dépôts personnalisés* → `https://github.com/monvoisinjeanlouis-hash/solar-router-manager`, catégorie *Intégration*.
2. Installez **Solar Router Manager**, puis redémarrez Home Assistant.

### Manuelle
Copiez `custom_components/solar_router_manager` dans le dossier `config/custom_components/` de Home Assistant, puis redémarrez.

### Configuration
*Paramètres → Appareils et services → Ajouter une intégration → Solar Router Manager*, puis saisissez l'adresse IP (ou le nom d'hôte) du routeur et choisissez la **source des données en direct** :

- **HTTP** : Home Assistant interroge le serveur web du routeur (intervalle réglable, 10 s par défaut).
- **MQTT** : Home Assistant écoute le JSON que le routeur publie, sans aucune requête vers l'ESP32. Il faut que le MQTT soit activé dans le routeur (période d'envoi supérieure à 0) et que l'intégration MQTT soit configurée dans Home Assistant. Les topics se déduisent de la configuration du routeur (`<préfixe état>/<nom appareil>_state` et `…/Available`) : il n'y a rien à saisir.

Dans les deux modes, la configuration du routeur est lue en HTTP au démarrage, toutes les 30 min et via le bouton ⟳ du panneau.

Les options permettent de changer de mode, de régler l'intervalle HTTP, de créer ou non les capteurs et d'afficher ou masquer le panneau latéral.
En MQTT, la création des capteurs est désactivée par défaut, car l'auto-découverte du routeur crée déjà les siens : le panneau et la carte fonctionnent sans eux.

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

Avec l'intervalle par défaut, le mode HTTP envoie environ 12 requêtes par minute. À titre de comparaison, la page d'accueil du routeur ouverte dans un navigateur en envoie environ 47. En mode MQTT, il n'y a qu'une requête toutes les 30 minutes.

L'intégration ne fait que lire : elle n'envoie aucun ordre au routeur.

> **Sécurité.** Sur le firmware F1ATB, `/ParaFixe` est servi **sans authentification** et contient les mots de passe Wi-Fi, MQTT et Enphase. L'intégration ne les recopie jamais : ni dans les entités, ni dans le panneau, ni dans les diagnostics. En revanche, toute machine de votre réseau peut les lire directement sur le routeur.

## Développement

```sh
python -m venv .venv && . .venv/bin/activate
pip install -r requirements_test.txt
pytest
ruff check custom_components tests
```

- `custom_components/solar_router_manager/routers/f1atb.py` : client et analyseurs F1ATB, sans dépendance à Home Assistant (le format est relevé dans `Server.ino` et `Stockage.ino` des sources F1ATB).
- `frontend/solar-router-manager.js` : panneau et carte, un seul fichier JavaScript sans dépendance, qui affiche l'instantané envoyé par le WebSocket `solar_router_manager/subscribe`.
