# Tutoriels

## Modifier un document et le faire relire

1. Ouvrez un document et choisissez **Modifier**. Le texte est à gauche, le résultat à droite.
2. Changez une phrase, puis choisissez **Enregistrer**.
3. Dites ce que vous avez changé. Sous **Enregistrer dans**, choisissez **Nouvelle branche** et donnez-lui un nom, par exemple `docs/premier-changement`.
4. Enregistrez. Vous êtes maintenant dans la relecture : les lignes vertes sont nouvelles, les rouges ont disparu. Vos collègues la trouvent sous [Relectures](#/reviews).
5. Choisissez **Fusionner dans main**. L'[Arbre des versions](#/tree) s'ouvre et montre votre branche qui rejoint `main`.

## Laisser un agent proposer une modification

1. Allez dans [Réglages, Agents](#/settings/agents), saisissez un nom comme `Claude` et choisissez **Créer un jeton**.
2. Copiez la commande pour Claude Code et lancez-la dans un terminal. Pour les autres clients, copiez le second texte dans leurs réglages MCP. Le jeton n'est affiché qu'une fois.
3. Demandez à l'agent : « Lis le document Welcome dans Informer et propose un premier paragraphe plus clair. »
4. Un nombre apparaît à côté de **Relectures**. Ouvrez la relecture pour voir la modification. Une marque carrée signale un agent, une marque ronde une personne.
5. Pas encore bon ? Écrivez ce que vous voulez sous **Commentaires** et demandez à l'agent de les lire. Quand tout est bon, choisissez **Fusionner dans main**.

## Publier un site et garder une version

1. Allez dans [Réglages, Site](#/settings/site) et choisissez **Publier**. Toute personne ayant accès au serveur peut maintenant lire `main` sans se connecter.
2. Ouvrez l'adresse qui se termine par `/docs` pour voir le site.
3. De retour dans les réglages, sous **Versions**, saisissez `1.0` et choisissez **Enregistrer main comme version**.
4. Modifiez un document sur `main`. Le site montre le nouveau texte, et `/docs/@1.0` montre toujours l'ancien.
5. Pour retirer le site, choisissez **Dépublier**.
