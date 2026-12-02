// L55 — Images et premier écran (D-53), dans le navigateur, sur le site construit (frontend/dist).
// Pas de mesure de performance : on lit la position de chaque <img> et ses attributs.
// Pages : chaque gabarit qui porte des images, à 1440×900 et 390×844, en haut de page.
// R1 — aucune image du premier écran (haut de sa boîte au-dessus du bas de la fenêtre) en loading="lazy".
// R2 — une image en loading="eager" entre dans le premier écran à au moins une des deux largeurs
//      (sinon elle doit attendre le défilement).
// R3 — toute <img> de la page, y compris celles rendues côté client, porte width et height.
// R4 — accueil : le poster de la vidéo (rendu côté client) est en eager et fetchpriority="high".
// Les tuiles Leaflet de /carte/ (servies par Esri/OSM, posées par la bibliothèque) sont hors champ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupBrowser } from './lib/e2e-dist.mjs';

const PAGES = [
  '/', '/about/', '/codex/', '/comprendre/', '/films/', '/films/dominion-2022/',
  '/periodes/', '/periodes/trias/', '/vitrines/', '/nouveautes/',
  // Reconstitution en paysage + squelette, reconstitution en hauteur + squelette (Coelophysis),
  // fossile seul, sans illustration.
  '/especes/tyrannosaurus-rex/', '/especes/coelophysis-bauri/', '/especes/aardonyx-celestae/',
  '/especes/abdarainurus-barsboldi/',
];
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

const releve = (page) => page.evaluate(() => [...document.querySelectorAll('img')]
  .filter((i) => !i.closest('video') && !i.classList.contains('leaflet-tile') && !i.closest('#evato-lightbox'))
  .map((i, n) => {
    const b = i.getBoundingClientRect();
    return {
      id: `${n}:${i.getAttribute('src')}`,
      shown: b.width > 0 && b.height > 0,
      above: b.width > 0 && b.height > 0 && b.top + window.scrollY < window.innerHeight,
      loading: i.getAttribute('loading'),
      sized: Number(i.getAttribute('width')) > 0 && Number(i.getAttribute('height')) > 0,
    };
  }));

// Écarts R1 et R3 d'un relevé ; cumule dans `seen` (id → vu au premier écran / en eager).
function ecarts(list, label, seen) {
  const out = [];
  for (const img of list) {
    if (img.above && img.loading === 'lazy') out.push(`R1 ${label} : ${img.id} dans le premier écran mais lazy`);
    if (!img.sized) out.push(`R3 ${label} : ${img.id} sans width/height`);
    const prev = seen.get(img.id) ?? { above: false, eager: false };
    seen.set(img.id, { above: prev.above || img.above, eager: prev.eager || (img.shown && img.loading === 'eager') });
  }
  return out;
}

test('R1–R3 — images du premier écran en eager, les autres en lazy, toutes dimensionnées', { timeout: 240_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const failures = [];
  const byPage = new Map(PAGES.map((p) => [p, new Map()]));
  for (const viewport of VIEWPORTS) {
    const context = await env.browser.newContext({ viewport });
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(`${env.base}${path}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      failures.push(...ecarts(await releve(page), `${viewport.width}px ${path}`, byPage.get(path)));
    }
    await context.close();
  }
  for (const [path, seen] of byPage) {
    const tardives = [...seen].filter(([, v]) => v.eager && !v.above).map(([id]) => id);
    for (const id of tardives) failures.push(`R2 ${path} : ${id} en eager mais sous le premier écran aux deux largeurs`);
  }
  assert.deepEqual(failures, []);
});

test('R4 — accueil : le poster de la vidéo est en eager et prioritaire', { timeout: 60_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: VIEWPORTS[0] });
  const page = await context.newPage();
  await page.goto(`${env.base}/`, { waitUntil: 'load' });
  const poster = page.locator('img.hero-poster');
  await poster.waitFor({ state: 'attached' });
  assert.equal(await poster.getAttribute('loading'), 'eager');
  assert.equal(await poster.getAttribute('fetchpriority'), 'high');
  assert.equal(await poster.getAttribute('width'), '1600');
  assert.equal(await poster.getAttribute('height'), '1200');
  await context.close();
});
