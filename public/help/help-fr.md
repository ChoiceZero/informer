# Aide

Première visite ? Les [tutoriels](#/tutorials) prennent quelques minutes chacun.

## Raccourcis

| Touche | Effet |
| --- | --- |
| `Ctrl K` | Rechercher un document ou lancer une commande. Sur Mac, utilisez `⌘` au lieu de `Ctrl`. |
| `E` | Modifier le document ouvert |
| `Ctrl S` | Enregistrer pendant la modification |
| `[` et `]` | Afficher ou masquer les panneaux de gauche et de droite |
| `/` | Rechercher sur le site publié |

## Tâches courantes

- **Modifier** change le document ouvert. En enregistrant, les éditeurs choisissent **Valider dans main** ou **Envoyer en relecture**. Les contributeurs voient **Suggérer une modification**, et ce qu'ils enregistrent part toujours en relecture.
- **Aperçu**, à gauche, montre les documents tels que les lecteurs les voient. **Modifier cette page**, en bas de sa liste, ramène ici.
- Collez ou déposez une image dans l'éditeur pour l'ajouter. Elle est enregistrée avec le texte.
- **Renommer ou déplacer** se trouve dans le menu à trois points. Sur un site publié, l'ancienne adresse continue de fonctionner.
- Pour retrouver un ancien texte, ouvrez **Arbre des versions**, choisissez la version, puis **Restaurer**.
- Faites glisser un panneau par son titre pour le déplacer. **Réglages**, **Disposition** propose les mêmes choix en listes.
- **Réglages**, **Apparence** change le nom, le logo et les couleurs pour tout le monde.
- **Réglages**, **Barre latérale** change les couleurs, les tailles, les entrées et les liens de la barre latérale.
- **Réglages**, **Aperçu** change le site publié : logo, jeu de couleurs, barres, panneaux, liens et le HTML de la page. Un exemple montre le résultat avant l’enregistrement.
- **Réglages**, **Sécurité** ajoute des collaborateurs, fixe ce que chacun peut faire et choisit les modes de connexion. Seuls les administrateurs la voient.
- **Réglages**, **Données** enregistre tout le contenu de main dans un fichier, relit un tel fichier ou supprime tout.
- **Statistiques**, dans le menu à votre nom, montre les modifications par semaine et les documents inchangés depuis le plus longtemps.
- **Rechercher des mises à jour**, dans [À propos d'Informer](#/about), demande à GitHub s'il existe une version plus récente. **Réglages**, **Site** permet de le faire chaque jour.

## En cas de problème

### Quelqu'un d'autre a enregistré le document avant vous

Votre texte est toujours dans l'éditeur. Enregistrez à nouveau, choisissez **Envoyer en relecture**, puis fusionnez les deux versions dans la relecture.

### Une branche est en conflit avec main

Ouvrez sa relecture et choisissez **Mettre à jour depuis main**. Le document montre alors les deux textes entre `<<<<<<<` et `>>>>>>>`. Gardez ce que vous voulez, supprimez les marques, enregistrez et fusionnez.

### Votre session a expiré

Une connexion dure sept jours. Reconnectez-vous dans un autre onglet, puis revenez enregistrer.

### Je ne peux pas modifier un document

Votre rôle est affiché à côté de votre nom, en bas à gauche. Les lecteurs lisent, les contributeurs suggèrent, les éditeurs valident dans `main` et fusionnent, les administrateurs gèrent aussi l'espace. Un administrateur peut changer votre rôle.

### J'ai oublié mon mot de passe

Demandez un **Nouveau lien** à un administrateur. Il permet de choisir un autre mot de passe et fonctionne une semaine. Les administrateurs sans autre accès utilisent `INFORMER_PASSWORD`, défini par la personne qui gère le serveur, avec un nom qu'aucun collaborateur ne porte. Le changer déconnecte ceux qui l'ont utilisé.

### Un agent ne peut pas se connecter

Son jeton a peut-être été supprimé. Créez-en un autre dans **Réglages**, **Agents**. Les agents écrivent dans toutes les branches sauf `main` : un refus d'écriture sur `main` est donc normal.

### Le serveur est injoignable

Le texte ouvert n'est pas perdu. Laissez l'onglet ouvert et enregistrez à nouveau quand le serveur est de retour.

## Où sont vos données

Tout se trouve sur le serveur qui exécute Informer, dans son dossier de données : les documents et leur historique dans `docs.git`, les commentaires de relecture dans `comments.json`, l'auteur de chaque branche dans `owners.json`, les collaborateurs et les jetons des agents dans `auth.json`. Votre disposition, votre langue et vos couleurs sont conservées dans ce navigateur.

[Confidentialité](#/privacy) indique ce qui est conservé, combien de temps, et ce qui quitte le serveur.

## Signaler un bug

[À propos d'Informer](#/about) contient un bouton qui ouvre un rapport où votre version est déjà indiquée.
