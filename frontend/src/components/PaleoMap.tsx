import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { PERIODS } from '../data/periods';
import { labelColor } from '../data/label-color.mjs';
import { tally } from '../data/map-counts.mjs';
// CSS Leaflet importée par src/pages/carte.astro, pas ici : la CSS d'un
// composant client:only est rattachée à toutes les pages qui ont un îlot
// client:only (accueil et codex la chargeaient pour rien).

type Marker = {
  speciesId: string;
  name: string;
  commonName?: string;
  lat: number;
  lng: number;
  country: string;
  periodId: 'trias' | 'jurassique' | 'cretace';
  imageUrl?: string;
};

// Une seule source : la couleur d'une période est la même sur tout le site.
const PERIOD_COLOR = Object.fromEntries(
  PERIODS.map((p) => [p.id, p.accentColor]),
) as Record<Marker['periodId'], string>;
const PERIOD_NAME = Object.fromEntries(
  PERIODS.map((p) => [p.id, p.name]),
) as Record<Marker['periodId'], string>;

const especes = (n: number) => `${n} espèce${n > 1 ? 's' : ''}`;
// « Crétacé », ou « Crétacé et Jurassique » pour un site de périodes mixtes (majoritaire en tête).
const periodNames = (ids: string[]) => ids.map((p) => PERIOD_NAME[p as Marker['periodId']]).join(' et ');

type SpeciesEntry = { id: string; period: Marker['periodId'] };

