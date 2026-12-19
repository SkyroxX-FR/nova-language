# Commandes et fonctions Nova

Cette page est générée depuis la référence utilisée par `nova commands` et `COMMANDES.txt`. Après une modification de cette référence, lance `npm run docs:commands` pour la synchroniser.

[Retour à l’accueil](../README.md) · [Guide en texte brut](../COMMANDES.txt)

Ce fichier est une reference rapide des commandes du terminal, des fonctions incluses et des modules standard.
Depuis un terminal, tape nova commands pour afficher ce guide. Tape nova commands texte pour rechercher dans le guide.
## COMMANDES DU TERMINAL

- `nova fichier.nova [arguments...]` — Lance un programme Nova. Les arguments sont disponibles dans args.
- `nova fichier.nova` — Accepte aussi un chemin relatif au dossier courant.
- `nova` — Ouvre le REPL interactif.
- `nova repl` — Ouvre le REPL interactif.
- `nova shell` — Ouvre le REPL avec commandes de navigation.
- `nova cd dossier` — Ouvre le REPL deja place dans le dossier indique.
- `nova cd ..` — Ouvre le REPL dans le dossier parent.
- `nova pwd` — Affiche le dossier du terminal qui a lance Nova.
- `nova ls [dossier] [--details]` — Liste les fichiers et repertoires.
- `nova tree [dossier] [--depth n]` — Affiche l'arborescence en une commande.
- `REPL :commands` — Affiche ce guide depuis le REPL interactif.
- `nova -c "print(2 + 2)"` — Execute une expression sans creer de fichier.
- `nova run fichier.nova -- un deux` — Lance un fichier et passe les arguments apres --.
- `nova -m nom_du_paquet` — Lance le fichier main.nova d'un module local.
- `nova check fichier.nova` — Verifie la syntaxe, les noms, les types et les imports.
- `nova fmt fichier.nova` — Formate un fichier Nova classique.
- `nova fmt fichier.nova --check` — Verifie le format sans modifier le fichier.
- `nova doc fichier.nova` — Affiche les fonctions et variables declarees.
- `nova init [dossier]` — Cree un projet avec main.nova et nova.package.json.
- `nova build fichier.nova` — Genere puis compile le sous-ensemble natif en C++17.
- `nova emit-cpp fichier.nova [sortie]` — Genere du C++17 sans lancer le compilateur.
- `nova pkg init` — Cree la configuration de paquets locaux.
- `nova pkg add nom dossier` — Ajoute un paquet local a la configuration.
- `nova pkg remove nom` — Retire un paquet local de la configuration.
- `nova pkg list` — Affiche les paquets locaux declares.
- `nova pkg install` — Verifie les paquets et ecrit nova.lock.json.
- `nova examples` — Liste les exemples fournis avec Nova.
- `nova examples nom` — Lance un exemple fourni, depuis n'importe quel dossier.
- `nova commands` — Affiche ce fichier de reference.
- `nova commands mot` — Recherche un nom ou un sujet dans cette reference.
- `nova --help` — Affiche l'aide generale.
- `nova --version` — Affiche la version installee.
## NAVIGATION DANS NOVA SHELL

- `:pwd` — Affiche le dossier courant de Nova.
- `:cd dossier` — Entre dans un dossier. :cd sans chemin affiche le dossier courant; :cd ~ va au dossier personnel.
- `:cd ..` — Remonte au dossier parent.
- `:cd -` — Revient au dossier precedent; retape :cd - pour alterner.
- `:up [niveaux]` — Remonte d'un ou plusieurs dossiers; :up revient d'un niveau.
- `:back` — Alias de navigation vers le dossier precedent.
- `:ls [dossier]` — Affiche le contenu, en distinguant dossiers et fichiers.
- `:tree [dossier] [--depth n]` — Affiche l'arborescence jusqu'a la profondeur indiquee (2 par defaut).
- `:mkdir dossier` — Cree le dossier et les dossiers parents manquants.
- `:clear` — Efface l'ecran dans un terminal compatible.
- `:commands` — Affiche ce guide.
- `:q` — Quitte Nova shell.
La navigation modifie le dossier courant du processus Nova. Elle ne peut pas changer le dossier du PowerShell ou de CMD qui a lance Nova. Pour changer celui de PowerShell, utilise cd .. ou Set-Location; dans CMD, utilise cd .. ou cd /d chemin.
## FONCTIONS GENERALES

