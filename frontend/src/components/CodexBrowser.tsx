import { useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { useWindowVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import type { Species } from '../data/species.types';
import { formatCount, formatDecimal, formatMass, formatRange } from '../lib/format-count.mjs';
import { longestWordEm, LS } from '../lib/title-fit.mjs';
import { PERIODS_BY_ID } from '../data/periods';

// Subset minimum nécessaire pour afficher une card. Pour préserver les
// optimisations bandwidth (codex.astro trim ~60% des champs avant de passer
// les props au island), on type explicitement ce sous-ensemble plutôt que
// de prendre `Species` complet.
export type SpeciesCardData = Pick<
  Species,
  'id' | 'name' | 'commonName' | 'taxonGroup' | 'diet' | 'periodId' | 'lengthM' | 'weightKg' | 'iconic' | 'imageUrl' | 'lifeRestorationUrl'
>;

const PAGE_SIZE = 60;
// L21 — délai de stabilisation avant d'annoncer le nombre de résultats : une rafale de
// frappes ne produit qu'une annonce, la valeur finale.
const ANNOUNCE_DELAY_MS = 700;
const INITIAL_STATE: FilterState = { q: '', period: 'all', diet: 'all', group: 'all' };

type FilterState = {
  q: string;
  period: 'all' | 'trias' | 'jurassique' | 'cretace';
  diet: 'all' | 'carnivore' | 'herbivore' | 'omnivore' | 'piscivore';
  group: string;
};

interface Props {
  species: SpeciesCardData[];
  taxonGroups: { id: string; label: string }[];
  taxonGroupLabels: Record<string, string>;
  dietLabels: Record<string, string>;
  dietIcons: Record<string, string>;
}

// Card height constants tuned with the existing CSS. cardHeight = card-image
// (16:10 ratio @ ~268px wide → ~167px tall) + body (~145px) + gap. We round to
// a constant tall enough for any card to avoid measurement loops.
const CARD_HEIGHT_PX = 360;
const COLUMN_MIN_WIDTH = 260;
const ROW_GAP_PX = 22;

const PERIOD_OPTIONS = ['all', 'trias', 'jurassique', 'cretace'] as const;
const PERIOD_LABELS: Record<FilterState['period'], string> = {
  all: 'Toutes',
  trias: 'Trias',
  jurassique: 'Jurassique',
  cretace: 'Crétacé',
};
const DIET_OPTIONS = ['all', 'carnivore', 'herbivore', 'omnivore', 'piscivore'] as const;
const dietOptionLabel = (d: FilterState['diet']) => (d === 'all' ? 'Tous' : d.charAt(0).toUpperCase() + d.slice(1));

type CardLabels = Pick<Props, 'taxonGroupLabels' | 'dietLabels' | 'dietIcons'>;

export function CodexBrowser({
  species,
  taxonGroups,
  taxonGroupLabels,
  dietLabels,
  dietIcons,
}: Props) {
  const [state, setState] = useState<FilterState>(INITIAL_STATE);
  const searchRef = useRef<HTMLInputElement>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);

  // Filtre + tri (iconic > avec image > alpha) appliqué au dataset complet.
  // Recomputé seulement quand `state` change.
  const filtered = useMemo(() => filterSpecies(species, state, taxonGroupLabels), [species, state, taxonGroupLabels]);

  // Pagination de la liste filtrée
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const endIdx = startIdx + PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, endIdx);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  // Reset à page 1 quand un filtre change
  useEffect(() => {
    setCurrentPage(1);
  }, [state.q, state.period, state.diet, state.group]);

  // Si on dépasse maxPage après un filtre, revenir à la dernière page valide
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const columns = useColumns(scrollRef, offsetRef);

  const rowVirtualizer = useWindowVirtualizer({
    count: Math.ceil(pageItems.length / columns),
    estimateSize: () => CARD_HEIGHT_PX + ROW_GAP_PX,
    overscan: 4,
    scrollMargin: offsetRef.current,
  });

  const startNum = startIdx + 1;
  const endNum = Math.min(endIdx, filtered.length);
  const emptyMessage = emptyMessageFor(state);
  const announcement = useAnnouncement(filtered, state);

  return (
    <div className="codex-browser">
      <div className="codex-filters">
        <div className="filter-row">
          <input
            ref={searchRef}
            type="search"
            placeholder="Rechercher (T-Rex, Diplodocus, théropode...)"
            value={state.q}
            onChange={(e) => setState((s) => ({ ...s, q: e.target.value }))}
            className="filter-search"
            aria-label="Recherche par nom"
          />
          <span className="filter-count">
            {filtered.length === 0
              ? '0 espèce'
              : <>{formatRange(startNum, endNum)}<span className="of-total"> sur {formatCount(filtered.length)}</span></>}
          </span>
          <span role="status" aria-live="polite" aria-atomic="true" className="codex-sr-only">{announcement}</span>
        </div>

        {/* L21 — état vide juste sous la recherche et le compteur, visible sans défiler
            (sous les filtres, il tombait hors de l'écran). */}
        {pageItems.length === 0 && (
          <EmptyState message={emptyMessage} onReset={() => { setState(INITIAL_STATE); searchRef.current?.focus(); }} />
        )}

        <FilterFieldsets state={state} setState={setState} taxonGroups={taxonGroups} />

        {totalPages > 1 && <Pagination currentPage={currentPage} totalPages={totalPages} setCurrentPage={setCurrentPage} />}
      </div>

      <div ref={scrollRef} className="virtual-scroll" role="region" aria-label="Liste des espèces">
        {/* L9 — niveau 2 entre le h1 de la page et les h3 des cartes ; un div role="heading" et non un h2,
            pour que le test de titres (h1–h4 jamais coupés) ne juge pas la boîte de 1 px de .codex-sr-only. */}
        <div role="heading" aria-level={2} className="codex-sr-only">Liste des espèces</div>
        {pageItems.length === 0 ? null : (
          <VirtualGrid
            pageItems={pageItems}
            columns={columns}
            rowVirtualizer={rowVirtualizer}
            labels={{ taxonGroupLabels, dietLabels, dietIcons }}
          />
        )}
      </div>
    </div>
  );
}

