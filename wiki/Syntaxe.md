# Syntaxe Nova

Nova est un langage indépendant en développement. Il propose une syntaxe à indentation inspirée de Python et une syntaxe classique à accolades.

## Syntaxe à indentation

```python
def carre(nombre: int) -> int:
    return nombre * nombre

for valeur in [1, 2, 3]:
    print(carre(valeur))
```

Les blocs sont délimités par leur indentation. Les commentaires commencent par `#`.

## Syntaxe classique

```nova
fn addition(a: number, b: number) -> number {
    let total: number = a + b
    return total
}
```

## Types et structures

Les types reconnus incluent `number`, `string`, `bool`, `null`, `list`, `object`, `any` et `void`. Les fonctions prennent en charge des annotations de paramètres et de retour. `nova check fichier.nova` repère certaines erreurs avant l’exécution.

Les formes principales disponibles comprennent variables, fonctions, conditions, boucles, listes, objets, compréhensions de listes, chaînes formatées, imports et exports de modules.

## Limites

Nova ne peut pas exécuter directement tous les programmes Python ou JavaScript. Les classes, `try/except`, les arguments nommés et plusieurs constructions avancées restent à ajouter ou à compléter. Le vérificateur de types et le compilateur natif couvrent un sous-ensemble du langage.