- `print(valeurs...)` — Affiche une ou plusieurs valeurs.
- `input(invitation="")` — Demande une ligne de texte a l'utilisateur.
- `sleep(millisecondes)` — Attend sans bloquer les autres taches asynchrones.
- `all(liste)` — Verifie que toutes les valeurs sont vraies.
- `gather(liste_de_promesses)` — Attend toutes les taches et renvoie leurs resultats dans l'ordre.
- `race(liste_de_promesses)` — Renvoie le premier resultat disponible.
- `len(valeur)` — Donne la taille d'un texte, d'une liste ou d'un objet.
- `str(valeur)` — Convertit une valeur en texte Nova.
- `repr(valeur)` — Produit une representation utile pour le debogage.
- `int(valeur)` — Convertit en nombre entier en tronquant la partie decimale.
- `float(valeur) et number(valeur)` — Convertissent une valeur en nombre.
- `parseInt(texte, base=10)` — Lit un entier; base acceptee de 2 a 36.
- `parseFloat(texte)` — Lit un nombre decimal au debut d'un texte.
- `bool(valeur)` — Convertit en vrai ou faux selon les regles Nova.
- `type(valeur) et typeOf(valeur)` — Renvoient le nom du type.
- `isinstance(valeur, type_ou_liste)` — Verifie un type; int, float, str, list et dict sont acceptes.
- `isString, isNumber, isList, isDict` — Verifient respectivement texte, nombre, liste et objet.
- `assert(condition, message?)` — Arrete le programme si la condition est fausse.
- `range(fin)` — Cree les nombres de 0 inclus a fin exclu.
- `range(debut, fin, pas=1)` — Cree une suite d'entiers avec un pas non nul.
- `any(liste) et all(liste)` — Verifient si au moins une ou toutes les valeurs sont vraies.
- `map(liste, fonction)` — Applique une fonction a chaque element.
- `filter(liste, fonction)` — Garde les elements dont le resultat est vrai.
- `reduce(liste, fonction, depart?)` — Combine les elements en une seule valeur.
- `enumerate(liste, depart=0)` — Produit des paires [indice, valeur].
- `zip(liste...)` — Assemble les listes en paires, jusqu'a la plus courte.
- `parallelMap(liste, fonction)` — Traite les elements sur plusieurs coeurs; garde l'ordre d'origine.
## NOMBRES ET MATHEMATIQUES

- `sum(liste, depart=0)` — Additionne les elements.
- `product(liste, depart=1)` — Multiplie les elements.
- `min(valeurs...) et max(valeurs...)` — Trouvent la valeur la plus petite ou la plus grande.
- `abs(nombre), sign(nombre)` — Valeur absolue et signe -1, 0 ou 1.
- `round(nombre, decimales=0)` — Arrondit a la precision demandee.
- `floor, ceil, trunc` — Arrondissent vers le bas, vers le haut ou vers zero.
- `sqrt(nombre), pow(a, b, modulo?)` — Racine carree et puissance.
- `exp(nombre), log(nombre, base?)` — Exponentielle et logarithme.
- `log2(nombre), log10(nombre)` — Logarithmes en base 2 et 10.
- `sin, cos, tan, asin, acos, atan` — Fonctions trigonometriques en radians.
- `atan2(y, x), hypot(a, b...)` — Angle et longueur hypothetique.
- `isNaN(nombre), isFinite(nombre)` — Verifient NaN et les valeurs infinies.
- `degrees(radians), radians(degres)` — Convertissent les unites d'angle.
- `gcd(a, b...), lcm(a, b...)` — Plus grand diviseur commun et plus petit multiple commun.
- `factorial(entier)` — Factorielle d'un entier de 0 a 170.
- `average(liste), median(liste)` — Moyenne et mediane d'une liste non vide de nombres.
- `clamp(valeur, minimum, maximum)` — Limite un nombre a un intervalle.
- `divmod(a, b)` — Renvoie quotient entier et reste.
## LISTES, OBJETS ET COLLECTIONS

