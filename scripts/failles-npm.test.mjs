// L59 — failles npm du relevé du 2026-12-30 (docs/technos/2026-12-failles.md).
// 1. Le lockfile du dépôt ne redescend pas sous les versions corrigées : seuils des avis GitHub
//    rendus par `npm audit --json` ce jour-là (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh et
//    GHSA-w3gc-668g-rf8f pour cross-spawn ; GHSA-p9q2-3w37-w9wr pour minimatch).
// 2. domutils et css-select (svgo ← astro) restent ouverts : aucune version compatible ne les corrige.
//    Ils sont justifiés parce qu'Astro ne charge svgo que si `experimental.svgOptimizer` est réglé.
//    Le jour où ce réglage arrive, la justification tombe : ce test le dit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import astroConfig from '../frontend/astro.config.mjs';

const lock = JSON.parse(readFileSync(new URL('../frontend/package-lock.json', import.meta.url), 'utf8'));

// Toutes les copies installées d'un paquet, imbriquées comprises.
function versions(nom) {
  return Object.entries(lock.packages)
    .filter(([chemin]) => chemin.endsWith(`node_modules/${nom}`))
    .map(([chemin, { version }]) => ({ chemin, version, nombres: version.split('-')[0].split('.').map(Number) }));
}

const avant = (a, b) => (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) < 0;

// [paquet, première version touchée, première version corrigée]
const CORRIGES = [
  ['cross-spawn', [7, 0, 0], [7, 1, 1]],
  ['minimatch', [7, 0, 0], [11, 0, 25]],
];

for (const [nom, touchee, corrigee] of CORRIGES) {
  test(`${nom} : aucune copie du lockfile entre ${touchee.join('.')} et ${corrigee.join('.')} (exclue)`, () => {
    const copies = versions(nom);
    assert.ok(copies.length > 0, `${nom} n'est plus dans le lockfile : retirer sa ligne de CORRIGES`);
    const fautives = copies.filter(({ nombres }) => !avant(nombres, touchee) && avant(nombres, corrigee));
    assert.deepEqual(fautives.map(({ chemin, version }) => `${chemin}@${version}`), []);
  });
}

test('svgo n’est pas activé dans astro.config.mjs (justification de domutils et css-select)', () => {
  assert.equal(astroConfig.experimental?.svgOptimizer, undefined,
    'svgo traiterait des SVG au build : revoir docs/technos/2026-12-failles.md');
});

// Revue L59 du 2026-12-30, défaut 1 : qui ouvre le relevé doit y trouver chacune des 3 alertes Dependabot
// hautes, rapprochée de son GHSA, de la version verrouillée et de la version corrigée.
// Source des données : sortie de `gh api repos/Sylad/evatosorus/dependabot/alerts` relevée par cette revue
// (.cadence/revues/evatosorus-L59.md, « sortie observée » du défaut 1). Non relue par le run : gh y est absent.
// [numéro de l'alerte, paquet, GHSA, première version corrigée]
const ALERTES_HAUTES = [
  [10, 'domutils', 'GHSA-67qx-9g9r-35qr', [4, 1, 0]],
  [5, 'cross-spawn', 'GHSA-w3gc-668g-rf8f', [7, 1, 1]],
  [3, 'cross-spawn', 'GHSA-m6qr-m48x-3xhh', [7, 1, 0]],
];

// Les lignes du tableau « Alertes Dependabot hautes » du relevé, cellule par cellule (colonnes fixes).
function lignesDesAlertes() {
  const doc = readFileSync(new URL('../docs/technos/2026-12-failles.md', import.meta.url), 'utf8');
  const section = doc.split(/^## /m).find((s) => s.startsWith('Alertes Dependabot hautes')) ?? '';
  return section.split('\n')
    .filter((ligne) => ligne.startsWith('| #'))
    .map((ligne) => ligne.split('|').slice(1, -1).map((cellule) => cellule.trim()));
}

test('le relevé rapproche chaque alerte Dependabot haute de son GHSA, du lockfile et de la version corrigée', () => {
  const attendu = ALERTES_HAUTES.map(([numero, nom, ghsa, corrigee]) => {
    const copies = versions(nom);
    assert.ok(copies.length > 0, `${nom} n'est plus dans le lockfile : alerte #${numero} à revoir`);
    const ouverte = copies.some(({ nombres }) => avant(nombres, corrigee));
    return [`#${numero}`, nom, ghsa, corrigee.join('.'), copies.map(({ version }) => version).join(', '),
      ouverte ? 'justifiée' : 'corrigée'];
  });
  assert.deepEqual(lignesDesAlertes(), attendu);
});
