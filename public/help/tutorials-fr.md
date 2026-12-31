# Tutoriels

## Modifier un document et le faire relire

1. Ouvrez un document et choisissez **Modifier**. Les contributeurs voient **Suggérer une modification** à la place. Le texte est à gauche, le résultat à droite.
2. Changez une phrase, puis choisissez **Enregistrer**.
3. Dites ce que vous avez changé. Sous **Mode d'enregistrement**, choisissez **Envoyer en relecture**. Sur `main`, les contributeurs n'ont pas ce choix : leurs modifications partent toujours en relecture.
4. Choisissez **Envoyer en relecture** en bas. Vous êtes maintenant dans la relecture : les lignes vertes sont nouvelles, les rouges ont disparu. Vos collègues la trouvent sous [Relectures](#/reviews).
5. Un éditeur choisit **Fusionner dans main**. L'[Arbre des versions](#/tree) s'ouvre et montre votre branche qui rejoint `main`.

## Inviter un collègue

1. En tant qu'administrateur, allez dans [Réglages, Sécurité](#/settings/security).
2. Sous **Collaborateurs**, saisissez un nom, choisissez un rôle, puis **Ajouter un collaborateur**. **Contributeur** convient à la plupart : ils suggèrent, un éditeur fusionne.
3. Copiez le lien et envoyez-le à cette personne seulement. La première personne qui l'utilise choisit un mot de passe, ou relie un compte comme Google si vous l'avez activé.
4. Pour changer ce que quelqu'un peut faire, choisissez un autre rôle dans la liste. Il compte tout de suite.

## Laisser un agent proposer une modification

1. Allez dans [Réglages, Agents](#/settings/agents) et copiez la commande pour Claude Code, ou le texte pour les autres clients. Les contributeurs, éditeurs et admins peuvent le faire.
2. Lancez l'agent et connectez-vous à Informer depuis celui-ci. Dans Claude Code, tapez `/mcp`. Une page s'ouvre ici : vérifiez qui demande, puis choisissez **Autoriser**. Sans `https` ou sans navigateur, utilisez **Créer un jeton**.
3. Demandez à l'agent : « Lis le document Welcome dans Informer et propose un premier paragraphe plus clair. »
4. Un nombre apparaît à côté de **Relectures**. Ouvrez la relecture pour voir la modification. Une marque carrée signale un agent, une marque ronde une personne.
5. Pas encore bon ? Écrivez ce que vous voulez sous **Commentaires** et demandez à l'agent de les lire. Quand tout est bon, choisissez **Fusionner dans main**.

## Publier un site et garder une version

1. Allez dans [Réglages, Site](#/settings/site), activez **Public** à côté de `main` et choisissez **Publier**. Toute personne ayant accès au serveur peut maintenant lire `main` sans se connecter.
2. Ouvrez l'adresse qui se termine par `/docs` pour voir le site.
3. De retour dans les réglages, sous **Versions**, saisissez `1.0` et choisissez **Enregistrer main comme version**.
4. Modifiez un document sur `main`. Le site montre le nouveau texte, et `/docs/@1.0` montre toujours l'ancien.
5. Pour retirer le site, désactivez **Public** à côté de `main` et des autres branches publiques.
6. Pour montrer une branche pas encore fusionnée, activez **Public** à côté d’elle. **Aperçu** montre d’abord ses pages.
7. Pour héberger le site sans Informer, saisissez son adresse sous **Site statique**. **Exporter le site statique** télécharge les fichiers, et **Déployer le site statique** les envoie vers une branche git que GitHub Pages peut afficher.

## Donner votre style au site publié

1. En tant qu'administrateur, allez dans [Réglages, Aperçu](#/settings/preview). L'exemple en haut montre le site tel qu'il serait.
2. Sous **Logo et nom**, choisissez **Choisir un fichier** à côté de **Logo** et prenez une image.
3. Sous **Couleurs**, choisissez un **Jeu de couleurs**. Choisissez **Sombre** sous l'exemple pour voir l'autre mode.
4. Sous **Barres**, mettez la **Barre supérieure** sur toute la fenêtre et ajoutez une ligne sous **Liens de la barre supérieure**, par exemple `Blog https://example.com/blog`.
5. Choisissez **Enregistrer**, puis **Ouvrir l’aperçu**. Si le site est publié, les visiteurs voient aussitôt le nouveau style.

## Modifier la barre latérale

1. En tant qu'administrateur, allez dans [Réglages, Barre latérale](#/settings/sidebar). La barre latérale à côté de la page change pendant vos essais.
2. Sous **Couleurs**, choisissez un **Fond**. Le texte et les lignes s'adaptent pour rester lisibles. **Réinitialiser** rétablit une couleur.
3. Sous **Entrées**, décochez ce qui ne sert pas et déplacez le reste avec les flèches.
4. Ajoutez les adresses utiles à votre équipe sous **Liens personnels**, une par ligne.
5. Choisissez **Enregistrer**. Tout le monde reçoit la nouvelle barre latérale.
