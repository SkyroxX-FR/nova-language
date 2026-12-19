# Nova

**Nova est un petit langage de programmation expérimental**, interprété par Node.js et conçu pour être agréable à lire. Il accepte une syntaxe classique avec accolades et une syntaxe à indentation inspirée de Python.

> Nova est encore en développement. Sa syntaxe ressemble parfois à Python ou JavaScript, mais Nova ne peut pas exécuter directement tous leurs programmes.

## Démarrage rapide sous Windows

1. Installe [Node.js 22 ou plus récent](https://nodejs.org/).
2. Télécharge ce dépôt avec le bouton **Code → Download ZIP**, puis décompresse-le, ou clone-le avec Git.
3. Dans le dossier Nova, double-clique sur `Installer Nova.exe` (ou `Installer Nova.cmd`).
4. Ferme et rouvre ton terminal. Depuis n’importe quel dossier, essaie :

```powershell
nova --version
nova examples bonjour
```

Tu peux aussi ouvrir `Lancer Nova.cmd` pour utiliser le menu graphique. Le guide de démarrage en texte brut est dans [README.txt](README.txt).

### Lancer Nova sans installation

Avec Node.js 22 ou plus récent, ouvre un terminal dans le dossier du projet :

```powershell
node nova.mjs run examples/bonjour.nova
node nova.mjs check examples/python_style.nova
```

## Un premier programme

Crée un fichier `bonjour.nova` :

```python
def saluer(nom: string) -> string:
    return f"Bonjour {nom} !"

print(saluer("Nova"))
```

Puis lance-le :

```powershell
nova bonjour.nova
```

Nova accepte aussi sa syntaxe classique :

```nova
fn addition(a: number, b: number) -> number {
    return a + b
}

print(addition(20, 22))
```

## Ce que Nova sait faire

- Exécuter un fichier `.nova`, passer des arguments et utiliser un REPL.
- Vérifier la syntaxe, certains noms, types et imports avec `nova check`.
- Importer des modules Nova locaux et utiliser des modules standard intégrés.
- Manipuler listes, objets, fichiers, chemins, texte, JSON et nombres.
- Lancer plusieurs tâches asynchrones et répartir certains calculs avec `parallelMap`.
- Générer du C++17 et compiler un sous-ensemble des programmes Nova avec `nova build` et un compilateur C++ installé.
- Installer Nova et ajouter la commande `nova` au PATH utilisateur avec l’assistant Windows.

## Commandes courantes

| Besoin | Commande |
| --- | --- |
| Exécuter un programme | `nova mon_fichier.nova` |
| Vérifier un programme | `nova check mon_fichier.nova` |
| Formater un programme | `nova fmt mon_fichier.nova` |
| Démarrer un projet | `nova init mon_projet` |
| Ouvrir le REPL | `nova` ou `nova shell` |
| Voir les commandes | `nova commands` |
| Trouver un exemple | `nova examples` |
| Compiler le sous-ensemble natif | `nova build mon_fichier.nova` |

La référence exhaustive est dans [COMMANDES.md](docs/COMMANDES.md) et dans [COMMANDES.txt](COMMANDES.txt). Pour les explications, consulte [Installation](docs/INSTALLATION.md), [Syntaxe](docs/SYNTAXE.md), [Modules et paquets](docs/MODULES.md) et les [pages du Wiki](wiki/Home.md).

## Arborescence

```text
Nova/
├── nova.mjs                 Interpréteur et commandes Nova
├── nova.cmd                 Lanceur Windows
├── Installer Nova.exe       Assistant graphique d’installation Windows
├── Installer Nova.cmd       Source/script de l’installation Windows
├── Desinstaller Nova.cmd    Désinstallation Windows
├── NovaSetup.cs             Source de l’assistant Windows
├── Lancer Nova.cmd          Menu de démarrage Windows
├── examples/                Programmes Nova d’exemple
├── docs/                    Guides du dépôt
├── wiki/                    Sources des pages du Wiki GitHub
├── scripts/                 Génération de la page des commandes
├── COMMANDES.txt            Référence utilisable depuis Nova
└── README.txt               Guide en texte brut
```

## Développement

Prérequis : Node.js 22 ou plus récent. Nova n’a pas de dépendance npm externe.

```powershell
npm start -- --version
npm run example
```

Pour contribuer, lire [CONTRIBUTING.md](CONTRIBUTING.md). Les fonctionnalités encore expérimentales et leurs limites sont décrites dans le guide de [syntaxe](docs/SYNTAXE.md).

## Licence

Nova est distribué sous licence MIT. Voir [LICENSE](LICENSE).
