# Failles npm — relevé du 30 décembre 2026 (L59)

Relevé : `npm audit` = 9 vulnérabilités (1 critical, 2 high, 6 moderate) ; Dependabot = 3 alertes hautes,
rapprochées une par une ci-dessous.
Après : **6 (0 critical, 2 high, 4 moderate)**, une seule chaîne, `astro → svgo`, justifiée plus bas.
Mise à jour du 31 décembre 2026 : `domutils` est imposé en 4.1.2 (`overrides` de `frontend/package.json`), ce qui ferme ses deux avis
hauts : `npm audit` = **5 (0 critical, 0 high, 5 moderate)** ; le site construit est identique avant et après.
Cet `overrides` sort de la plage de `css-select` 6 (`domutils ^3.2.2`) : domutils 4 n'exporte plus `isTag` ni `hasChildren`, et un appel
à css-select sans `adapter` lève `TypeError: adapter.isTag is not a function`. Sans effet ici : seul svgo l'appelle, avec son propre
adaptateur (`svgo/lib/xast.js`). À relire si un autre paquet se met à dépendre de css-select.
Le tableau des alertes est à jour du 31 décembre ; les autres paragraphes décrivent l'état du 30.

## Alertes Dependabot hautes

| Alerte | Paquet | Avis | Corrigée en | Verrouillé | État au lockfile |
|---|---|---|---|---|---|
| #10 | domutils | GHSA-67qx-9g9r-35qr | 4.1.0 | 4.1.2 | corrigée |
| #5 | cross-spawn | GHSA-w3gc-668g-rf8f | 7.1.1 | 7.1.2 | corrigée |
| #3 | cross-spawn | GHSA-m6qr-m48x-3xhh | 7.1.0 | 7.1.2 | corrigée |

Source : alertes lues le 30-12 par la revue du lot, avec `gh api repos/Sylad/evatosorus/dependabot/alerts`
filtré sur la gravité `high`. Cette revue est hors du dépôt, au registre du lead
(`.cadence/revues/evatosorus-L59.md` du dossier parent des projets). Le poste du run n'a pas `gh` : les alertes
n'y ont pas été relues, et leur état côté GitHub (ouverte, fermée) n'est pas connu ici. La dernière colonne
dit donc l'état du lockfile, pas celui de Dependabot.

Rapproché de `npm audit --json` : GHSA-67qx-9g9r-35qr y figure encore (domutils `>=2.8.0 <=4.0.2`) ; les deux
avis de cross-spawn y figuraient avant le lot (`>=7.0.0 <7.1.1` et `>=7.0.4 <7.1.0`, lockfile de d3807eba) et n'y
figurent plus. La colonne « Verrouillé » vient de `frontend/package-lock.json` : depuis `frontend/`,
`npm ls --package-lock-only domutils cross-spawn`.
« Justifiée » renvoie à la section « Justifié : la chaîne astro → svgo ». `npm audit` compte un second avis high
sur domutils, GHSA-42h4-gpjh-8xhf (même version corrigée, même justification) ; sa gravité côté Dependabot n'est pas connue ici.
`scripts/failles-npm.test.mjs` recalcule les deux dernières colonnes depuis le lockfile et échoue si ce tableau s'en écarte.

## Corrigé (outillage de développement seulement)

| Paquet | Avant | Après | Tiré par | Gravité |
|---|---|---|---|---|
| cross-spawn | 7.0.6 | 7.1.2 | eslint | critical + 2 high (injection de commande, Windows) |
| minimatch | 10.2.6 et 11.0.9 | 11.0.31 | eslint-plugin-sonarjs, typescript-eslint | moderate |
| eslint-plugin-sonarjs | 4.2.2 | 4.2.3 | direct (plancher `^4.2.3`) | moderate, hérité de minimatch |

`npm audit fix` sans `--force` s'arrête en ERESOLVE : il veut `@astrojs/mdx` 8.2.1, qui exige
astro ≥ 7.5.0, alors qu'astro est épinglé en 7.4.12. Joué à la place, depuis `frontend/` :

1. plancher `eslint-plugin-sonarjs` relevé à `^4.2.3` dans `package.json` ;
2. `npm update cross-spawn minimatch eslint-plugin-sonarjs --package-lock-only` ;
3. `npm ci`.

Effet sur `cadence analyse` : ESLint passe de 108 à 99 violations sans changement du code du site. Les 9 en moins
sont les `sonarjs/pseudo-random` de `DustField.tsx`, que la version 4.2.3 ne signale plus. La base
`.cadence/analyse/eslint.json` reste à 108 : la figer (`--ecrire`) revient au lead.

## Justifié : la chaîne astro → svgo

- **Avis propres** : domutils (6, dont 2 high) et css-what (3, moderate).
- **Par héritage** : css-select (high, de domutils et css-what), puis svgo, astro et @astrojs/mdx (moderate).

Dépendances de production au sens de npm, mais **jamais chargées par notre build** :

- seul `astro/dist/assets/svg/svgo.js` importe svgo, à la demande, quand `experimental.svgOptimizer`
  est réglé ; `frontend/astro.config.mjs` ne le règle pas ;
- vérifié : `astro build` passe avec `node_modules/svgo` retiré (1536 pages) ;
- le site est statique : aucun de ces paquets n'est servi au visiteur, aucun ne lit une entrée extérieure.

`scripts/failles-npm.test.mjs` échoue si svgo est activé, ou si le lockfile redescend sous les versions corrigées.

## Montées majeures, non faites

- **domutils 3 → 4.1.x, css-what 7 → 8.1.x, css-select 6 → 7** : seules versions corrigées. svgo 4.1.0, la
  dernière publiée, demande `css-select ^6` et `css-what ^7` ; les forcer par `overrides` ferait tourner svgo
  sur des majeures qu'il ne déclare pas. Fait le 31 décembre pour domutils seul (voir en tête) ; css-what et css-select à reprendre quand svgo publiera une version qui les accepte.
- `npm audit fix --force` propose **astro 5.15.9**, un retour de deux majeures en arrière : à ne pas lancer.
- Astro 7.5.5 (mineure) garde `svgo ^4.1.0` et ne ferme donc aucun de ces avis : laissée au lot mensuel.
