// Analyse statique (L54, D-31 du registre parent) : ESLint + typescript-eslint + sonarjs,
// aux seuils de cadence. L'existant est figé par la base de cadence analyse : seules les
// violations nouvelles échouent. Lancé depuis frontend/ : `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      'frontend/dist/**',
      'frontend/.astro/**',
      'frontend/public/**',
      'frontend/src/data/generated/**',
      'scripts/.cache/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      // Seuils de cadence (D-31).
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
      'max-params': ['error', 5],
      complexity: ['error', 15],
      'sonarjs/cognitive-complexity': ['error', 15],
    },
  },
);
