# Evatosorus — guide Claude Code

5ème site Sylad, **suite naturelle d'Eywa** (Avatar pour Eva). Codex paléontologique premium, ton documentaire BBC, ~1500 espèces auto-importées de PaleoBioDB. Build statique Cloudflare Pages, **pas de NAS**.

## Architecture

| | |
|---|---|
| Stack | Astro 7 + R3F + GSAP + Tailwind 4 (reproduit pattern Eywa) |
| Backend | **AUCUN** — build statique pur, données figées au build |
| Déploiement | Cloudflare Pages (https://evatosorus.pages.dev). Build : `cd frontend && npm install && npm run build`, output `frontend/dist`, NODE_VERSION=22 (Astro 7 exige Node ≥ 22.23.4) |
| Pages | 1536 pages au build du 2026-11-22 (dont 1513 espèces, 7 films, 4 périodes, plus accueil, codex, carte, découvertes, nouveautés, plan, about…). Dist ~27 MB |

## Public + ton

- **Destinataire symbolique** : Eva (nièce, 18 ans). Dédicace dans le About comme Eywa.
- **Ton** : documentaire BBC sérieux mais accessible, ado/adulte passionné. Pas vulgarisation enfantine, pas jargon académique.
- Mot-valise du nom : Eva + saurus. Échos d'Eywa (cadeau pour Eva), mais identité visuelle distincte (cf section suivante).

## openart.ai PAS ChatGPT — important

**Crédits IA pour Evatosorus** :

- ✅ **Claude Code** (code).
- ✅ **openart.ai** (image hero T-Rex + 3 vidéos MP4 boucle).
- ❌ **PAS de ChatGPT.** Confirmé 2026-05-06 : *"je n'ai pas utilisé chatgpt pour ce site"*.

À mentionner dans About / README : "humain + Claude Code + openart.ai". Ne pas copier-coller le crédit warhammer/finance/OL (qui mentionne ChatGPT).

## Identité visuelle distincte d'Eywa

❌ **Ne PAS dupliquer le pattern UX Avatar verbatim.** Evatosorus doit avoir son identité :

- **Eywa** = cyan / bioluminescent / océan / forêt
- **Evatosorus** = ambre / sable / terre / fossile

Mêmes briques techniques (Astro + R3F + GSAP + Tailwind), palettes opposées.

## Source de vérité curée : species.seed.ts

`frontend/src/data/species.seed.ts` est la **source de vérité** des espèces (curée à la main depuis PaleoBioDB API). **Ne jamais l'écraser sans raison** — toute regen automatique doit préserver les espèces déjà curées (merge, pas overwrite).

Avant de modifier le seed, `git -C ~/projects/developpeur/evatosorus log --oneline -5 frontend/src/data/species.seed.ts` pour voir ce qui a été curé.

## Sources de données

- **PaleoBioDB API** (https://paleobiodb.org/data1.2/) — gratuit, taxonomie + occurrences fossiles + datations. Source principale.
- **Wikimedia Commons** — paleo-art **domaine public** (≥ 1923) + illustrations historiques. **Toujours vérifier la licence** avant inclusion.
- **Wikipedia FR/EN** — descriptions narratives.
- **GBIF Occurrence API** — pour la carte des fossiles trouvés.

## Anti-patterns

- ❌ Importer 1500 espèces **sans paleo-art** → fiches creuses. Toujours fallback `"Pas d'illustration disponible"` propre + placeholder design (silhouette stylisée).
- ❌ Ajouter NestJS backend si évitable — build statique strict pour Cloudflare Pages.
- ❌ Dupliquer l'UX Eywa (cf section identité).

## Hero MP4 — cap Cloudflare 25 MB/file

- 3 vidéos MP4 hero générées openart.ai : `hero-trex-1.mp4` (landing), `hero-trex-2.mp4` (films hero), `hero-trex-3.mp4` (about). 40 MB total, **chaque fichier sous 25 MB** (cap Cloudflare Pages par fichier).
- Si un MP4 dépasse, ré-encoder via skill `optimize-mp4-web` (ffmpeg H.264 web-optimisé, réduction 80-95% sans perte visuelle perceptible).
- Toujours fournir un **poster fallback** (`hero-trex.jpg`) — utilisé pour les og-image / favicons (cropés au PIL).

## Versions épinglées

`frontend/package.json` : `"astro": "7.4.12"` épinglé et override `"vite": "8.3.8"` (la version qu'astro 7 résout ; l'épinglage datait du crash tailwind+rolldown sur tsconfigPaths en vite 7, absent en vite 8). **Ne pas bumper aveuglément** — vérifier que le combo build encore avant. Astro 7 refuse de démarrer sous Node < 22.23.4 (`engines` et `.nvmrc` suivent).

`playwright-core` est épinglé sur la version dont le Chromium est installé dans `~/.cache/ms-playwright` (1.65.1 → chromium 1255) : sinon les tests e2e de `npm run test:scripts` passent en skip sans échouer (vécu jusqu'au 2026-11-17 : 99 tests sur 194 sautés avec 1.63.0). Mises à jour mensuelles : `docs/technos/`.

## Veille du contenu (L29)

Revue **trimestrielle** des découvertes, études, films et documentaires : source unique
`frontend/src/data/veille.mjs` (découvertes, corrections de fiches datées et sourcées, date de la
dernière revue affichée sur `/decouvertes/` et en bas de la barre latérale), méthode et points à
vérifier dans `docs/veille/README.md`. **Aucune image** n'entre par la veille sans validation de
Sylvain : les candidates vont dans `docs/veille/images-a-valider.md`. `scripts/veille.test.mjs`
refuse un fait sans source https datée.

## Sections livrées (V1, 2026-05-06)

- **Codex** — filtres React-driven sur 1500 cards SSR.
- **Voyage temporel** — 4 périodes (Trias / Jurassique / Crétacé / + transition K-Pg) avec 3 périodes détaillées.
- **Carte** — Leaflet + Esri World Dark Gray Base (+ OSM), occurrences fossiles GBIF.
- **Films Jurassic Park** — 7 films + détails + cross-link espèces.
- **About** — dédicace Eva.

## Repo

GitHub public : https://github.com/Sylad/evatosorus. Cloudflare Pages branché en intégration Git (build à chaque push sur main, constaté le 2026-10-01) ; livraison par `cadence deliver`.

## Plan, sessions et revue UX (cadence)

Le reste à faire vit dans `.cadence/raf.yaml`, tenu par `raf`
([cadence](https://github.com/Sylad/cadence)) : chaque commit cite son lot dans le
message (`fix(L4): …`, `L2/t1`), `raf now` dit la suite, `raf check` repère les
écarts. Début et fin de session : skills `/cadence:session-start` et
`/cadence:session-close`.

**Revue UX obligatoire** (règle de Sylvain du 2026-09-28, tous les projets perso) : toute nouvelle
page ou modification d'écran est un lot `--visible`, revu par l'agent `cadence:ux-reviewer` (captures
1440 et 390 px, écarts fondés sur une règle nommée ou une mesure) avant `raf done`. Le verdict
s'enregistre avec `raf ux <lot> "…"`, sinon `raf done` refuse. Les lots « Revue UX — … » planifient
la revue de chaque écran existant ; les écarts trouvés deviennent des sous-tâches du lot.

**Nouveautés** (page `/nouveautes/`, L13) : les entrées vivent dans `docs/nouveautes/*.md` (captures
dans `docs/nouveautes/captures/`). Après tout ajout ou modification d'une entrée, lancer
`cd frontend && npm run news` (= `cadence news build` vers `frontend/public/nouveautes-data/`) et
**commiter le résultat** : Cloudflare Pages construit sans cadence, la page lit ce JSON au build.
`npm run test:scripts` échoue si le JSON versionné n'est plus à jour.

Chaque capture se déclare **avec son texte alternatif** (WCAG 1.1.1, L26) dans l'en-tête de l'entrée :

```yaml
captures: [{ file: captures/L28-plan-de-travail-telephone.png, alt: "La page Plan de travail sur téléphone : titre « Ce qui se prépare », puis la section En cours avec deux travaux" }]
```

L'`alt` décrit ce que montre l'image, écrit en la regardant : **au moins 30 caractères**, différent
du titre de l'entrée et des autres captures, et il ne commence pas par « capture », « image » ou
« screenshot ». Il sert aussi de légende dans la visionneuse. L'ancienne forme `captures: [captures/x.png]`
ne suffit plus : **le build échoue** sur une capture sans `alt` (`nouveautes.astro`), et
`npm run test:scripts` sur un `alt` trop court, égal au titre ou commençant par « capture ».
