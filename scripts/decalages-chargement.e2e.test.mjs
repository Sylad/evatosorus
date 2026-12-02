// L56 — Décalages de mise en page au chargement (D-53, QA f6fc12b), sur le site construit.
//
// La QA avait relevé un CLS ≥ 0,1 sur /about/ à 1440 px (vidéo du hero), /carte/ à 390 px
// (p.map-note) et / à 390 px (div.landing-stats). Une valeur de CLS mesurée dans Chromium sans
// tête ne fait PAS foi (règle de Sylvain du 2026-11-21) : ce test n'en mesure aucune ; la
// confirmation se fait en vrai Chrome (mini-blue). Il vérifie les trois causes trouvées :
//
// R1 — Ce qui arrive après la page (JS : la carte client:only ; vidéos) ne déplace rien :
//      chaque élément suivi a, page servie sans *.js ni *.mp4, la position et la hauteur
//      qu'il a une fois tout chargé (carte montée). C'est la « place réservée avant chargement ».
// R2 — Le texte qui précède un élément suivi est écrit dans des polices préchargées
//      (<link rel=preload> dont le media s'applique) : sinon il s'affiche d'abord en police de
//      repli, change de nombre de lignes à l'arrivée de Crimson Text et tout ce qui suit saute
//      (une ligne de la lede sur /about/, de la citation sur /).
// R3 — Les polices du site ont une police de repli à leur chasse (size-adjust), dans la pile.
// R4 — Le rendu final ne change pas : colonne /about/ à 630 px (70ch d'origine), vidéo dimensionnée,
//      réserve de la carte = hauteur de la carte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupBrowser } from './lib/e2e-dist.mjs';

// 2 px : arrondis ; une ligne de texte gagnée ou perdue en fait 25 à 32.
const TOL = 2;
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
// [page, élément signalé par la QA, sélecteurs suivis (l'élément et ce qui l'entoure)]
const CASES = [
  ['/about/', '.about-hero video', ['.about > header', '.about-hero', '.about-hero video', '.about > section']],
  ['/carte/', 'p.map-note', ['.map-header', '.map-legend', 'p.map-note', '.map-sites']],
  ['/', 'div.landing-stats', ['.landing-tagline', '.landing-nav', '.landing-sub', 'div.landing-stats']],
];

const boites = (page, sels) => page.evaluate((sels) => sels.map((sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top + window.scrollY, height: r.height };
}), sels);

// Dans la page : polices du texte qui précède l'élément `cible` dans le flux (le sien ne
// change que sa hauteur, pas sa place), et fichiers de police préchargés à cette largeur.
function policesAvant(cible) {
  const fin = document.querySelector(cible);
  // Les barres fixes, absolues ou collantes ne poussent rien.
  const horsFlux = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      if (['fixed', 'absolute', 'sticky'].includes(getComputedStyle(a).position)) return true;
    }
    return false;
  };
  const visible = (el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && !el.closest('svg, noscript, .codex-sidebar, [aria-hidden="true"]');
  };
  const polices = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  // Ordre du document : on s'arrête au début de `fin` (qui peut n'avoir aucun texte, la vidéo).
  const debut = document.createRange();
  debut.setStartBefore(fin);
  debut.collapse(true);
  for (let n = walker.nextNode(); n && debut.comparePoint(n, 0) < 0; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || !visible(el) || horsFlux(el)) continue;
    const cs = getComputedStyle(el);
    polices.push({ famille: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), graisse: Number(cs.fontWeight), style: cs.fontStyle });
  }
  const precharges = [...document.querySelectorAll('link[rel="preload"][as="font"]')]
    .filter((l) => !l.media || matchMedia(l.media).matches)
    .map((l) => new URL(l.href).pathname.split('/').pop());
  return { polices, precharges };
}

// Fichier woff2 (sous-ensemble latin, celui du français) qui sert une police calculée.
function fichierDePolice({ famille, graisse, style }) {
  if (famille === 'Cinzel') return 'cinzel-latin-wght-normal.woff2';
  if (famille !== 'Crimson Text') return null;
  let g = 400;
  if (graisse >= 650) g = 700;
  else if (graisse >= 550) g = 600;
  return `crimson-text-latin-${g}-${style === 'italic' ? 'italic' : 'normal'}.woff2`;
}

