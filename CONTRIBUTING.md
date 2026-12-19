# Contribuer à Nova

Merci de vouloir améliorer Nova. Les changements proposés peuvent concerner le langage, les exemples, l’installateur ou la documentation.

## Préparer son environnement

- Windows et Node.js 22 ou plus récent sont nécessaires pour l’installateur et le lanceur actuels.
- Le cœur de Nova est écrit en JavaScript et ne requiert pas de paquet npm externe.
- Pour `nova build`, installer aussi un compilateur C++17 tel que `clang++` ou `g++`.

## Proposer un changement

1. Ouvrir une issue pour décrire un problème ou une amélioration importante.
2. Créer une branche avec un nom court et explicite.
3. Modifier le code, ajouter ou mettre à jour un exemple, et actualiser les guides concernés.
4. Décrire le comportement attendu et les vérifications faites dans la pull request.

Pour un problème, indiquer la version de Nova, la version de Node.js, le système utilisé, la commande lancée et le message obtenu. Retirer les informations personnelles des journaux avant de les publier.

## Style du projet

- Garder les exemples Nova courts et autonomes lorsque possible.
- Conserver les commandes, signatures et noms de fonctions cohérents dans `COMMANDES.txt`, `docs/COMMANDES.md` et `wiki/Commandes.md`.
- Mettre à jour `CHANGELOG.txt` pour une évolution visible de l’utilisateur.
- Ne pas ajouter de dépendance externe sans expliquer son utilité.

## Licence des contributions

Toute contribution intégrée au dépôt sera publiée sous la licence MIT du projet.
