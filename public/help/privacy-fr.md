# Confidentialité

Informer fonctionne sur un serveur choisi par vous ou votre organisation. Le développeur d'Informer n'en reçoit rien : ni mesure d'audience, ni publicité, ni rapport de plantage automatique. La personne qui gère le serveur décide qui y accède et répond des données qu'il contient.

## Ce qui se trouve sur le serveur

| Quoi | Où | Combien de temps |
| --- | --- | --- |
| Documents, images, réglages et leur historique | `docs.git` | Jusqu'à la suppression de tout. Retirer un document ne retire pas ses anciennes versions. |
| Le nom saisi à la connexion, sur chacune de vos modifications | `docs.git` | Aussi longtemps que l'historique |
| Les commentaires de relecture avec le nom de leur auteur | `comments.json` | Jusqu'à la suppression de la branche dans l'application. L'y fusionner la supprime aussi, sauf si quelqu'un y a ajouté quelque chose entre-temps. |
| Les collaborateurs : nom, rôle, un mot de passe brouillé qu'on ne peut pas relire, et le numéro de chaque compte relié | `auth.json` | Jusqu'au retrait de la personne par un administrateur |
| Qui a créé une branche | `owners.json` | Jusqu'à la suppression de la branche dans l'application. L'y fusionner la supprime aussi, sauf si quelqu'un y a ajouté quelque chose entre-temps. |
| Les agents : nom, limites, qui les a connectés, leur dernière utilisation et une empreinte de leurs secrets | `auth.json` | Jusqu'à la déconnexion de l'agent |
| Ce que les agents ont fait : heure, nom de l'agent, document, branche, mots recherchés et raison d'un refus, avec son adresse réseau si c'était la raison | `activity` | 30 jours, et jusqu'à 2 de plus avant la suppression du fichier de ce jour |
| L'endroit où le site statique est déployé, avec son jeton d'accès | `deploy.json` | Jusqu'à ce qu'un administrateur choisisse **Oublier**, ou que tout soit supprimé |
| L'adresse réseau et le nom saisi avec un mot de passe incorrect | En mémoire seulement | 15 minutes, ou jusqu'au redémarrage du serveur |

À côté de votre nom, git a besoin d'une adresse. Informer en invente une à partir du nom, terminée par `informer.local`. Il ne demande jamais la vraie.

Si le serveur n'a pas de mot de passe, il utilise le nom du compte de l'ordinateur sous lequel il tourne.

## Ce qui se trouve dans votre navigateur

- Un cookie qui vous garde connecté pendant sept jours. Il contient votre nom ou votre numéro dans la liste des collaborateurs et la date de fin, signés pour que personne ne les change.
- Votre disposition, votre langue, vos couleurs et les dossiers fermés. Ils restent dans ce navigateur.

Pendant la connexion avec un compte d'ailleurs, comme Google, un second cookie dure dix minutes. Il garantit que la réponse vous est destinée.

La personne qui lit le site publié ne reçoit aucun cookie. Seul le choix clair ou sombre est gardé, dans son propre navigateur.

## Ce qui quitte le serveur

- **Rechercher des mises à jour** demande à GitHub la liste des versions. C'est désactivé tant que vous n'appuyez pas sur le bouton ou n'activez pas la recherche quotidienne. GitHub voit l'adresse du serveur.
- **Journal des modifications** demande la même liste quand quelqu'un ouvre la page.
- La connexion avec GitHub, Google, Microsoft, GitLab, Discord ou un autre fournisseur ouvre sa page dans votre navigateur, si un administrateur l'a activée. Le serveur lui demande ensuite quel compte s'est connecté et ne garde que son numéro. Sur GitHub, il lit aussi le nom public. Il ne demande ni votre adresse ni vos contacts, et ne garde aucun jeton.
- **Signaler un bug** ouvre GitHub dans votre navigateur avec la version, votre navigateur et le type de la dernière erreur déjà remplis. Rien n'est envoyé avant que vous l'envoyiez, et le rapport est public.
- **Déployer le site statique** envoie tout ce que les visiteurs peuvent lire au dépôt git indiqué par un administrateur, avec son jeton d'accès. Cela n'arrive que lorsqu'un administrateur appuie sur le bouton. Ce que l'hébergeur de ce dépôt conserve dépend de lui.
- Un agent que vous connectez peut lire tous les documents et toutes les branches, sauf si vous le limitez à certains dossiers. Ce que son fournisseur fait du texte dépend de ce fournisseur.
- Une image qu'un document charge depuis un autre site révèle à ce site l'adresse de chaque lecteur.

Si `main` est publique, toute personne qui peut joindre le serveur peut lire ses documents. Il en va de même pour toute autre branche qu’un administrateur a rendue publique.

## Voir, emporter ou supprimer les données

**Réglages**, **Données** exporte les documents et les réglages, et peut supprimer tous les documents, leur historique, les branches, les commentaires, les agents et leur activité. Les collaborateurs et les méthodes de connexion restent : retirez-les dans **Réglages**, **Sécurité**. Seuls les administrateurs voient ces deux pages. Une copie de `docs.git` contient tout l'historique. Pour retirer un nom ou un texte précis de l'historique, la personne qui gère le serveur doit le réécrire avec git.
