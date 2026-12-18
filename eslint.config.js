import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import prettierConfig from '@vue/eslint-config-prettier'
import { withVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

export default withVueTs(
  { rootDir: import.meta.dirname, scriptLangs: ['ts', 'js'] },
  {
    ignores: ['**/dist/**', '**/coverage/**'],
  },
  js.configs.recommended,
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommendedTypeChecked,
  {
    files: ['**/*.ts', '**/*.vue'],
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  {
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/no-v-html': 'error',
      // A typed optional prop is undefined when not passed
      'vue/require-default-prop': 'off',
    },
  },
  {
    // The TypeScript preset leaves these checks to vue-tsc, which skips JavaScript SFCs
    files: [
      'src/components/home/*.vue',
      'src/errors/*.vue',
      'src/views/{Contact,Home,MiniatureProject,MiniatureTheme,Miniatures,ProjectDetail,Projects}.vue',
    ],
    rules: js.configs.recommended.rules,
  },
  {
    // Tests hand mocked methods to expect() and vi.mocked()
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettierConfig
)
