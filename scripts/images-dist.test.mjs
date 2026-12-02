// L55 — Images (D-53 : « lazy-load sous le pli », mise en page stable), sur TOUT le site construit.
// Lit frontend/dist (lancer `npx astro build` avant). Aucune mesure de performance : seulement
// les attributs que le navigateur lit avant d'avoir chargé l'image.
// R1 — le lecteur d'en-têtes (src/lib/image-size.mjs) rend les dimensions des JPEG et PNG du site.
// R2 — chaque <img> de chaque page porte width et height (entiers > 0) : la place est réservée.
// R3 — width/height ont le rapport de l'image servie (± 1 %), sauf dans les vignettes du codex
//      (.card-image : boîte 16:10 fixée par le CSS, image en object-fit).
// R4 — chaque <img> dit son chargement : loading="lazy" ou loading="eager", rien d'implicite.
// R5 — au plus une image en fetchpriority="high" par page ; elle est en eager et c'est la
//      première <img> affichée de la page (les <img> de repli dans une <video> ne comptent pas).
// R6 — l'image du haut de page : /comprendre/, fiche film, fiche espèce illustrée ont la leur en
//      fetchpriority="high" ; ailleurs le haut de page est une vidéo ou du texte, et aucune image
//      n'est prioritaire. L'accueil rend son poster côté client (HeroVideoCycle, client:only) :
//      absent du HTML construit, il est vérifié dans le navigateur.
// Quelles images tombent dans le premier écran (et l'accueil) : scripts/images-premier-ecran.e2e.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DIST } from './lib/e2e-dist.mjs';
import { sizeOfBuffer } from '../frontend/src/lib/image-size.mjs';

const PUBLIC = new URL('../frontend/public/', import.meta.url).pathname;

const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.html')) out.push(p);
  }
  return out;
};

let cache;
const pages = () => {
  if (cache) return cache;
  if (!existsSync(join(DIST, 'index.html'))) {
    throw new Error('frontend/dist absent (site non construit) : lancer `cd frontend && ../scripts/avec-node.sh npx astro build` avant npm run test:scripts');
  }
  cache = walk(DIST).map((f) => {
    const html = readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>|<template[\s\S]*?<\/template>/g, '');
    return { route: f.slice(DIST.length), html };
  });
  return cache;
};

const imgs = (html) => [...html.matchAll(/<img\b[^>]*>/g)].map((m) => ({ tag: m[0], at: m.index }));
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
// <img> affichées : celles de repli dans une <video> ne le sont que sans lecteur vidéo.
const shown = (html) => imgs(html.replace(/<video[\s\S]*?<\/video>/g, (v) => ' '.repeat(v.length)));

const sizes = new Map();
const intrinsic = (src) => {
  if (!sizes.has(src)) sizes.set(src, sizeOfBuffer(readFileSync(join(PUBLIC, decodeURIComponent(src.slice(1))))));
  return sizes.get(src);
};

