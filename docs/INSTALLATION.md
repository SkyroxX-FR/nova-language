# Installer Nova sous Windows

## Prérequis

L’interpréteur actuel utilise Node.js 22 ou plus récent. Télécharge Node.js depuis [nodejs.org](https://nodejs.org/). L’installateur Nova ne télécharge pas Node.js automatiquement.

## Installation depuis le dépôt

1. Télécharge le dépôt en ZIP depuis GitHub et décompresse-le, ou utilise Git pour le cloner.
2. Ouvre le dossier décompressé et double-clique sur `Installer Nova.exe`. Le script `Installer Nova.cmd` est une autre façon de démarrer l’assistant.
3. Choisis l’emplacement et les options proposées, puis termine l’installation.
4. Ferme les fenêtres de CMD ou PowerShell déjà ouvertes et ouvre-en une nouvelle.
5. Vérifie l’installation avec `nova --version`.

L’installation est faite pour le compte Windows courant et ne demande pas les droits administrateur. Le menu `Lancer Nova.cmd` peut aussi démarrer Nova depuis le dossier téléchargé sans ouvrir manuellement un terminal.

## Utiliser la commande `nova`

Une fois l’installation terminée, `nova` fonctionne depuis n’importe quel dossier :

```powershell
nova examples
nova examples bonjour
nova C:\MesProjets\bonjour.nova
```

Les chemins relatifs d’un programme personnel sont résolus depuis le dossier courant du terminal. Pour exécuter les exemples fournis avec Nova depuis ailleurs, utilise `nova examples nom`.

## Désinstallation

Dans Windows, ouvre **Paramètres → Applications → Applications installées**, sélectionne Nova et lance la désinstallation. Tu peux aussi exécuter `Desinstaller Nova.cmd` dans le dossier d’installation. L’assistant demande confirmation et retire les fichiers enregistrés par Nova.

## Dépannage

### `nova` n’est pas reconnu

Ferme le terminal ouvert avant l’installation, puis ouvre une nouvelle fenêtre. Si le message persiste, relance l’installateur et vérifie que l’option d’ajout au PATH est sélectionnée.

### Node.js est introuvable ou trop ancien

Installe Node.js 22 ou plus récent depuis [nodejs.org](https://nodejs.org/), puis rouvre le terminal. La commande `node --version` affiche la version détectée.

### Nova ne trouve pas mon fichier

Vérifie le chemin. Depuis `C:\Users\toi`, `nova examples\bonjour.nova` cherche un dossier `examples` dans ce répertoire. Pour exécuter un exemple fourni avec Nova depuis n’importe où, écris `nova examples bonjour`.

### Compiler en natif échoue

La génération C++ nécessite un compilateur C++17 (`clang++` ou `g++`) accessible dans le PATH. `nova emit-cpp fichier.nova` génère seulement le C++ et peut être utilisé sans compilateur.
