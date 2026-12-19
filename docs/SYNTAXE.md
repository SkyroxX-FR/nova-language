# Syntaxe Nova

Nova propose deux écritures pour les blocs. Elles partagent les mêmes fonctionnalités prises en charge par l’interpréteur.

## Style à indentation

```python
def carre(nombre: int) -> int:
    return nombre * nombre

for valeur in [1, 2, 3]:
    print(carre(valeur))
```

Les blocs sont délimités par l’indentation. Les commentaires commencent par `#`. Nova comprend notamment `def`, `if` / `elif` / `else`, `for`, `while`, `return`, `break`, `continue`, `and`, `or`, `not`, `in` et les compréhensions de listes prises en charge.

## Style classique

```nova
fn addition(a: number, b: number) -> number {
    let total: number = a + b
    return total
}

print(addition(20, 22))
```

Les variables peuvent être déclarées avec `let` ou `const`. Les fonctions utilisent `fn`, les blocs des accolades et les instructions peuvent être séparées par des retours à la ligne.

## Types

Les annotations reconnues incluent `number`, `string`, `bool`, `null`, `list`, `object`, `any` et `void`. `nova check fichier.nova` vérifie les erreurs détectables avant l’exécution. La vérification est encore partielle : elle ne remplace pas un système de types complet.

## Modules

Un fichier Nova peut importer un autre module local avec `import` ou `from ... import ...`. Les modules standards intégrés comprennent notamment `math`, `json`, `random`, `time`, `path`, `os`, `sys`, `fs`, `re`, `statistics`, `url`, `crypto`, `string`, `collections`, `console` et `checks`.

## Limites actuelles

Nova est un langage indépendant en développement. Il ne s’agit pas d’un interpréteur Python ou JavaScript : les mots-clés similaires ne garantissent pas la compatibilité avec leurs bibliothèques ou tous leurs programmes. Les classes, `try/except`, les arguments nommés et plusieurs constructions avancées restent absents ou incomplets. Le compilateur natif prend en charge un sous-ensemble et produit du C++17.

Voir les [exemples](../examples/) et la page [Types et compilation](../wiki/Types-et-compilation.md).