function filterSpecies(species: SpeciesCardData[], state: FilterState, taxonGroupLabels: Record<string, string>): SpeciesCardData[] {
  const needle = state.q.trim().toLowerCase();
  return species.filter((s) => {
    if (state.period !== 'all' && s.periodId !== state.period) return false;
    if (state.diet !== 'all' && s.diet !== state.diet) return false;
    if (state.group !== 'all' && s.taxonGroup !== state.group) return false;
    if (needle) {
      const haystack = `${s.name} ${s.commonName ?? ''} ${taxonGroupLabels[s.taxonGroup] ?? ''}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

// Détecte le nombre de colonnes selon la largeur du conteneur, pour aligner
// la virtualization (rows × columns) sur le grid CSS.
function useColumns(scrollRef: RefObject<HTMLDivElement | null>, offsetRef: RefObject<number>): number {
  const [columns, setColumns] = useState(1);
  useEffect(() => {
    const compute = () => {
      const w = scrollRef.current?.clientWidth ?? window.innerWidth;
      const cols = Math.max(1, Math.floor(w / COLUMN_MIN_WIDTH));
      setColumns(cols);
      // Cache l'offset top du conteneur scroll pour useWindowVirtualizer
      offsetRef.current = scrollRef.current?.getBoundingClientRect().top ?? 0;
      offsetRef.current += window.scrollY;
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [scrollRef, offsetRef]);
  return columns;
}

// L21 — région live polie : rien au chargement, puis la valeur STABILISÉE après un
// changement de recherche ou de filtre (pas une annonce par touche). Le message nomme
// la recherche, et la région est vidée dès la frappe : deux recherches au même nombre
// de résultats sont annoncées chacune (un texte identique ne serait pas relu).
// `filtered` change à chaque changement de `state` (useMemo) : les deux dépendances
// déclenchent l'annonce aux mêmes moments que `filtered` seul.
function useAnnouncement(filtered: readonly unknown[], state: FilterState): string {
  const [announcement, setAnnouncement] = useState('');
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setAnnouncement('');
    const text = announcementFor(filtered.length, state);
    const timer = window.setTimeout(() => setAnnouncement(text), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [filtered, state]);
  return announcement;
}

function isFiltered(s: FilterState): boolean {
  return s.period !== 'all' || s.diet !== 'all' || s.group !== 'all';
}

const filtersSuffix = (s: FilterState) => (isFiltered(s) ? ' avec ces filtres' : '');

/** Message de l'état vide (affiché, et annoncé quand il n'y a aucun résultat). */
function emptyMessageFor(s: FilterState): string {
  const query = s.q.trim();
  if (!query) return 'Aucune espèce ne correspond à ces filtres.';
  return `Aucune espèce ne correspond à «\u202f${query}\u202f»${filtersSuffix(s)}.`;
}

/** Annonce du nombre de résultats : « 3 espèces trouvées pour « rex » avec ces filtres. » */
function announcementFor(n: number, s: FilterState): string {
  if (n === 0) return emptyMessageFor(s);
  const query = s.q.trim();
  const plural = n > 1 ? 's' : '';
  const context = query ? ` pour «\u202f${query}\u202f»${filtersSuffix(s)}` : filtersSuffix(s);
  return `${formatCount(n)} espèce${plural} trouvée${plural}${context}.`;
}

function EmptyState({ message, onReset }: { message: string; onReset: () => void }) {
  return (
    <div className="empty-state">
      <p>{message}</p>
      <button type="button" className="empty-reset" onClick={onReset}>
        Afficher toutes les espèces
      </button>
    </div>
  );
}

function FilterFieldsets({
  state,
  setState,
  taxonGroups,
}: {
  state: FilterState;
  setState: Dispatch<SetStateAction<FilterState>>;
  taxonGroups: Props['taxonGroups'];
}) {
  return (
    <div className="filter-row">
      <fieldset>
        <legend>Période</legend>
        {PERIOD_OPTIONS.map((p) => (
          <label key={p}>
            <input
              type="radio"
              name="period"
              checked={state.period === p}
              onChange={() => setState((s) => ({ ...s, period: p }))}
            />
            <span>{PERIOD_LABELS[p]}</span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Régime</legend>
        {DIET_OPTIONS.map((d) => (
          <label key={d}>
            <input
              type="radio"
              name="diet"
              checked={state.diet === d}
              onChange={() => setState((s) => ({ ...s, diet: d }))}
            />
            <span>{dietOptionLabel(d)}</span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Groupe</legend>
        <select
          value={state.group}
          onChange={(e) => setState((s) => ({ ...s, group: e.target.value }))}
          className="filter-select"
          aria-label="Groupe"
        >
          <option value="all">Tous</option>
          {taxonGroups.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>
      </fieldset>
    </div>
  );
}

function Pagination({
  currentPage,
  totalPages,
  setCurrentPage,
}: {
  currentPage: number;
  totalPages: number;
  setCurrentPage: Dispatch<SetStateAction<number>>;
}) {
  return (
    <nav className="pagination" aria-label="Pagination">
      <button type="button" className="page-btn" disabled={currentPage === 1} onClick={() => setCurrentPage(1)} aria-label="Première page">«</button>
      <button type="button" className="page-btn" disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} aria-label="Page précédente">‹</button>
      <span className="page-indicator">
        Page <strong>{currentPage}</strong> sur <strong>{totalPages}</strong>
      </span>
      <button type="button" className="page-btn" disabled={currentPage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} aria-label="Page suivante">›</button>
      <button type="button" className="page-btn" disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)} aria-label="Dernière page">»</button>
    </nav>
  );
}

function VirtualGrid({
  pageItems,
  columns,
  rowVirtualizer,
  labels,
}: {
  pageItems: SpeciesCardData[];
  columns: number;
  rowVirtualizer: Virtualizer<Window, Element>;
  labels: CardLabels;
}) {
  return (
    <div
      style={{
        height: `${rowVirtualizer.getTotalSize()}px`,
        position: 'relative',
        width: '100%',
      }}
    >
      {rowVirtualizer.getVirtualItems().map((virtualRow) => {
        const rowStart = virtualRow.index * columns;
        const rowItems = pageItems.slice(rowStart, rowStart + columns);
        return (
          <div
            key={virtualRow.key}
            className="virtual-row"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: `${virtualRow.size}px`,
              transform: `translateY(${virtualRow.start - rowVirtualizer.options.scrollMargin}px)`,
              display: 'grid',
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gap: `${ROW_GAP_PX}px`,
            }}
          >
            {rowItems.map((s) => (
              <Card key={s.id} species={s} {...labels} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** « 12 m · 8,8 t », la longueur seule sans masse ; rien sans longueur. */
function sizeLabel(s: SpeciesCardData): string | null {
  if (!s.lengthM) return null;
  const length = `${formatDecimal(s.lengthM)} m`;
  return s.weightKg ? `${length} · ${formatMass(s.weightKg)}` : length;
}

function Card({
  species: s,
  taxonGroupLabels,
  dietLabels,
  dietIcons,
}: CardLabels & { species: SpeciesCardData }) {
  // Nom et couleur de période : periods.ts, source unique (L32).
  const { shortName: periodLabel, accentColor: periodColor } = PERIODS_BY_ID[s.periodId];
  const groupSilhouette = `/silhouettes/group-${s.taxonGroup}.png`;
  const primaryImage = s.lifeRestorationUrl ?? s.imageUrl;
  const isSilhouette = !primaryImage;
  const groupLabel = taxonGroupLabels[s.taxonGroup] ?? s.taxonGroup;
  const lengthHint = s.lengthM ? `, ~${formatDecimal(s.lengthM)} m` : '';
  const sizeText = sizeLabel(s);

  return (
    <a href={`/especes/${s.id}/`} className="species-card tap-bloom group">
      <div className="card-image">
        {primaryImage ? (
          <img
            src={primaryImage}
            alt={`${s.commonName ?? s.name} — ${groupLabel}${lengthHint}`}
            loading="lazy"
            decoding="async"
            width="416"
            height="260"
          />
        ) : (
          <div className="card-image-silhouette">
            <img
              src={groupSilhouette}
              alt={`Silhouette ${groupLabel} (illustration non disponible)`}
              loading="lazy"
              decoding="async"
              width="200"
              height="200"
            />
          </div>
        )}
        <span className="card-period" style={{ ['--p' as never]: periodColor } as React.CSSProperties}>
          {periodLabel}
        </span>
        {isSilhouette && <span className="card-silhouette-tag">silhouette</span>}
      </div>
      <div className="card-body">
        <h3 className="card-title" style={{ ['--word-em' as never]: longestWordEm(s.commonName ?? s.name, LS.card).toFixed(3) } as React.CSSProperties}>{s.commonName ?? s.name}</h3>
        <p className="card-sci">{s.name}</p>
        <div className="card-meta">
          <span title={dietLabels[s.diet]}>{dietIcons[s.diet]} {dietLabels[s.diet]}</span>
          <span className="dot">·</span>
          <span>{groupLabel}</span>
        </div>
        {sizeText ? <p className="card-size">{sizeText}</p> : null}
      </div>
    </a>
  );
}