- `list(valeur?)` — Cree une liste ou copie une liste.
- `dict(valeur?)` — Cree un objet ou convertit des paires [cle, valeur].
- `set(liste_ou_texte)` — Cree une liste sans doublons.
- `push(liste, valeur), pop(liste)` — Ajoute ou retire le dernier element.
- `contains(collection, valeur)` — Cherche une valeur dans une liste, un texte ou un objet.
keys(objet), values(objet), entries(objet) Renvoient les cles, valeurs ou paires d'un objet.
- `hasKey(objet, cle), merge(objets...)` — Teste une cle ou fusionne plusieurs objets.
- `slice(liste_ou_texte, debut, fin?)` — Copie une partie d'une liste ou d'un texte.
- `repeat(valeur, nombre)` — Repete une chaîne ou une liste le nombre de fois indique.
- `first(valeur), last(valeur)` — Premier ou dernier element; renvoie null si vide.
- `find(collection, valeur)` — Indice de la premiere occurrence, ou -1.
- `count(collection, valeur)` — Nombre d'occurrences.
- `sort(liste), sorted(liste)` — Trie une liste; sort modifie la liste, sorted en renvoie une copie.
- `reverse(valeur), reversed(valeur)` — Renversent une liste ou un texte.
unique(liste), flatten(liste, profondeur?) Retire les doublons ou aplatit des listes imbriquees.
- `chunk(liste, taille)` — Coupe une liste en groupes de la taille indiquee.
- `groupBy(liste, fonction)` — Regroupe les elements selon le resultat de la fonction.
- `isEmpty(valeur), copy(valeur)` — Teste si vide ou realise une copie profonde.
## METHODES DES VALEURS

Listes : append, extend, insert, pop, copy, count, index, reverse, clear, remove, includes et sort.
Textes : upper, lower, strip, trim, startswith, endswith, replace, split, splitlines, find, count,
- `` — capitalize, title, isalpha, isdigit, isalnum, isspace, center, ljust, rjust et join.
Objets : keys, values, items, get, has, set, delete, clear, update et copy.
Les listes et les textes possedent aussi length. Exemple : noms.append("Lina") et nom.upper().
## TEXTES ET ENCODAGE

- `upper, lower, capitalize, title` — Modifient les majuscules et minuscules.
- `trim, trimStart, trimEnd` — Retirent les espaces autour, au debut ou a la fin.
- `words(texte), split(texte, separateur)` — Decoupent un texte en mots ou selon un separateur.
- `join(liste, separateur=",")` — Assemble une liste en texte.
- `replace(texte, ancien, nouveau)` — Remplace toutes les occurrences.
- `startsWith(texte, prefixe)` — Verifie le debut d'un texte.
- `endsWith(texte, suffixe)` — Verifie la fin d'un texte.
- `isAlpha, isDigit, isAlnum, isSpace` — Verifient les caracteres d'un texte.
padStart, padEnd(texte, largeur, remplissage?) Complete un texte a gauche ou a droite.
splitLines(texte), ord(caractere), chr(code) Decoupe en lignes et convertit les codes Unicode.
toJson(valeur, indentation=0), fromJson(texte) Convertissent une valeur en JSON et inversement.
- `jsonEncode(valeur), jsonDecode(texte)` — Alias pratiques pour l'encodage JSON.
## FICHIERS ET DONNEES

- `readText(chemin)` — Lit un fichier texte en UTF-8.
- `writeText(chemin, texte)` — Ecrit un fichier texte en UTF-8.
- `appendText(chemin, texte)` — Ajoute du texte a la fin d'un fichier.
readJson(chemin), writeJson(chemin, valeur, indentation=2) Lisent ou ecrivent un fichier JSON.
Les chemins relatifs des fonctions globales partent du dossier courant du terminal.
## NAVIGATION, CHEMINS ET SYSTEME

- `pwd()` — Renvoie le dossier courant de Nova.
- `cd(dossier?)` — Change le dossier courant de Nova; sans argument, renvoie le dossier actuel.
- `up(niveaux=1)` — Remonte dans les dossiers parents. cd("..") fait aussi remonter d'un niveau.
- `back()` — Revient au dossier precedent; cd("-") fait la meme chose.
- `home()` — Renvoie le chemin du dossier personnel.
- `ls(dossier=".", details=false)` — Liste les noms; avec details=true, renvoie aussi le type et la taille.
- `tree(dossier=".", profondeur=2)` — Renvoie une arborescence lisible, limitee a 10 niveaux et 2000 entrees.
- `joinPath(parties...), resolvePath(...)` — Assemble des parties de chemin ou calcule un chemin absolu.
- `basename, dirname, extension` — Extrait le nom, le dossier parent ou l'extension d'un chemin.
- `relativePath(de, vers), isAbsolute` — Calcule un chemin relatif ou teste si le chemin est absolu.
- `makeDir(dossier, recursive=true)` — Cree un dossier, et ses parents si recursive est vrai.
- `exists, isFile, isDirectory` — Verifient l'existence et le type d'un chemin.
- `touch(fichier, texte="")` — Cree un fichier s'il n'existe pas et peut lui ajouter du texte.
removeFile(fichier), removeDir(dossier, recursive=false) Suppriment un fichier ou un dossier.
- `copyFile(source, destination)` — Copie un fichier; moveFile(source, destination) le deplace.
- `fileSize(fichier)` — Renvoie la taille en octets.
readLines(fichier), writeLines(fichier, lignes) Lisent ou ecrivent un fichier ligne par ligne.
Les fonctions cd et up ne changent le dossier que pour le programme Nova en cours; PowerShell et CMD ne peuvent pas etre pilotes par un processus enfant.
## ENVIRONNEMENT, HASARD ET IDENTIFIANTS

