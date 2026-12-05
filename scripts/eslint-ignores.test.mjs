// L58 — la mesure ESLint de `cadence analyse` ignore les dossiers générés et tout ce que git ignore.
// Vécu 04-12 : un frontend/src/.astro du 30-11 (types générés par Astro, ignoré par git) faisait monter
// la base de 8 mesures sur une seule machine. La mesure ne doit dépendre que du code versionné (ou à versionner).
// Le test joue la commande ESLint déclarée dans cadence.yaml (analyse: eslint), sur l'arbre réel, avant et
// après avoir posé des fichiers fautifs : sous les dossiers ignorés la mesure ne bouge pas ; un témoin hors
// de tout ignore fait monter la mesure (le fichier sonde est bien fautif, les fichiers non suivis mais non
// ignorés restent mesurés).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
// Par leur chemin absolu, comme frontend/eslint.config.mjs : pas de recherche dans le PATH.
const BASH = '/bin/bash';
const GIT = '/usr/bin/git';

// La commande de l'entrée `eslint` de la clé analyse: de cadence.yaml, telle que la porte la joue.
function commandeEslint() {
  const yaml = readFileSync(join(racine, 'cadence.yaml'), 'utf8');
  const m = yaml.match(/- name: eslint\n\s+command: '([^']+)'/);
  assert.ok(m, 'cadence.yaml : entrée analyse « eslint » introuvable');
  return m[1];
}

// La mesure, comptée comme cadence (eslint-json) : une clé « fichier|règle » par violation.
function mesurer() {
  let sortie;
  try {
    sortie = execFileSync(BASH, ['-c', commandeEslint()], { cwd: racine, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    // ESLint sort en 1 quand il trouve quelque chose : le rapport est quand même sur la sortie standard.
    if (e.status !== 1) throw e;
    sortie = e.stdout;
  }
  const mesure = {};
  for (const r of JSON.parse(sortie)) {
    for (const msg of r.messages) {
      const cle = `${relative(racine, r.filePath)}|${msg.ruleId ?? 'fatal'}`;
      mesure[cle] = (mesure[cle] ?? 0) + 1;
    }
  }
  return mesure;
}

// Fautif pour la config du projet (no-explicit-any, no-debugger, no-var), en .ts comme les types générés d'Astro.
const FAUTIF = 'export const sonde: any = 1;\nvar ancien = 2;\ndebugger;\nexport { ancien };\n';

test('L58 : un fichier fautif sous un dossier ignoré par git ne fait pas bouger la mesure ESLint', { timeout: 120_000 }, () => {
  const ignores = [
    'frontend/src/.astro/l58-sonde.ts', // le cas vécu (Astro, types générés dans src/.astro)
    'frontend/.astro/l58-sonde.ts', // le dossier généré par astro build
    'frontend/src/__l58-ignore__/l58-sonde.ts', // un dossier que git ignore par son propre .gitignore
  ];
  const temoin = 'frontend/src/__l58-temoin__/l58-sonde.ts'; // non suivi, non ignoré : mesuré
  const crees = [];
  const poser = (rel) => {
    const dir = join(racine, dirname(rel));
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
      crees.push(dir);
    }
    writeFileSync(join(racine, rel), FAUTIF);
    crees.push(join(racine, rel));
  };

  const avant = mesurer();
  try {
    for (const rel of ignores) poser(rel);
    writeFileSync(join(racine, 'frontend/src/__l58-ignore__/.gitignore'), '*\n');
    poser(temoin);
    // garde de la sonde : git voit bien les trois premiers comme ignorés, et pas le témoin
    const ignoresParGit = execFileSync(GIT, ['check-ignore', '--no-index', ...ignores, temoin], { cwd: racine, encoding: 'utf8' })
      .split('\n').filter(Boolean);
    assert.deepEqual(ignoresParGit, ignores);

    const apres = mesurer();
    for (const rel of ignores) {
      const vues = Object.keys(apres).filter((k) => k.startsWith(`${rel}|`));
      assert.deepEqual(vues, [], `${rel} est mesuré alors que git l'ignore`);
    }
    const nouvelles = Object.keys(apres).filter((k) => apres[k] !== avant[k]).sort();
    const duTemoin = nouvelles.filter((k) => k.startsWith(`${temoin}|`));
    assert.ok(duTemoin.length >= 3, `le témoin (fautif, non ignoré) doit être mesuré : ${JSON.stringify(nouvelles)}`);
    assert.deepEqual(nouvelles, duTemoin, 'seul le témoin fait bouger la mesure');
    assert.deepEqual(Object.keys(avant).filter((k) => !(k in apres)), [], 'aucune mesure existante ne disparaît');
  } finally {
    for (const p of crees.reverse()) rmSync(p, { recursive: true, force: true });
  }
});
