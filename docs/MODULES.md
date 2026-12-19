# Modules et paquets Nova

## Modules locaux

Un import local peut référencer un autre fichier Nova :

```nova
import { addition } from "./calculs.nova"

print(addition(20, 22))
```

Nova accepte également `import module`, `import module as alias` et `from module import nom`. Les chemins locaux sont résolus à partir du programme qui importe le module.

## Modules standards

Nova inclut des modules pour les mathématiques (`math`), JSON (`json`), hasard (`random`), temps (`time`), chemins (`path`), système (`os`, `sys`), fichiers (`fs`), expressions régulières (`re`), statistiques (`statistics`), URL (`url`), hachage et identifiants (`crypto`), texte (`string`), collections (`collections`), console (`console`) et vérifications (`checks`). Ils sont fournis avec Nova et ne nécessitent aucune installation.

La page exhaustive des fonctions est [COMMANDES.md](COMMANDES.md), avec la version texte [COMMANDES.txt](../COMMANDES.txt).

## Paquets locaux

Le gestionnaire actuel travaille avec des dépendances locales déclarées dans `nova.package.json`. Il ne télécharge pas de paquets depuis un registre en ligne.

```powershell
nova pkg init
nova pkg add calculs .\calculs.nova
nova pkg list
nova pkg install
```

`nova pkg install` vérifie les références déclarées et écrit `nova.lock.json`. Garde ce fichier de verrouillage avec le projet afin de conserver l’état des dépendances locales.

## Créer un projet

```powershell
nova init mon_projet
cd mon_projet
nova main.nova
```

Le projet généré contient un fichier de départ et sa configuration Nova.
