import { globalIgnores } from 'eslint/config';
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript';
import pluginVue from 'eslint-plugin-vue';
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility';
import pluginPlaywright from 'eslint-plugin-playwright';
import pluginVitest from '@vitest/eslint-plugin';
import skipFormatting from 'eslint-config-prettier/flat';

export default defineConfigWithVueTs(
  { name: 'app/files-to-lint', files: ['**/*.{vue,ts,mts,tsx}'] },
  globalIgnores(['**/dist/**', '**/coverage/**', 'playwright-report/**', 'test-results/**']),

  ...pluginVue.configs['flat/recommended'],
  // Reglas de accesibilidad en las plantillas (etiquetas, roles, alt…).
  ...pluginVueA11y.configs['flat/recommended'],
  vueTsConfigs.recommendedTypeChecked,
  {
    name: 'app/rules',
    rules: {
      // Una promesa sin await pierde errores y produce bugs intermitentes.
      '@typescript-eslint/no-floating-promises': 'error',
      // XSS: Vue escapa lo que interpola; v-html se salta esa protección.
      'vue/no-v-html': 'error',
      'vue/multi-word-component-names': 'off',
      // La etiqueta puede asociarse por id (for/id) o anidando el input.
      'vuejs-accessibility/label-has-for': ['error', { required: { some: ['nesting', 'id'] } }],
    },
  },
  { name: 'app/config-files', files: ['*.config.ts'], extends: [vueTsConfigs.disableTypeChecked] },
  { ...pluginPlaywright.configs['flat/recommended'], files: ['e2e/**/*.ts'] },
  { ...pluginVitest.configs.recommended, files: ['src/**/*.spec.ts', 'src/testing/**/*.ts'] },
  // `const { emitted } = render(...)` es el patrón de Testing Library.
  { files: ['src/**/*.spec.ts'], rules: { '@typescript-eslint/unbound-method': 'off' } },
  skipFormatting,
);
