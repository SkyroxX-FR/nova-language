# Tâches et calcul parallèle

Nova permet de travailler avec des fonctions asynchrones, puis d’attendre plusieurs résultats ou de distribuer une liste avec `parallelMap`.

## Plusieurs tâches

`gather(liste)` attend toutes les tâches et renvoie leurs résultats dans l’ordre d’origine. `race(liste)` renvoie le premier résultat disponible. `sleep(millisecondes)` permet d’attendre sans bloquer les autres tâches asynchrones Nova.

L’exemple [`taches.nova`](../examples/taches.nova) montre plusieurs tâches qui se terminent en parallèle.

## Répartir un calcul sur une liste

```nova
fn carre(n: number) -> number {
    return n * n
}

print(parallelMap(range(1, 9), carre))
```

`parallelMap` utilise les workers disponibles pour traiter les éléments et conserve l’ordre des résultats. Le calcul doit pouvoir être envoyé à un worker; garde les entrées et sorties simples, comme nombres, textes et listes.

Cette fonctionnalité vise les calculs indépendants. Pour une opération très courte, le coût de lancement des workers peut être supérieur au gain.