async function releve(env, viewport, path, sels, sansScripts) {
  const context = await env.browser.newContext({ viewport });
  const page = await context.newPage();
  if (sansScripts) await page.route(/\.js(\?|$)|\.mp4(\?|$)/, (r) => r.abort());
  await page.goto(`${env.base}${path}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const carte = await page.evaluate(() => !!document.querySelector('.paleo-map'));
  if (!sansScripts && path === '/carte/') await page.locator('.paleo-map').waitFor();
  if (sansScripts) assert.equal(carte, false, 'relevé sans JS pollué : la carte est montée');
  const out = await boites(page, sels);
  await context.close();
  return out;
}

for (const [path, signale, sels] of CASES) {
  for (const viewport of Object.values(VIEWPORTS)) {
    test(`R1 ${path} ${viewport.width} px — ${signale} : place réservée avant JS et vidéo`, { timeout: 60_000 }, async (t) => {
      const env = await setupBrowser(t);
      if (!env) return;
      const avant = await releve(env, viewport, path, sels, true);
      const final = await releve(env, viewport, path, sels, false);
      const ecarts = [];
      sels.forEach((sel, i) => {
        const a = avant[i]; const f = final[i];
        if (!a || !f) { ecarts.push(`${sel} absent`); return; }
        if (Math.abs(a.top - f.top) > TOL) ecarts.push(`${sel} : haut ${a.top.toFixed(1)} avant, ${f.top.toFixed(1)} final`);
        if (Math.abs(a.height - f.height) > TOL) ecarts.push(`${sel} : hauteur ${a.height.toFixed(1)} avant, ${f.height.toFixed(1)} final`);
      });
      assert.deepEqual(ecarts, []);
    });

    test(`R2 ${path} ${viewport.width} px — le texte avant ${signale} est en polices préchargées`, { timeout: 60_000 }, async (t) => {
      const env = await setupBrowser(t);
      if (!env) return;
      const context = await env.browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto(`${env.base}${path}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(policesAvant, signale);
      await context.close();
      const fichiers = [...new Set(r.polices.map(fichierDePolice).filter(Boolean))].sort();
      assert.ok(fichiers.includes('crimson-text-latin-400-normal.woff2') || fichiers.some((f) => f.includes('600')), `aucun texte relevé avant ${signale} : ${fichiers}`);
      const manquants = fichiers.filter((f) => !r.precharges.includes(f));
      assert.deepEqual(manquants, [], `polices utilisées : ${fichiers.join(', ')} ; préchargées : ${r.precharges.join(', ')}`);
      // Pas de préchargement inutile à cette largeur (le navigateur l'annonce en console).
      const page2 = await (await env.browser.newContext({ viewport })).newPage();
      const avert = [];
      page2.on('console', (m) => { if (/preloaded using link preload but not used/.test(m.text())) avert.push(m.text()); });
      await page2.goto(`${env.base}${path}`, { waitUntil: 'load' });
      await page2.waitForTimeout(3500);
      assert.deepEqual(avert, []);
    });
  }
}

test('R3 — polices de repli à la chasse de Crimson Text et Cinzel, dans la pile', { timeout: 60_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: VIEWPORTS.desktop });
  const page = await context.newPage();
  // Polices du site bloquées : on regarde ce que le navigateur peint en attendant.
  await page.route(/\/fonts\//, (r) => r.abort());
  await page.goto(`${env.base}/about/`, { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const faces = [...document.fonts].filter((f) => /Repli/.test(f.family));
    const c = document.createElement('canvas').getContext('2d');
    const w = (f) => { c.font = f; return c.measureText('Pendant le Mésozoïque, les continents dérivent').width; };
    return {
      body: css.getPropertyValue('--font-body'),
      display: css.getPropertyValue('--font-display'),
      faces: faces.length,
      // La face de repli doit être plus étroite que la police système brute (size-adjust < 100 %).
      repliPlusEtroit: w('400 100px "Crimson Text Repli"') < w('400 100px "Liberation Serif"') * 0.99,
      cinzelPlusLarge: w('400 100px "Cinzel Repli"') > w('400 100px "Liberation Serif"') * 1.05,
    };
  });
  await context.close();
  assert.match(r.body, /["']Crimson Text["'],\s*["']Crimson Text Repli["']/);
  assert.match(r.display, /["']Cinzel["'],\s*["']Cinzel Repli["']/);
  assert.equal(r.faces, 6);
  // Sans Liberation Serif ni Times sur la machine, local() ne trouve rien : pas de conclusion.
  if (!r.repliPlusEtroit && !r.cinzelPlusLarge) { t.skip('ni Times New Roman ni Liberation Serif installés'); return; }
  assert.ok(r.repliPlusEtroit, 'Crimson Text Repli non ajustée');
  assert.ok(r.cinzelPlusLarge, 'Cinzel Repli non ajustée');
});

test('R4 — rendu final inchangé : colonne /about/, vidéo du hero, réserve de la carte', { timeout: 60_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: VIEWPORTS.desktop });
  const page = await context.newPage();
  await page.goto(`${env.base}/about/`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const about = await page.evaluate(() => {
    const a = document.querySelector('.about');
    const video = document.querySelector('.about-hero video');
    // 70ch de l'ancienne règle, mesurés dans la police finale : la colonne ne doit pas bouger.
    const probe = document.createElement('div');
    probe.style.cssText = 'width:70ch;position:absolute;visibility:hidden';
    a.append(probe);
    const ch70 = probe.getBoundingClientRect().width;
    probe.remove();
    return {
      colonne: Math.round(a.getBoundingClientRect().width * 10) / 10,
      ch70: Math.round(ch70 * 10) / 10,
      video: [video.getAttribute('width'), video.getAttribute('height')],
      ratio: getComputedStyle(video.parentElement).aspectRatio,
    };
  });
  assert.equal(about.colonne, about.ch70, 'la colonne /about/ doit garder ses 70ch d\'origine');
  // 1280×960 : dimensions natives de hero-trex-3.mp4, recadrée en cover dans la boîte 16/9.
  assert.deepEqual(about.video, ['1280', '960']);
  assert.equal(about.ratio, '16 / 9');

  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto(`${env.base}/carte/`, { waitUntil: 'load' });
  await page.locator('.paleo-map').waitFor();
  const h = await page.evaluate(() => ({
    reserve: getComputedStyle(document.querySelector('.map-slot')).minHeight,
    slot: document.querySelector('.map-slot').getBoundingClientRect().height,
    carte: document.querySelector('.paleo-map-frame').getBoundingClientRect().height,
  }));
  await context.close();
  assert.equal(h.reserve, `${h.carte}px`);
  assert.equal(h.slot, h.carte, 'la réserve ne doit rien ajouter sous la carte');
});