- `getEnv(nom, defaut?)` — Lit une variable d'environnement.
- `setEnv(nom, valeur)` — Modifie une variable pour le processus Nova et ses programmes enfants.
- `platform(), cpuCount()` — Renvoient le systeme et le nombre de coeurs disponibles.
- `random(), randomInt(min, max)` — Tirent un nombre decimal ou un entier inclusif.
- `randomChoice(liste), shuffle(liste)` — Choisissent un element ou renvoient une copie melangee.
- `uuid()` — Cree un identifiant UUID.
- `hash(valeur, algorithme="sha256")` — Renvoie un hachage hexadecimal.
- `timestamp(), isoTime()` — Renvoient l'heure en millisecondes ou au format ISO.
## MOTS-CLES ET STRUCTURE DU LANGAGE

- `def nom(parametres):` — Declare une fonction dans le style Python.
- `async def nom(parametres):` — Declare une fonction asynchrone.
- `fn nom(parametres) { ... }` — Declare une fonction dans le style Nova classique.
- `let nom = valeur` — Declare une variable classique non modifiable.
- `var nom = valeur` — Declare une variable classique modifiable.
- `let nom: number = valeur` — Ajoute une annotation de type (number, string, bool, list<T>, object, null, any).
- `if / elif / else` — Execute un bloc selon une ou plusieurs conditions.
- `for element in collection` — Parcourt une liste, un texte ou les cles d'un objet.
- `while condition` — Repete un bloc tant que la condition est vraie.
- `return valeur` — Renvoie une valeur depuis une fonction.
- `break et continue` — Sort de la boucle courante ou passe a son tour suivant.
- `import module` — Charge un module standard ou un module Nova local.
- `from module import nom as alias` — Importe un nom precis et peut le renommer.
- `export fn / export let` — Rend une fonction ou une variable accessible depuis un autre fichier.
- `await expression` — Attend le resultat d'une tache asynchrone.
- `True, False, None` — Valeurs vraies, fausses et absence de valeur en syntaxe Python.
- `and, or, not, in` — Operateurs logiques et recherche dans une collection.
Les blocs Python utilisent l'indentation; les blocs classiques utilisent des accolades.
## MODULES STANDARD

Les modules ci-dessous sont integres a Nova : aucun telechargement n'est necessaire.
math — constantes pi, e, tau, inf, nan; sqrt, pow, floor, ceil, trunc, sin, cos, tan, asin, acos,
- `` — atan, atan2, log, log2, log10, exp, hypot, abs, round, isNaN, isFinite, factorial, gcd,
- `` — lcm, degrees et radians.
json — dumps, loads, encode, decode, parse et stringify.
random — random, randint, choice, shuffle et seed.
time — sleep, time, now, iso et measure (mesure le temps d'execution d'une fonction).
path — join, resolve, basename, dirname, extname, normalize, relative, isAbsolute, parse et separator.
os — platform, cpuCount, cwd, home, tmpDir, separator, eol, getEnv, setEnv, listDir, exists et mkdir.
sys — argv, platform, version, pid, cwd et env.
fs — readText, writeText, appendText, readJson, writeJson, exists, listDir, mkdir, remove, copy,
- `` — move, stat, isFile, isDirectory et size.
re — test, search, match, findAll, replace, split et escape pour les expressions regulieres.
statistics — mean, average, median, mode, variance, stdev, populationVariance, populationStdev.
url — parse, resolve, encode, decode, encodeComponent et decodeComponent.
crypto — uuid, hash, randomBytes et secureRandom.
string — asciiLowercase, asciiUppercase, digits et whitespace.
collections — unique, flatten, chunk, frequencies, union, intersection et difference.
console — log, warn, error et clear.
checks — ok, equal, notEqual et throws pour verifier des resultats.
Les modules s'utilisent avec import math ou from json import dumps. Voir les exemples python_style.nova,
chaines_formatees.nova et boite_a_outils.nova. Le langage ressemble a Python mais n'implemente pas encore
tout Python : classes, try/except et les arguments nommes ne sont pas pris en charge.
