# Connaissances du projet

- Astro 7.4.12 référence svgo en production, mais son chargement dépend de `experimental.svgOptimizer`, absent de la configuration du projet. (L59, 2026-12-30)
- Dans cette copie, `frontend/node_modules` pointe vers le dépôt principal encore à cross-spawn 7.0.6. Utiliser `npm ls --prefix frontend --package-lock-only`. (L59, 2026-12-30)