test('R1 — lecteur d\'en-têtes : JPEG (SOF) et PNG (IHDR) du site, null sinon', () => {
  assert.deepEqual(sizeOfBuffer(readFileSync(join(PUBLIC, 'hero-trex-poster.jpg'))), { width: 1600, height: 1200 });
  assert.deepEqual(sizeOfBuffer(readFileSync(join(PUBLIC, 'favicon-32.png'))), { width: 32, height: 32 });
  assert.equal(sizeOfBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
});

test('R2 — chaque <img> porte width et height, sur toutes les pages construites', () => {
  const failures = [];
  let n = 0;
  for (const { route, html } of pages()) {
    for (const { tag } of imgs(html)) {
      n++;
      const w = Number(attr(tag, 'width'));
      const h = Number(attr(tag, 'height'));
      if (!(Number.isInteger(w) && w > 0 && Number.isInteger(h) && h > 0)) failures.push(`${route} : ${tag.slice(0, 120)}`);
    }
  }
  assert.ok(n > 9000, `seulement ${n} <img> trouvées : le build est-il complet ?`);
  assert.deepEqual(failures.slice(0, 20), [], `${failures.length} <img> sans width/height`);
});

test('R3 — width/height suivent le rapport de l\'image servie (hors vignettes du codex)', () => {
  const failures = [];
  for (const { route, html } of pages()) {
    for (const { tag, at } of imgs(html)) {
      const src = attr(tag, 'src') ?? '';
      if (!src.startsWith('/') || html.slice(Math.max(0, at - 200), at).includes('card-image')) continue;
      const real = intrinsic(src);
      const ratio = Number(attr(tag, 'width')) / Number(attr(tag, 'height'));
      if (!real || Math.abs(ratio / (real.width / real.height) - 1) > 0.01) {
        failures.push(`${route} : ${src} déclaré ${attr(tag, 'width')}×${attr(tag, 'height')}, fichier ${real?.width}×${real?.height}`);
      }
    }
  }
  assert.deepEqual(failures.slice(0, 20), [], `${failures.length} <img> au mauvais rapport`);
});

test('R4 — chaque <img> dit loading="lazy" ou loading="eager"', () => {
  const failures = [];
  for (const { route, html } of pages()) {
    for (const { tag } of imgs(html)) {
      if (!['lazy', 'eager'].includes(attr(tag, 'loading'))) failures.push(`${route} : ${tag.slice(0, 120)}`);
    }
  }
  assert.deepEqual(failures.slice(0, 20), [], `${failures.length} <img> sans loading explicite`);
});

test('R5 — au plus une image prioritaire par page, en eager, et c\'est la première affichée', () => {
  const failures = [];
  for (const { route, html } of pages()) {
    const all = imgs(html).filter(({ tag }) => attr(tag, 'fetchpriority') === 'high');
    if (all.length > 1) failures.push(`${route} : ${all.length} images en fetchpriority="high"`);
    if (!all.length) continue;
    const [hero] = all;
    if (attr(hero.tag, 'loading') !== 'eager') failures.push(`${route} : image prioritaire en loading="${attr(hero.tag, 'loading')}"`);
    if (shown(html)[0]?.at !== hero.at) failures.push(`${route} : l'image prioritaire n'est pas la première affichée`);
  }
  assert.deepEqual(failures.slice(0, 20), [], `${failures.length} écarts`);
});

// Route → l'image du haut de page (sélecteur lisible, motif sur la balise), ou null.
const HAUT_DE_PAGE = [
  [/^comprendre\/index\.html$/, /src="\/species-life\/tyrannosaurus-rex-openart-20260528\.jpg"/],
  [/^films\/[^/]+\/index\.html$/, /src="\/films\/[^"]+\.jpg" alt="Affiche de /],
  // Fiche espèce : seulement si elle a une illustration (sinon le texte « Pas encore… »).
  [/^especes\/[^/]+\/index\.html$/, (html) => (html.includes('class="image-fallback"') ? null : /alt="[^"]*"[^>]*fetchpriority/)],
];

test('R6 — l\'image du haut de page est prioritaire là où il y en a une, nulle part ailleurs', () => {
  const failures = [];
  let heroes = 0;
  for (const { route, html } of pages()) {
    const rule = HAUT_DE_PAGE.find(([re]) => re.test(route))?.[1];
    const want = typeof rule === 'function' ? rule(html) : rule ?? null;
    const hero = imgs(html).find(({ tag }) => attr(tag, 'fetchpriority') === 'high');
    if (want && !hero) failures.push(`${route} : pas d'image prioritaire en haut de page`);
    else if (want && !want.test(hero.tag)) failures.push(`${route} : image prioritaire inattendue ${hero.tag.slice(0, 100)}`);
    else if (!want && hero) failures.push(`${route} : image prioritaire alors que le haut de page n'est pas une image`);
    if (hero) heroes++;
  }
  assert.deepEqual(failures.slice(0, 20), [], `${failures.length} écarts`);
  // 1 comprendre + 7 films + 1008 espèces illustrées au build du 2026-12-02.
  assert.ok(heroes >= 1000, `seulement ${heroes} pages avec une image de haut de page`);
});
