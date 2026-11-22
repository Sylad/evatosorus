// L29 — veille et enrichissement du contenu (consigne de Sylvain du 02-10) : chaque fait
// ajouté ou corrigé par la veille a ses sources en ligne citées et datées, la date de
// dernière revue est affichée et suit la donnée, aucune image n'entre par la veille.
// Source : frontend/src/data/veille.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  REVUE, DECOUVERTES, REVISIONS, KIND_LABELS, prochaineRevue, moisAnnee,
} from '../frontend/src/data/veille.mjs';
import { formatDay } from '../frontend/src/lib/format-date.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const seedIds = new Set([...read('../frontend/src/data/species.seed.ts').matchAll(/^\s+id: '([^']+)'/gm)].map((m) => m[1]));
const generated = JSON.parse(read('../frontend/src/data/generated/species.generated.json'));
const speciesIds = new Set([...seedIds, ...generated.species.map((s) => s.id)]);
const filmIds = new Set([...read('../frontend/src/data/films.ts').matchAll(/^\s+id: '([^']+)'/gm)].map((m) => m[1]));

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d) => ISO.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;

function checkSources(where, sources) {
  assert.ok(Array.isArray(sources) && sources.length > 0, `${where} : aucune source`);
  for (const s of sources) {
    assert.match(s.url, /^https:\/\/[^\s]+$/, `${where} : URL de source invalide (${s.url})`);
    assert.ok(s.label?.trim().length >= 10, `${where} : source sans libellé`);
    assert.ok(validDay(s.date), `${where} : source non datée (${s.date})`);
    assert.ok(s.date <= REVUE.derniere, `${where} : source datée après la revue (${s.date})`);
  }
}

test('la revue a une date valide et un rythme ; la prochaine se calcule au même jour du mois', () => {
  assert.ok(validDay(REVUE.derniere));
  assert.ok(REVUE.rythmeMois >= 1 && REVUE.rythmeMois <= 12);
  assert.equal(prochaineRevue('2026-11-22', 3), '2027-02-22');
  assert.equal(prochaineRevue('2026-11-30', 3), '2027-02-28');
  assert.equal(prochaineRevue('2027-11-30', 3), '2028-02-29');
  assert.equal(prochaineRevue('2026-10-15', 3), '2027-01-15');
  assert.equal(moisAnnee('2027-02-22'), 'février 2027');
});

test('chaque découverte : genre connu, date, sources datées, de la plus récente à la plus ancienne', () => {
  const ids = new Set();
  for (const d of DECOUVERTES) {
    assert.ok(!ids.has(d.id), `id en double : ${d.id}`);
    ids.add(d.id);
    assert.ok(KIND_LABELS[d.kind], `${d.id} : genre inconnu ${d.kind}`);
    assert.ok(validDay(d.date) && d.date <= REVUE.derniere, `${d.id} : date ${d.date}`);
    assert.ok(d.title.trim() && d.text.trim().length >= 80, `${d.id} : titre ou texte vide`);
    checkSources(d.id, d.sources);
    // La date affichée est celle de l'annonce : la source la plus ancienne.
    assert.equal(d.date, d.sources.map((s) => s.date).sort()[0], `${d.id} : date ≠ première source`);
  }
  const dates = DECOUVERTES.map((d) => d.date);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'ordre décroissant attendu');
});

test('les découvertes renvoient à des fiches et des films qui existent', () => {
  for (const d of DECOUVERTES) {
    for (const id of d.speciesIds ?? []) assert.ok(speciesIds.has(id), `${d.id} : espèce inconnue ${id}`);
    for (const id of d.filmIds ?? []) assert.ok(filmIds.has(id), `${d.id} : film inconnu ${id}`);
  }
});

test('chaque révision : fiche existante, date, raison, sources ; jamais d’image ajoutée par la veille', () => {
  const ids = new Set();
  for (const r of REVISIONS) {
    assert.ok(!ids.has(r.id), `révision en double : ${r.id}`);
    ids.add(r.id);
    assert.ok(speciesIds.has(r.id), `${r.id} : fiche inconnue`);
    assert.ok(validDay(r.date) && r.date <= REVUE.derniere, `${r.id} : date ${r.date}`);
    assert.ok(r.note.trim().length >= 20, `${r.id} : raison absente`);
    checkSources(r.id, r.sources);
    for (const k of Object.keys(r.patch ?? {})) {
      assert.ok(!/image|restoration|url/i.test(k), `${r.id} : la veille ne pose pas d’image ni de lien (${k}), à faire valider`);
      assert.notEqual(k, 'id');
    }
  }
  for (const d of DECOUVERTES) assert.ok(!('image' in d) && !('imageUrl' in d), `${d.id} : image dans une découverte`);
});

test('toute espèce citée comme nouvelle a sa fiche, révisée et sourcée', () => {
  for (const d of DECOUVERTES.filter((x) => x.kind === 'espece')) {
    const [main] = d.speciesIds ?? [];
    assert.ok(main && seedIds.has(main), `${d.id} : la nouvelle espèce n’a pas de fiche dans le seed`);
    assert.ok(REVISIONS.some((r) => r.id === main), `${main} : pas de révision datée`);
  }
});

test('les textes corrigés ne reviennent pas : plus de « 5 800 kg/cm² », plus de « poissons-eau »', () => {
  const tr = REVISIONS.find((r) => r.id === 'tyrannosaurus-rex');
  assert.ok(tr && !/kg\/cm/.test(tr.patch.blurb) && /newtons/.test(tr.patch.blurb));
  const ab = REVISIONS.find((r) => r.id === 'aberratiodontus-wui');
  assert.ok(ab && /oiseau/i.test(ab.patch.blurb));
});

// Contrôle du site construit (npm run build) : la page, la date et les révisions s'affichent.
const DIST = new URL('../frontend/dist/', import.meta.url);
const distFile = (p) => new URL(p, DIST);

test('dist : /decouvertes/ affiche la date de revue, la suivante et chaque source', (t) => {
  if (!existsSync(distFile('decouvertes/index.html'))) { t.skip('frontend/dist absent (npm run build)'); return; }
  const html = read('../frontend/dist/decouvertes/index.html').replace(/&#39;/g, '’');
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.ok(text.includes(`Contenu revu le ${formatDay(REVUE.derniere)}`), 'date de revue absente');
  assert.ok(text.includes(moisAnnee(prochaineRevue())), 'prochaine revue absente');
  for (const d of DECOUVERTES) {
    assert.ok(html.includes(`id="${d.id}"`), `${d.id} absente`);
    for (const s of d.sources) assert.ok(html.includes(`href="${s.url}"`), `${d.id} : source ${s.url} absente`);
  }
});

test('dist : chaque fiche révisée dit « Fiche revue le … » et la date de revue est dans la barre latérale', (t) => {
  if (!existsSync(distFile('decouvertes/index.html'))) { t.skip('frontend/dist absent (npm run build)'); return; }
  for (const r of REVISIONS) {
    const html = read(`../frontend/dist/especes/${r.id}/index.html`);
    assert.ok(html.includes(`Fiche revue le ${formatDay(r.date)}`), `${r.id} : mention de revue absente`);
    for (const s of r.sources) assert.ok(html.includes(`href="${s.url}"`), `${r.id} : source absente`);
  }
  const codex = read('../frontend/dist/codex/index.html');
  assert.ok(codex.includes(`Contenu revu le ${formatDay(REVUE.derniere)}`), 'barre latérale sans date de revue');
  assert.ok(!read('../frontend/dist/especes/tyrannosaurus-rex/index.html').includes('kg/cm'), 'ancien chiffre de morsure encore affiché');
});