// HTML escape helper to safely inject user/data strings into popup HTML.
const escHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function PaleoMap({ markers }: { markers: Marker[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // L52/t1 (invariant 12) : fond de carte indisponible → message sur la carte, jamais un fond
  // noir muet qui ressemble à une carte vide. retry relance le chargement des tuiles.
  const [baseDown, setBaseDown] = useState(false);
  const retry = useRef<() => void>(() => {});

  useEffect(() => {
    if (!ref.current) return;
    let mounted = true;
    let map: L.Map | null = null;
    if (!mounted) return;

    map = L.map(ref.current, {
      center: [10, 10],
      zoom: 2,
      // Zoom 0 (monde de 256 px) laisse de larges bandes vides au-dessus et
      // au-dessous du planisphère dans une carte de 600 px de haut.
      minZoom: 1,
      worldCopyJump: true,
      scrollWheelZoom: true,
      zoomControl: false,
    });
    // Boutons de zoom nommés en français (le nom accessible vient du title, 2.5.3).
    L.control.zoom({ zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map);
    // Cadre initial sur l'ensemble des sites : au téléphone, le cadrage fixe
    // [10, 10] zoom 2 laissait les Amériques et l'Asie hors champ (L10).
    if (markers.length > 0) {
      map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), {
        padding: [12, 12],
        maxZoom: 2,
      });
    }

    // Fond sombre gris-ardoise assorti au Mésozoïque. Esri World Dark Gray Base :
    // gratuit et sans clé, avec l'attribution Esri. CARTO dark_nolabels, utilisé
    // avant, répond la tuile « API KEY REQUIRED » (constaté le 2026-10-05, L24).
    // Ordre des coordonnées Esri : z/y/x.
    const base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      // copyrightText publié par le service (relu le 2026-10-05) ; l'ODbL impose
      // le « © OpenStreetMap contributors » avec son lien.
      attribution:
        'Tiles © Esri, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, and the GIS user community',
      maxZoom: 8,
    }).addTo(map);

    // Suivi du chargement du fond. Une vue dont aucune tuile n'arrive (erreur réseau, serveur
    // bloqué, réponse non image) affiche le message ; la première tuile reçue l'efface. Un
    // serveur qui ne répond jamais (requêtes pendantes) est signalé au bout de 15 s.
    let okTotal = 0;
    let cycleOk = 0;
    let cycleErr = 0;
    base.on('loading', () => { cycleOk = 0; cycleErr = 0; });
    base.on('tileload', () => { okTotal++; cycleOk++; if (mounted) setBaseDown(false); });
    base.on('tileerror', () => { cycleErr++; if (cycleOk === 0 && mounted) setBaseDown(true); });
    // Un cycle sans tuile nouvelle (vue déjà en cache) ne dit rien du serveur : état inchangé.
    base.on('load', () => {
      if (!mounted) return;
      if (cycleOk > 0) setBaseDown(false);
      else if (cycleErr > 0) setBaseDown(true);
    });
    const silence = window.setTimeout(() => { if (okTotal === 0 && mounted) setBaseDown(true); }, 15_000);
    retry.current = () => { setBaseDown(false); base.redraw(); };

    // Regroupe les marqueurs co-localisés sur la même demi-degré pour éviter
    // d'empiler plusieurs popups au même endroit. Les vrais clusters de
    // proximité sont gérés par leaflet.markercluster (npm) qui dégroupe
    // automatiquement quand on zoome.
    const grouped = new Map<string, Marker[]>();
    for (const m of markers) {
      const k = `${m.lat.toFixed(1)},${m.lng.toFixed(1)}`;
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k)!.push(m);
    }

    // markerClusterGroup est ajouté par le plugin leaflet.markercluster
    // (importé via npm — plus de risque CDN/SRI).
    const cluster = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      iconCreateFunction: (c) => {
        // Chiffre et couleur comptent tous deux les espèces distinctes de ses repères
        // (comme les pins et la légende), pas les pins : T. rex, trouvé aux États-Unis et
        // au Canada, compte une fois. Couleur = période majoritaire de ces espèces.
        const entries = c.getAllChildMarkers().flatMap(
          (child) => (child.options as L.MarkerOptions & { evatoSpecies?: SpeciesEntry[] }).evatoSpecies ?? [],
        );
        const { total, dominant } = tally(entries);
        const dom = dominant as Marker['periodId'];
        const color = PERIOD_COLOR[dom];
        // Nom accessible du bouton (4.1.2) : texte masqué, le chiffre seul ne dit rien.
        return L.divIcon({
          html: `<div class="evato-cluster" style="--c:${color}; --fg:${labelColor(color)};"><span aria-hidden="true">${total}</span><span class="evato-sr">Regroupement de ${especes(total)}, surtout du ${PERIOD_NAME[dom]} : Entrée pour zoomer</span></div>`,
          className: 'evato-cluster-wrap',
          iconSize: [40, 40],
        });
      },
    });

    for (const [, group] of grouped) {
      const first = group[0];
      // Un site peut mêler deux périodes : couleur de la majoritaire, nom de toutes.
      const species: SpeciesEntry[] = group.map((g) => ({ id: g.speciesId, period: g.periodId }));
      const { total, dominant, periods } = tally(species);
      const color = PERIOD_COLOR[dominant as Marker['periodId']];
      const size = total > 1 ? 30 : 24;
      const icon = L.divIcon({
        html: `<div class="evato-pin" style="--c:${color}; --fg:${labelColor(color)}; --size:${size}px;">
          ${total > 1 ? `<span class="evato-pin-count" aria-hidden="true">${total}</span>` : '<span class="evato-pin-dot"></span>'}
          <span class="evato-sr">${escHtml(first.country)} : ${total > 1 ? especes(total) : escHtml(first.commonName ?? first.name)}, ${periodNames(periods)}</span>
        </div>`,
        className: 'evato-pin-wrap',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      const marker = L.marker([first.lat, first.lng], {
        icon,
        // Espèces du repère avec leur période, relues par iconCreateFunction.
        evatoSpecies: species,
      } as L.MarkerOptions & { evatoSpecies: SpeciesEntry[] });

      const popupContent = `
        <div class="evato-popup">
          <div class="evato-popup-loc">${escHtml(first.country)}${total > 1 ? ` · ${especes(total)}` : ''}</div>
          ${group.slice(0, 5).map((g) => `
            <a class="evato-popup-link" href="/especes/${encodeURIComponent(g.speciesId)}/">
              ${g.imageUrl ? `<img src="${escHtml(g.imageUrl)}" alt="" width="44" height="44" loading="lazy" decoding="async" />` : '<span class="popup-fallback">𓆗</span>'}
              <span>
                <strong>${escHtml(g.commonName ?? g.name)}</strong>
                <em>${escHtml(g.name)}</em>
              </span>
            </a>
          `).join('')}
          ${group.length > 5 ? `<div class="evato-popup-more">+ ${group.length - 5} autres</div>` : ''}
        </div>`;
      marker.bindPopup(popupContent, { maxWidth: 280 });
      cluster.addLayer(marker);
    }
    map.addLayer(cluster);

    // Le bouton de fermeture de Leaflet s'appelle « Close popup » : en français.
    map.on('popupopen', (e) => {
      e.popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Fermer');
    });
    // Échap ferme la bulle même quand le focus est sur un repère (le gestionnaire
    // clavier de Leaflet n'écoute que si la carte elle-même a reçu le focus), et le
    // focus revient au repère qui l'a ouverte (2.1.1).
    const container = map.getContainer();
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !map) return;
      const popup = (map as L.Map & { _popup?: L.Popup })._popup;
      if (!popup || !map.hasLayer(popup)) return;
      const source = (popup as L.Popup & { _source?: L.Marker })._source;
      map.closePopup();
      (source?.getElement() as HTMLElement | undefined)?.focus();
    };
    container.addEventListener('keydown', onKeydown);

    return () => {
      mounted = false;
      window.clearTimeout(silence);
      container.removeEventListener('keydown', onKeydown);
      map?.remove();
    };
  }, [markers]);

  return (
    <>
      <div className="paleo-map-frame">
        <div
          ref={ref}
          className="paleo-map"
          role="region"
          aria-label="Carte des sites fossiles : Tab passe d'un repère à l'autre, Entrée l'ouvre, flèches pour déplacer, + et − pour zoomer"
        />
        <div className="paleo-map-alert" role="status">
          {baseDown && (
            <div className="paleo-map-alert-box" data-base-down>
              <p>
                <strong>Fond de carte indisponible</strong> : le serveur de tuiles Esri ne répond pas.
                Les sites fossiles restent placés ; la liste des sites, sous la carte, les donne aussi par pays.
              </p>
              <button type="button" onClick={() => retry.current()}>Réessayer</button>
            </div>
          )}
        </div>
      </div>
      <style>{`
        .paleo-map-frame { position: relative; }
        /* Bandeau d'échec du fond (L52/t1), en haut de la carte, à droite des boutons de zoom :
           il laisse voir les repères. Plan d'empilement au-dessus des panes Leaflet (isolées). */
        .paleo-map-alert {
          position: absolute;
          top: 10px;
          left: 64px;
          right: 10px;
          z-index: 1;
          display: flex;
          justify-content: center;
          pointer-events: none;
        }
        .paleo-map-alert-box {
          pointer-events: auto;
          max-width: 34rem;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.4rem 0.8rem;
          padding: 0.6rem 0.8rem;
          background: rgba(13, 10, 6, 0.94);
          border: 1px solid var(--color-evato-amber);
          border-radius: 6px;
          color: var(--color-evato-bone);
          font-size: 0.85rem;
          line-height: 1.45;
          box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.7);
        }
        .paleo-map-alert-box p { margin: 0; flex: 1 1 14rem; }
        .paleo-map-alert-box strong { color: var(--color-evato-amber-bright); }
        .paleo-map-alert-box button {
          min-height: 44px;
          padding: 0 1rem;
          font: inherit;
          font-family: var(--font-display);
          letter-spacing: 0.08em;
          color: #0d0a06;
          background: var(--color-evato-amber);
          border: 0;
          border-radius: 4px;
          cursor: pointer;
        }
        /* Cibles de zoom à 44 px (L52/t3, WCAG 2.5.5 / interface-utilisable) au lieu des 30 px de
           leaflet.css (.leaflet-touch .leaflet-bar a) ; deux boutons, 88 px de haut dans le coin. */
        .paleo-map .leaflet-bar.leaflet-control-zoom a {
          width: 44px;
          height: 44px;
          line-height: 44px;
          font-size: 24px;
        }
        .paleo-map {
          height: 600px;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(212, 165, 94, 0.25);
          background: #0d0a06;
          /* Plan d'empilement propre : les panes (z 200–400) et contrôles
             (z 800–1000) de Leaflet restent enfermés DANS la carte, sous le voile
             (z 40) et le tiroir (z 50) du menu mobile, qui vivent dans le même
             plan .codex-shell (L18). */
          isolation: isolate;
        }
        .leaflet-popup-content-wrapper {
          background: rgba(13, 10, 6, 0.96);
          color: var(--color-evato-bone);
          border: 1px solid rgba(212, 165, 94, 0.35);
          border-radius: 6px;
          box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.7);
        }
        .leaflet-popup-tip { background: rgba(13, 10, 6, 0.96); }
        .leaflet-popup-close-button { color: var(--color-evato-amber) !important; }
        .evato-popup-loc {
          font-family: 'Cinzel', serif;
          font-size: 0.7rem;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          color: var(--color-evato-amber);
          margin-bottom: 0.5rem;
          border-bottom: 1px solid rgba(212, 165, 94, 0.2);
          padding-bottom: 0.4rem;
        }
        .evato-popup-link {
          display: flex;
          gap: 0.6rem;
          align-items: center;
          padding: 0.3rem 0;
          text-decoration: none;
          color: inherit;
          border-bottom: 1px dashed rgba(212, 165, 94, 0.12);
        }
        .evato-popup-link:last-child { border-bottom: 0; }
        .evato-popup-link img,
        .evato-popup-link .popup-fallback {
          width: 44px;
          height: 44px;
          object-fit: cover;
          border-radius: 3px;
          flex-shrink: 0;
          background: #1a120a;
          display: grid;
          place-items: center;
          color: rgba(212, 165, 94, 0.4);
        }
        .evato-popup-link strong {
          display: block;
          font-family: 'Cinzel', serif;
          font-size: 0.85rem;
          color: var(--color-evato-amber-bright);
        }
        .evato-popup-link em {
          display: block;
          font-style: italic;
          font-size: 0.78rem;
          color: var(--color-evato-bone-muted);
        }
        .evato-popup-more {
          font-size: 0.75rem;
          color: var(--color-evato-bone-muted);
          padding-top: 0.4rem;
        }
        .leaflet-control-attribution {
          background: rgba(13, 10, 6, 0.65) !important;
          color: var(--color-evato-bone-muted) !important;
          font-size: 0.6875rem; /* L52 : 12 px minimum */
        }
        /* L52 : soulignés — l'ambre seul ne les distingue pas du texte voisin (1,04:1, WCAG 1.4.1). */
        .leaflet-control-attribution a { color: var(--color-evato-amber) !important; text-decoration: underline !important; }

        .evato-sr {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
        }

        /* ── Pins divIcon colorés par période ──────────────────────── */
        .evato-pin-wrap { background: transparent !important; border: 0 !important; }
        .evato-pin {
          width: var(--size);
          height: var(--size);
          border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, color-mix(in srgb, var(--c) 92%, white 8%), var(--c) 75%);
          border: 2px solid color-mix(in srgb, var(--c) 50%, #0d0a06);
          box-shadow:
            0 0 0 2px rgba(13, 10, 6, 0.85),
            0 0 12px color-mix(in srgb, var(--c) 60%, transparent);
          display: grid;
          place-items: center;
          color: #0d0a06;
          font-family: 'Cinzel', serif;
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          transition: transform 180ms ease, box-shadow 180ms ease;
        }
        .evato-pin:hover {
          transform: scale(1.18);
          box-shadow:
            0 0 0 2px rgba(13, 10, 6, 0.85),
            0 0 22px color-mix(in srgb, var(--c) 80%, transparent);
        }
        .evato-pin-count {
          color: var(--fg);
          font-weight: 800;
        }
        .evato-pin-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: rgba(13, 10, 6, 0.85);
        }

        /* ── Clusters (leaflet.markercluster) ──────────────────────── */
        .evato-cluster-wrap { background: transparent !important; border: 0 !important; }
        .evato-cluster {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background:
            radial-gradient(circle at 30% 30%, color-mix(in srgb, var(--c) 95%, white 5%), var(--c) 70%);
          border: 2px solid color-mix(in srgb, var(--c) 60%, #0d0a06);
          box-shadow:
            0 0 0 3px rgba(13, 10, 6, 0.55),
            0 0 18px color-mix(in srgb, var(--c) 65%, transparent);
          display: grid;
          place-items: center;
          color: var(--fg);
          font-family: 'Cinzel', serif;
          font-weight: 800;
          font-size: 0.85rem;
          letter-spacing: 0.04em;
          transition: transform 180ms ease;
        }
        .evato-cluster:hover { transform: scale(1.08); }
        /* Override par défaut du plugin (.marker-cluster-small / -medium / -large
           qui appliquent un fond bleu standard). */
        .marker-cluster { background: transparent !important; }
        .marker-cluster div { background: transparent !important; }
      `}</style>
    </>
  );
}
