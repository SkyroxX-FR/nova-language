# Commandes Nova

Cette page présente les commandes principales. La [référence exhaustive](../docs/COMMANDES.md) énumère aussi les fonctions intégrées, les méthodes, les modules et leurs signatures. Depuis un terminal, `nova commands` l’affiche et `nova commands texte` recherche un terme. Dans Nova, `:commands` ouvre ce guide.

## Terminal

| Commande | Utilisation |
| --- | --- |
| `nova fichier.nova` | Exécuter un programme. |
| `nova run fichier.nova -- arg1 arg2` | Exécuter un programme et lui passer des arguments. |
| `nova -c "print(2 + 2)"` | Exécuter du code directement. |
| `nova` ou `nova repl` | Ouvrir le REPL interactif. |
| `nova shell` | Ouvrir le REPL avec navigation de dossiers. |
| `nova check fichier.nova` | Vérifier les erreurs détectables avant l’exécution. |
| `nova fmt fichier.nova` | Formater le fichier; `--check` vérifie sans écrire. |
| `nova doc fichier.nova` | Afficher les fonctions et variables documentées. |
| `nova init dossier` | Créer un projet de départ. |
| `nova examples` | Lister les exemples inclus. |
| `nova examples bonjour` | Lancer un exemple inclus depuis n’importe quel dossier. |
| `nova commands [mot]` | Afficher ou rechercher dans le guide des commandes. |
| `nova --help` | Afficher l’aide. |
| `nova --version` | Afficher la version installée. |

## Dossiers

| Commande | Utilisation |
| --- | --- |
| `nova pwd` | Afficher le dossier courant du terminal parent. |
| `nova ls [dossier]` | Lister un dossier. |
| `nova tree [dossier] --depth 2` | Afficher une arborescence. |
| `nova cd dossier` | Ouvrir le shell Nova dans le dossier. |

Ces commandes de navigation de Nova n’altèrent pas le dossier du PowerShell ou de CMD parent.

## Paquets locaux et compilation

| Commande | Utilisation |
| --- | --- |
| `nova pkg init` | Créer la configuration des paquets locaux. |
| `nova pkg add nom chemin` | Déclarer un paquet local. |
| `nova pkg list` | Voir les paquets déclarés. |
| `nova pkg install` | Vérifier les références locales et écrire le fichier de verrouillage. |
| `nova build fichier.nova` | Compiler le sous-ensemble pris en charge en C++17. |
| `nova emit-cpp fichier.nova` | Générer le C++ sans lancer de compilateur. |

Les commandes `build` et `emit-cpp` ne prennent pas en charge l’intégralité du langage. `build` demande un compilateur C++17 installé.

## Shell interactif Nova

- `:pwd`, `:ls`, `:tree` : consulter le dossier courant.
- `:cd dossier`, `:cd ..`, `:cd -`, `:up [n]`, `:back` : naviguer dans le processus Nova.
- `:mkdir dossier` : créer un dossier.
- `:commands` : afficher la référence complète.
- `:clear` : nettoyer l’écran.
- `:q` : quitter le shell.

## Fonctions dans un programme

Les fonctions globales communes comprennent `print`, `input`, `len`, `str`, `int`, `float`, `bool`, `type`, `range`, `map`, `filter`, `reduce`, `enumerate`, `zip`, `sum`, `min`, `max`, `abs`, `round`, `readText`, `writeText`, `readJson`, `writeJson`, `pwd`, `cd`, `ls`, `tree` et `parallelMap`.

La page exhaustive liste toutes les commandes et fonctions réellement disponibles dans cette version. Utilise-la comme référence lorsque tu cherches une signature précise.
