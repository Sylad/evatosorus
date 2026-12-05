// Analyse statique (L54, D-31 du registre parent) : ESLint + typescript-eslint + sonarjs,
// aux seuils de cadence. L'existant est figé par la base de cadence analyse : seules les
// violations nouvelles échouent. Lancé depuis frontend/ : `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

// L58 : la mesure ne lit que le code versionné ou à versionner. Tout ce que git ignore et qui n'est pas
// suivi (types générés d'Astro dans src/.astro, caches, dist…) est hors mesure : un src/.astro du 30-11,
// présent sur une seule machine, faisait monter la base de 8 mesures. Chemins relatifs au dossier courant
// (avec -c, ESLint lit les motifs depuis là). Sans git (archive, autre chemin), seuls les motifs écrits plus bas
// valent. git par son chemin absolu : pas de recherche dans le PATH (sonarjs/no-os-command-from-path).
const GIT = '/usr/bin/git';
const echapper = (p) => p.replace(/[\\*?[\]{}()!+@]/g, '\\$&');
function ignoresParGit() {
  try {
    const opts = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
    const top = execFileSync(GIT, ['rev-parse', '--show-toplevel'], opts).trim();
    return execFileSync(GIT, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'], { ...opts, cwd: top, maxBuffer: 64 * 1024 * 1024 })
      .split('\0').filter(Boolean)
      .map((f) => ({ rel: relative(process.cwd(), `${top}/${f}`).split('\\').join('/'), dossier: f.endsWith('/') }))
      .filter(({ rel }) => rel && !rel.startsWith('..'))
      .map(({ rel, dossier }) => (dossier ? `${echapper(rel)}/**` : echapper(rel)));
  } catch {
    return [];
  }
}

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      'frontend/dist/**',
      '**/.astro/**',
      'frontend/public/**',
      'frontend/src/data/generated/**',
      'scripts/.cache/**',
      ...ignoresParGit(),
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      // Seuils de cadence (D-31).
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
      'max-params': ['error', 5],
      complexity: ['error', 15],
      'sonarjs/cognitive-complexity': ['error', 15],
    },
  },
);
