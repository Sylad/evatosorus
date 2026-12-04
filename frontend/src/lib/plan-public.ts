/**
 * L28 — ce que la page « Plan de travail » publie du plan (.cadence/raf.yaml, tenu par raf).
 * Règles alignées sur finance-tracker (frontend/scripts/plan-data.mjs) :
 *
 *   1. seuls les lots `visible: true` (changements pour le visiteur) et non abandonnés ;
 *   2. TITRE PUBLIC seulement, jamais le titre brut du plan : le champ `public:` du lot,
 *      sinon le titre de son entrée Nouveautés, sinon le lot est masqué ; les lots de
 *      processus (revues, audits, campagnes) exigent un `public:` ;
 *   3. liste blanche : id, titre public, état, date de livraison, décompte des
 *      sous-tâches non abandonnées — jamais les notes, verdicts UX, raisons, titres de
 *      sous-tâches ;
 *   4. un titre public non conforme (> 80 caractères, chemin, fichier, nom de technique,
 *      identifiant de lot, sujet de sécurité) fait échouer le build : on corrige le
 *      plan, on ne publie pas.
 *
 * Module pur, testé par node --test (scripts/plan-public.test.mjs) ; la page l'appelle
 * au build.
 */
import { parse } from 'yaml';

export type PublicStatus = 'doing' | 'todo' | 'done';

export interface PublicLot {
  id: string;
  title: string;
  status: PublicStatus;
  /** Lot terminé : date de livraison (YYYY-MM-DD) si le plan la connaît. */
  finished?: string;
  /** Sous-tâches non abandonnées : combien sont faites sur combien. */
  tasks?: { done: number; total: number };
  /** Autres lots du même groupe au même titre public, fondus dans cette ligne. */
  also?: string[];
}

export interface PublicPlan {
  doing: PublicLot[];
  todo: PublicLot[];
  /** Les RECENT_DONE derniers lots terminés publiés, le plus récent en haut. */
  done: PublicLot[];
  counts: { doing: number; todo: number; done: number };
}

/** Nombre de lots livrés affichés (« récemment livré »). */
export const RECENT_DONE = 8;
export const PUBLIC_TITLE_MAX = 80;

const STATUSES: ReadonlySet<string> = new Set(['doing', 'todo', 'done']);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: unknown): string | undefined => (typeof v === 'string' && DAY.test(v) ? v : undefined);
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Même liste noire que finance-tracker (comparaison sans casse ni accents).
const DENY = [
  /securit/, /faille/, /spoof/, /injection/, /\btoken/, /\bjeton/, /secret/,
  /mot de passe/, /password/, /\bpin\b/, /\bcve\b/, /vulnerab/, /\bxss\b/,
  /\bcsrf\b/, /x-forwarded/, /forgeable/, /\bauth/, /bypass/,
];
const isDenied = (title: unknown) => DENY.some((re) => re.test(fold(String(title ?? ''))));

/** Lots de processus : jamais publiés sans `public:` explicite. */
const PROCESS = [/^revue\b/, /^audit\b/, /^campagne\b/];
const isProcessLot = (title: unknown) => PROCESS.some((re) => re.test(fold(String(title ?? '')).trim()));

/** Ce qui rend un titre public non conforme, dans l'ordre des règles ; null s'il est conforme. */
function titleProblem(t: string): string | null {
  if (!t) return 'vide';
  if (t.length > PUBLIC_TITLE_MAX) return `${t.length} caractères (> ${PUBLIC_TITLE_MAX})`;
  if (t.includes('/')) return 'contient « / »';
  if (/\.ya?ml\b/i.test(t)) return 'cite un fichier';
  if (/localstorage/i.test(t)) return 'nom de technique';
  if (/\bL\d+\b/.test(t)) return 'cite un identifiant de lot';
  if (isDenied(t)) return 'liste noire sécurité';
  return null;
}

/** Titre montré au visiteur ; non conforme → erreur (le build échoue). */
export function checkPublicTitle(title: unknown, where: string): string {
  const t = String(title ?? '').trim();
  const why = titleProblem(t);
  if (why) throw new Error(`titre public de ${where} non conforme (${why}) : « ${t} »`);
  return t;
}

/** Entrées Nouveautés (du plus récent au plus ancien) → titre de la plus récente citant chaque lot. */
export function newsTitlesByLot(entries: readonly { title?: unknown; lots?: unknown }[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of entries) {
    if (typeof e?.title !== 'string' || !Array.isArray(e.lots)) continue;
    for (const id of e.lots) if (!m.has(String(id))) m.set(String(id), e.title);
  }
  return m;
}

/** Un lot du plan et sa date de tri (livraison, sinon début, sinon création). */
interface Sorted {
  lot: PublicLot;
  sortKey: string;
}

type Raw = Record<string, unknown>;

/** Lot visible, identifié, d'un état publié et hors liste noire. */
function isPublishable(r: Raw): r is Raw & { id: string; status: PublicStatus } {
  return r.visible === true && typeof r.id === 'string'
    && typeof r.status === 'string' && STATUSES.has(r.status)
    && !isDenied(r.title);
}

