# Modules et paquets

## Imports de fichiers locaux

```nova
import { addition } from "./calculs.nova"

print(addition(40, 2))
```

Nova accepte aussi `import module`, `import module as alias` et `from module import nom`. Les chemins sont résolus depuis le fichier qui effectue l’import.

## Modules standard

Modules intégrés : `math`, `json`, `random`, `time`, `path`, `os`, `sys`, `fs`, `re`, `statistics`, `url`, `crypto`, `string`, `collections`, `console` et `checks`. Aucun téléchargement n’est nécessaire.

## Gestionnaire de paquets actuel

Le gestionnaire est local : il lit les dépendances décrites dans `nova.package.json`, vérifie les chemins et produit `nova.lock.json`. Il ne se connecte pas à un registre en ligne.

```powershell
nova pkg init
nova pkg add calculs .\calculs.nova
nova pkg list
nova pkg install
```

Pour créer la structure de base d’un projet, utilise `nova init nom_du_projet`.
