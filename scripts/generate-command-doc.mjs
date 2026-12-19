import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(resolve(root, 'COMMANDES.txt'), 'utf8');
const headings = new Set([
  'COMMANDES DU TERMINAL',
  'NAVIGATION DANS NOVA SHELL',
  'FONCTIONS GENERALES',
  'NOMBRES ET MATHEMATIQUES',
  'LISTES, OBJETS ET COLLECTIONS',
  'METHODES DES VALEURS',
  'TEXTES ET ENCODAGE',
  'FICHIERS ET DONNEES',
  'NAVIGATION, CHEMINS ET SYSTEME',
  'ENVIRONNEMENT, HASARD ET IDENTIFIANTS',
  'MOTS-CLES ET STRUCTURE DU LANGAGE',
  'MODULES STANDARD',
]);

const output = [
  '# Commandes et fonctions Nova',
  '',
  'Cette page est générée depuis la référence utilisée par `nova commands` et `COMMANDES.txt`. Après une modification de cette référence, lance `npm run docs:commands` pour la synchroniser.',
  '',
  '[Retour à l’accueil](../README.md) · [Guide en texte brut](../COMMANDES.txt)',
  '',
];

for (const rawLine of source.split(/\r?\n/u)) {
  const line = rawLine.trimEnd();
  const trimmed = line.trim();
  if (!trimmed || trimmed === 'NOVA — INDEX DES COMMANDES ET FONCTIONS' || /^Version\s/u.test(trimmed)) continue;
  if (headings.has(trimmed)) {
    output.push(`## ${trimmed}`, '');
    continue;
  }
  const match = line.match(/^(.+?)\s{2,}(.+)$/u);
  if (match) {
    const command = match[1].trim().replaceAll('|', '\\|').replaceAll('`', '\\`');
    const description = match[2].trim().replaceAll('|', '\\|');
    output.push(`- \`${command}\` — ${description}`);
    continue;
  }
  output.push(trimmed);
}

await writeFile(resolve(root, 'docs', 'COMMANDES.md'), `${output.join('\n').trimEnd()}\n`, 'utf8');
