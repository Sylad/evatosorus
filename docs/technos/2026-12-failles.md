# Failles npm — relevé du 30 décembre 2026 (L59)

Relevé : `npm audit` = 9 vulnérabilités (1 critical, 2 high, 6 moderate) ; Dependabot = 3 hautes
(d'après le plan : les alertes elles-mêmes n'ont pas été lues, `gh` est absent de la machine).
Après : **6 (0 critical, 2 high, 4 moderate)**, une seule chaîne, `astro → svgo`, justifiée ci-dessous.

## Corrigé (outillage de développement seulement)

| Paquet | Avant | Après | Tiré par | Gravité |
|---|---|---|---|---|
| cross-spawn | 7.0.6 | 7.1.2 | eslint | critical + 2 high (injection de commande, Windows) |
| minimatch | 10.2.6 et 11.0.9 | 11.0.31 | eslint-plugin-sonarjs, typescript-eslint | moderate |
| eslint-plugin-sonarjs | 4.2.2 | 4.2.3 | direct (plancher `^4.2.3`) | moderate, hérité de minimatch |

`npm audit fix` sans `--force` s'arrête en ERESOLVE : il veut `@astrojs/mdx` 8.2.1, qui exige
astro ≥ 7.5.0, alors qu'astro est épinglé en 7.4.12. Commande jouée à la place, dans les plages déjà déclarées :
`npm update cross-spawn minimatch eslint-plugin-sonarjs --package-lock-only`, puis `npm ci`.

## Justifié : domutils et css-select (high), css-what, svgo, astro, @astrojs/mdx (moderate, par héritage)

Dépendances de production au sens de npm, mais **jamais chargées par notre build** :

- seul `astro/dist/assets/svg/svgo.js` importe svgo, à la demande, quand `experimental.svgOptimizer`
  est réglé ; `frontend/astro.config.mjs` ne le règle pas ;
- vérifié : `astro build` passe avec `node_modules/svgo` retiré (1536 pages) ;
- le site est statique : aucun de ces paquets n'est servi au visiteur, aucun ne lit une entrée extérieure.

`scripts/failles-npm.test.mjs` échoue si svgo est activé, ou si le lockfile redescend sous les versions corrigées.

## Montées majeures, non faites

- **domutils 3 → 4.1.x, css-what 7 → 8.1.x, css-select 6 → 7** : seules versions corrigées. svgo 4.1.0, la
  dernière publiée, demande `css-select ^6` et `css-what ^7` ; les forcer par `overrides` ferait tourner svgo
  sur des majeures qu'il ne déclare pas. À reprendre quand svgo publiera une version qui les accepte.
- `npm audit fix --force` propose **astro 5.15.9**, un retour de deux majeures en arrière : à ne pas lancer.
- Astro 7.5.5 (mineure) garde `svgo ^4.1.0` et ne ferme donc aucun de ces avis : laissée au lot mensuel.