/** `public:` du lot, sinon le titre de sa Nouveauté (jamais pour un lot de processus). */
function rawPublicTitle(r: Raw & { id: string }, newsTitles: ReadonlyMap<string, string | undefined>): unknown {
  if (r.public != null || isProcessLot(r.title)) return r.public;
  return newsTitles.get(r.id);
}

/** Sous-tâches non abandonnées (et hors liste noire) : faites sur total ; rien sans sous-tâche. */
function taskCounts(tasks: unknown): PublicLot['tasks'] {
  if (!Array.isArray(tasks)) return undefined;
  const states = tasks
    .filter((t): t is Raw => typeof t === 'object' && t !== null && !isDenied((t as Raw).title))
    .map((t) => t.status)
    .filter((s) => s !== 'dropped');
  return states.length ? { done: states.filter((s) => s === 'done').length, total: states.length } : undefined;
}

function toPublic(raw: unknown, newsTitles: ReadonlyMap<string, string | undefined>): Sorted | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Raw;
  if (!isPublishable(r)) return null;
  const title = rawPublicTitle(r, newsTitles);
  if (title == null) return null;
  const lot: PublicLot = { id: r.id, title: checkPublicTitle(title, r.id), status: r.status };
  const finished = day(r.finished);
  if (lot.status === 'done' && finished) lot.finished = finished;
  const tasks = taskCounts(r.tasks);
  if (tasks) lot.tasks = tasks;
  return { lot, sortKey: finished ?? day(r.started) ?? day(r.created) ?? '' };
}

/**
 * Revue UX L28 : deux lots d'un même groupe au même titre public (une Nouveauté qui en
 * raconte deux) ne font qu'une ligne — la première de la liste reçue (la plus récente
 * pour les livrés), étapes additionnées, les autres identifiants en `also`.
 */
function mergeSameTitle(group: PublicLot[]): PublicLot[] {
  const byTitle = new Map<string, PublicLot>();
  for (const l of group) {
    const kept = byTitle.get(l.title);
    if (!kept) {
      byTitle.set(l.title, { ...l });
      continue;
    }
    kept.also = [...(kept.also ?? []), l.id];
    if (l.tasks) {
      const t = kept.tasks ?? { done: 0, total: 0 };
      kept.tasks = { done: t.done + l.tasks.done, total: t.total + l.tasks.total };
    }
  }
  return [...byTitle.values()];
}

export function publicPlan(
  plan: unknown,
  { newsTitles = new Map() }: { newsTitles?: ReadonlyMap<string, string | undefined> } = {},
): PublicPlan {
  const rawLots = typeof plan === 'object' && plan !== null ? (plan as { lots?: unknown }).lots : null;
  const lots = (Array.isArray(rawLots) ? rawLots : []).map((l) => toPublic(l, newsTitles)).filter((l) => l !== null);
  const inStatus = (status: PublicStatus) => lots.filter(({ lot }) => lot.status === status);
  const doing = mergeSameTitle(inStatus('doing').map(({ lot }) => lot));
  const todo = mergeSameTitle(inStatus('todo').map(({ lot }) => lot));
  // Tri stable : à date égale, le lot le plus loin dans le plan (le plus récent) d'abord.
  const done = mergeSameTitle(inStatus('done')
    .map((l, i) => ({ l, i }))
    .sort((a, b) => b.l.sortKey.localeCompare(a.l.sortKey) || b.i - a.i)
    .map(({ l }) => l.lot));
  return {
    doing,
    todo,
    done: done.slice(0, RECENT_DONE),
    counts: { doing: doing.length, todo: todo.length, done: done.length },
  };
}

/** Lit le texte de raf.yaml (schéma YAML 1.2 core : dates laissées en texte). */
export function parsePublicPlan(
  yamlText: string,
  newsEntries: readonly { title?: unknown; lots?: unknown }[] = [],
): PublicPlan {
  return publicPlan(parse(yamlText), { newsTitles: newsTitlesByLot(newsEntries) });
}

const count = (n: number, one: string, many: string) => `${n}\u00a0${n > 1 ? many : one}`;

/** Bandeau de décomptes de la page : groupes vides omis (pas de « 0 prévu »). */
export function planSummary(counts: PublicPlan['counts']): string[] {
  return [
    counts.doing ? count(counts.doing, 'travail en cours', 'travaux en cours') : '',
    counts.todo ? count(counts.todo, 'prévu', 'prévus') : '',
    counts.done ? count(counts.done, 'livré', 'livrés') : '',
  ].filter(Boolean);
}

/** Avancement d'un lot : « 1 étape faite sur 2 », « 2 étapes faites sur 3 » (0 et 1 au singulier). */
export function stepsLabel({ done, total }: { done: number; total: number }): string {
  return `${done}\u00a0${done > 1 ? 'étapes faites' : 'étape faite'}\u00a0sur\u00a0${total}`.replace(/ /g, '\u00a0');
}
