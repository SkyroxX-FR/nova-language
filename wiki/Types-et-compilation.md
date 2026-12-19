# Types et compilation

## Vérification statique

Les paramètres et retours de fonctions peuvent recevoir des annotations comme `number`, `string`, `bool`, `list`, `object`, `any` et `void`.

```nova
fn multiplier(a: number, b: number) -> number {
    return a * b
}
```

Lance `nova check programme.nova` pour repérer les erreurs de syntaxe et certaines incohérences de noms, de types et d’imports. La vérification est partielle et ne garantit pas l’absence d’erreur à l’exécution.

## Générer du C++

```powershell
nova emit-cpp exemples\types.nova
```

Cette commande produit du C++17 pour un sous-ensemble de Nova. Elle ne demande pas que le compilateur soit installé.

## Compiler un exécutable natif

Installe un compilateur C++17 accessible depuis le terminal, puis lance :

```powershell
nova build exemples\types.nova
```

La compilation native ne prend pas encore en charge toutes les constructions Nova; un programme valide dans l’interpréteur peut être hors du sous-ensemble compilable.
