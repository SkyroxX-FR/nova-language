# Dépannage

## `nova` n’est pas reconnu

Après l’installation, ferme les anciens terminaux et ouvre une nouvelle fenêtre. Si le problème persiste, relance l’installateur et confirme l’ajout au PATH de ton utilisateur.

## Node.js est introuvable

Nova demande Node.js 22 ou plus récent. Installe-le depuis [nodejs.org](https://nodejs.org/) et vérifie avec `node --version` dans un nouveau terminal.

## `ENOENT: no such file or directory`

Nova résout un chemin relatif depuis le dossier courant du terminal. `nova examples\bonjour.nova` depuis `C:\Users\toi` cherche `C:\Users\toi\examples\bonjour.nova`. Utilise `nova examples bonjour` pour lancer l’exemple inclus depuis n’importe où, ou déplace-toi dans ton projet avant de lancer ton propre fichier.

## Un bloc indenté ne démarre pas

Vérifie que les lignes du bloc utilisent une indentation cohérente et que la ligne qui l’ouvre se termine par `:`. `nova check fichier.nova` peut afficher l’emplacement de certaines erreurs.

## Le compilateur C++ n’est pas détecté

`nova build` requiert `clang++` ou `g++` en C++17 dans le PATH. Pour générer seulement le fichier C++, utilise `nova emit-cpp fichier.nova`.

## La navigation ne modifie pas PowerShell ou CMD

Le shell Nova tourne dans un processus enfant. `:cd` change uniquement son dossier. Tape `:q`, puis utilise `cd` dans PowerShell ou `cd /d chemin` dans CMD.
