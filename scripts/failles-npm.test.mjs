// L59 — failles npm du relevé du 2026-12-30 (docs/technos/2026-12-failles.md).
// 1. Le lockfile du dépôt ne redescend pas sous les versions corrigées : seuils des avis GitHub
//    rendus par `npm audit --json` ce jour-là (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh et
//    GHSA-w3gc-668g-rf8f pour cross-spawn ; GHSA-p9q2-3w37-w9wr pour minimatch).
// 2. css-select (svgo ← astro) reste ouvert : aucune version compatible ne le corrige. domutils est imposé en 4.1.2 depuis le 31-12 (overrides).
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
// Sources des données :
// - numéro, paquet, GHSA, version corrigée : sortie de `gh api repos/Sylad/evatosorus/dependabot/alerts`
//   relevée par cette revue (« sortie observée » du défaut 1). La revue est hors du dépôt, au registre du
//   lead : <dossier parent des projets>/.cadence/revues/evatosorus-L59.md. Non relue par le run : gh y est absent.
// - première version touchée : plage de chaque avis dans `npm audit --json` (domutils >=2.8.0 <=4.0.2 sur
//   le lockfile actuel ; cross-spawn >=7.0.0 <7.1.1 et >=7.0.4 <7.1.0 sur le lockfile d'avant le lot, d3807eba).
// [numéro de l'alerte, paquet, GHSA, première version touchée, première version corrigée]
const ALERTES_HAUTES = [
  [10, 'domutils', 'GHSA-67qx-9g9r-35qr', [2, 8, 0], [4, 1, 0]],
  [5, 'cross-spawn', 'GHSA-w3gc-668g-rf8f', [7, 0, 0], [7, 1, 1]],
  [3, 'cross-spawn', 'GHSA-m6qr-m48x-3xhh', [7, 0, 4], [7, 1, 0]],
];

// Seuls paquets dont une copie touchée a une justification écrite (chaîne astro → svgo du relevé,
// tenue par le test svgOptimizer ci-dessus). Une copie touchée d'un autre paquet est « ouverte ».
const JUSTIFIES = ['domutils'];

const EN_TETE = ['Alerte', 'Paquet', 'Avis', 'Corrigée en', 'Verrouillé', 'État au lockfile'];

// Toutes les lignes du tableau « Alertes Dependabot hautes » du relevé, cellule par cellule (colonnes fixes),
// en-tête et séparateur compris : une ligne en trop ou des colonnes déplacées font tomber le test.
function tableauDesAlertes(doc) {
  const section = doc.split(/^## /m).find((s) => s.startsWith('Alertes Dependabot hautes')) ?? '';
  return section.split('\n')
    .filter((ligne) => ligne.startsWith('|'))
    .map((ligne) => ligne.split('|').slice(1, -1).map((cellule) => cellule.trim()));
}

function etat(nom, copies, touchee, corrigee) {
  const touchees = copies.filter(({ nombres }) => !avant(nombres, touchee) && avant(nombres, corrigee));
  if (touchees.length > 0) return JUSTIFIES.includes(nom) ? 'justifiée' : 'ouverte';
  return copies.every(({ nombres }) => !avant(nombres, corrigee)) ? 'corrigée' : 'non touchée';
}

function tableauAttendu(copiesDe) {
  return [EN_TETE, EN_TETE.map(() => '---'), ...ALERTES_HAUTES.map(([numero, nom, ghsa, touchee, corrigee]) => {
    const copies = copiesDe(nom);
    assert.ok(copies.length > 0, `${nom} n'est plus dans le lockfile : alerte #${numero} à revoir`);
    return [`#${numero}`, nom, ghsa, corrigee.join('.'), copies.map(({ version }) => version).join(', '),
      etat(nom, copies, touchee, corrigee)];
  })];
}

const releve = readFileSync(new URL('../docs/technos/2026-12-failles.md', import.meta.url), 'utf8');

test('le relevé rapproche chaque alerte Dependabot haute de son GHSA, du lockfile et de la version corrigée', () => {
  assert.deepEqual(tableauDesAlertes(releve), tableauAttendu(versions));
});

test('tableau des alertes : une ligne en trop ou des colonnes inversées sont refusées', () => {
  const ligne = '| #3 | cross-spawn | GHSA-m6qr-m48x-3xhh | 7.1.0 | 7.1.2 | corrigée |';
  assert.ok(releve.includes(ligne), 'ligne #3 du relevé introuvable : ajuster ce test');
  const enTrop = releve.replace(ligne, `${ligne}\n| 11 | css-what | GHSA-0000-0000-0000 | 8.1.0 | 7.0.0 | ouverte |`);
  assert.notDeepEqual(tableauDesAlertes(enTrop), tableauAttendu(versions));
  const inverse = releve.replace('| Corrigée en | Verrouillé |', '| Verrouillé | Corrigée en |');
  assert.notEqual(inverse, releve);
  assert.notDeepEqual(tableauDesAlertes(inverse), tableauAttendu(versions));
});

test('état d’une alerte : une copie touchée n’est « justifiée » que pour un paquet de JUSTIFIES', () => {
  const copie = (version) => [{ version, nombres: version.split('.').map(Number) }];
  // cross-spawn redescendu dans la plage : ouverte, jamais justifiée (scénario de la relecture).
  assert.equal(etat('cross-spawn', copie('7.1.0'), [7, 0, 0], [7, 1, 1]), 'ouverte');
  assert.equal(etat('cross-spawn', copie('7.1.1'), [7, 0, 0], [7, 1, 1]), 'corrigée');
  // domutils : bornes de la plage >=2.8.0 <4.1.0, essayées de chaque côté.
  assert.equal(etat('domutils', copie('2.8.0'), [2, 8, 0], [4, 1, 0]), 'justifiée');
  assert.equal(etat('domutils', copie('4.0.2'), [2, 8, 0], [4, 1, 0]), 'justifiée');
  assert.equal(etat('domutils', copie('2.7.0'), [2, 8, 0], [4, 1, 0]), 'non touchée');
  assert.equal(etat('domutils', copie('4.1.0'), [2, 8, 0], [4, 1, 0]), 'corrigée');
});
