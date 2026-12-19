# Premiers pas

## Créer un fichier

Crée `bonjour.nova` avec cette fonction en style à indentation :

```python
def saluer(nom: string) -> string:
    return f"Bonjour {nom} !"

saluer("Nova")
```

Affiche la valeur avec `print` :

```python
def saluer(nom: string) -> string:
    return f"Bonjour {nom} !"

print(saluer("Nova"))
```

Dans PowerShell ou CMD, place-toi dans le dossier du fichier puis lance :

```powershell
nova bonjour.nova
```

Pour vérifier le fichier sans l’exécuter :

```powershell
nova check bonjour.nova
```

## Exemples inclus

`nova examples` liste les exemples disponibles. `nova examples python_style` lance l’exemple en syntaxe proche de Python; `nova examples navigation` montre les chemins et dossiers.

## Mode interactif

Lance `nova` ou `nova shell`. Dans le shell Nova, les commandes commencent par `:` : `:help`, `:pwd`, `:ls`, `:cd dossier`, `:up` et `:q`.

La navigation du shell Nova ne modifie que le dossier de son propre processus. Pour changer le dossier du PowerShell qui l’a lancé, quitte Nova avec `:q`, puis utilise `cd`.
