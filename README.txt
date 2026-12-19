NOVA - GUIDE DE DEMARRAGE
Version 0.10.0

INSTALLER NOVA
Double-clique sur Installer Nova.exe ou Installer Nova.cmd. L'assistant verifie Node.js 22 ou plus recent, propose le dossier d'installation et configure le PATH et les raccourcis choisis. Aucun droit administrateur n'est demande.
Telechargement Node.js : https://nodejs.org/en/download
Apres l'installation, ferme puis rouvre les terminaux deja ouverts. Tu peux ensuite taper nova depuis n'importe quel dossier.

DESINSTALLER NOVA
Dans Parametres Windows > Applications > Nova, ou dans le dossier installe, lance Desinstaller Nova.cmd. L'assistant de desinstallation demande une confirmation, affiche sa progression et ne supprime que les fichiers suivis par l'installateur. Les projets et fichiers personnels restent en place.

DEMARRER
Double-clique sur Lancer Nova.cmd pour ouvrir le menu d'exemples.
Dans un terminal, essaie :
nova --version
nova examples
nova examples bonjour
nova examples python_style
nova examples boite_a_outils
nova examples navigation

Lancer un fichier personnel avec son chemin :
nova C:\MesProjets\mon_programme.nova

Commandes de developpement :
nova init mon_projet
nova run main.nova
nova check main.nova
nova fmt main.nova
nova doc main.nova
nova -c "print(2 + 2)"
nova commands
nova pwd
nova ls
nova tree . --depth 2
nova cd ..

NAVIGUER DANS NOVA
Tape nova shell pour ouvrir le REPL avec navigation. Utilise :pwd pour voir le dossier courant, :ls pour afficher son contenu, :cd dossier pour entrer dans un dossier, :up pour revenir au parent et :cd - ou :back pour revenir au dossier precedent. :tree affiche l'arborescence et :q quitte Nova. Les commandes directes nova pwd, nova ls et nova tree sont aussi disponibles. nova cd dossier ouvre le REPL deja place dans ce dossier. Dans Lancer Nova.cmd, C ouvre ce shell et D lance l'exemple de navigation.
Dans un programme Nova, les fonctions pwd(), cd("dossier"), up(), ls() et tree() sont aussi disponibles.
Le dossier change uniquement dans le processus Nova. Une application ne peut pas modifier le dossier de son PowerShell ou de CMD parent. Pour revenir au terminal habituel, tape :q; pour y changer de dossier, utilise sa propre commande cd .. ou Set-Location.

GUIDE COMPLET DES FONCTIONS
Le fichier COMMANDES.txt contient toutes les commandes du terminal, les fonctions integrees, les methodes des listes/textes/objets, ainsi que les fonctions de chaque module standard.
Tape nova commands pour afficher ce guide directement dans le terminal, ou nova commands math pour rechercher un sujet. Depuis Lancer Nova.cmd, choisis A pour ouvrir le guide dans le Bloc-notes ou B pour lancer l'exemple boite_a_outils.

LANGAGE
Les fichiers utilisent l'extension .nova. Nova accepte le style classique avec fn, let et accolades, ainsi qu'une syntaxe inspiree de Python avec def, indentation, deux-points, comprehensions, commentaires # et chaines formatees f"...".

Exemple en style Python :
def main():
    prenom = input("Ton prenom : ")
    print(f"Bonjour {prenom} !")

Les modules standard integres sont math, json, random, time, path, os, sys, fs, re, statistics, url, crypto, string, collections, console et checks. Les modules Nova locaux peuvent etre importes avec import ou from ... import ... .

Nova est un langage en developpement et ne lit pas tout Python ou JavaScript. Les classes, try/except, les arguments nommes et certaines fonctions avancees restent a ajouter. La commande nova build compile un sous-ensemble des programmes en C++17 et necessite un compilateur C++ installe. parallelMap utilise les coeurs disponibles pour traiter une liste en parallele.
