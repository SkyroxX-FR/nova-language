# Installer Nova sous Windows

## Prérequis

Nova a besoin de Node.js 22 ou plus récent. Télécharge Node.js sur [nodejs.org](https://nodejs.org/), puis vérifie la version dans un nouveau terminal avec `node --version`.

## Installer

1. Télécharge le dépôt depuis GitHub avec **Code → Download ZIP**, puis décompresse le fichier. Tu peux aussi cloner le dépôt avec Git.
2. Ouvre le dossier Nova et double-clique sur `Installer Nova.exe` ou `Installer Nova.cmd`.
3. Suis les étapes de l’assistant pour choisir l’emplacement et les options proposées.
4. Ferme les fenêtres de terminal déjà ouvertes et ouvre-en une nouvelle.
5. Essaie `nova --version`, puis `nova examples bonjour`.

L’installateur ajoute Nova au PATH du compte Windows courant; il n’a pas besoin des droits administrateur. Node.js doit être installé séparément.

## Menu de lancement

Double-clique sur `Lancer Nova.cmd` pour ouvrir le menu qui donne accès aux exemples, à la référence des commandes et au shell Nova.

## Désinstaller

Ouvre **Paramètres Windows → Applications → Applications installées**, sélectionne Nova et lance la désinstallation. Tu peux aussi démarrer `Desinstaller Nova.cmd` dans son dossier d’installation. L’assistant confirme l’action avant de retirer les fichiers installés.

Voir aussi [Dépannage](Depannage) si la commande n’est pas trouvée.
