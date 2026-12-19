@echo off
setlocal
title Nova - Lanceur 0.10.0
color 0B
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  cls
  echo ========================================
  echo              LANCEUR NOVA
  echo ========================================
  echo.
  echo Node.js 22 ou plus recent est necessaire.
  echo Installe-le depuis https://nodejs.org/
  echo.
  pause
  color 07
  exit /b 1
)
set "NODE_MAJOR="
for /f "tokens=1 delims=v." %%i in ('node --version') do set "NODE_MAJOR=%%i"
if not defined NODE_MAJOR (
  echo Impossible de lire la version de Node.js.
  pause
  exit /b 1
)
if %NODE_MAJOR% LSS 22 (
  echo Node.js 22 ou plus recent est necessaire. Mets Node.js a jour depuis https://nodejs.org/
  pause
  exit /b 1
)
if not "%~1"=="" (
  node "%~dp0nova.mjs" run "%~1"
  echo.
  pause
  color 07
  exit /b
)
:menu
cls
echo.
echo  ========================================
echo                NOVA 0.10.0
echo  ========================================
echo.
echo    1   Bonjour
 echo    2   Boucle et variables
 echo    3   Taches asynchrones
 echo    4   Listes et objets
 echo    5   Types, modules et paquets
 echo    6   Calcul sur plusieurs coeurs
 echo    7   Generer un fichier C++
 echo    9   Syntaxe proche de Python
 echo    0   Chaines formatees
 echo    8   Quitter
 echo    A   Guide des commandes
 echo    B   Boite a outils
 echo    C   Shell Nova avec navigation
 echo    D   Exemple des chemins et dossiers
 echo.
choice /c 1234567890ABCD /n /m "Choisis une option : "
if errorlevel 14 goto navigation
if errorlevel 13 goto shell
if errorlevel 12 goto tools
if errorlevel 11 goto commands
if errorlevel 10 goto formatted
if errorlevel 9 goto python
if errorlevel 8 goto end
if errorlevel 7 goto cpp
if errorlevel 6 goto parallel
if errorlevel 5 goto modules
if errorlevel 4 goto collections
if errorlevel 3 goto async
if errorlevel 2 goto loop
goto hello
:hello
set "PROGRAM=examples\bonjour.nova"
goto run
:loop
set "PROGRAM=examples\boucle.nova"
goto run
:async
set "PROGRAM=examples\taches.nova"
goto run
:collections
set "PROGRAM=examples\collections.nova"
goto run
:modules
set "PROGRAM=examples\paquet_main.nova"
goto run
:parallel
set "PROGRAM=examples\parallele.nova"
goto run
:python
set "PROGRAM=examples\python_style.nova"
goto run
:formatted
set "PROGRAM=examples\chaines_formatees.nova"
goto run
:cpp
cls
echo Generation du programme C++...
echo.
node "%~dp0nova.mjs" emit-cpp "%~dp0examples\types.nova"
echo.
pause
goto menu
:tools
set "PROGRAM=examples\boite_a_outils.nova"
goto run
:shell
cls
node "%~dp0nova.mjs" shell
echo.
pause
goto menu
:navigation
set "PROGRAM=examples\navigation.nova"
goto run
:commands
start "" notepad.exe "%~dp0COMMANDES.txt"
goto menu
:run
cls
echo.
echo  Lancement de %PROGRAM%
echo  ----------------------------------------
echo.
node "%~dp0nova.mjs" run "%PROGRAM%"
echo.
echo  ----------------------------------------
pause
goto menu
:end
color 07
exit /b
