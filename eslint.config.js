import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import prettierConfig from '@vue/eslint-config-prettier'
import { withVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

const restrictImports = (options) => ({ 'no-restricted-imports': ['error', options] })
const NO_PHASER = {
  name: 'phaser',
  message: 'Only src/game/index.ts, scenes/ and systems/ import Phaser: jsdom cannot load it.',
}
const NO_VUE = { name: 'vue', message: 'The game does not know the app around it.' }
const NO_APP = {
  // The game has its own ../types, so only the app's folder of that name counts
  regex:
    '^(\\.\\./)+((components|composables|mock|router|services|utils|views)(/|$)|types/|site(\\.ts)?$)',
  message: NO_VUE.message,
}
const NO_STATIC_GAME = {
  regex: '(^|/)game(/|/index(\\.[jt]s)?|/(scenes|systems)/.+)?$',
  message: 'Load the game with import(), so no other page downloads it.',
}

export default withVueTs(
  { rootDir: import.meta.dirname },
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
    files: ['src/**/*.{ts,vue}'],
    rules: restrictImports({ paths: [NO_PHASER], patterns: [NO_STATIC_GAME] }),
  },
  {
    files: ['src/game/**/*.ts'],
    rules: restrictImports({ paths: [NO_PHASER, NO_VUE], patterns: [NO_APP] }),
  },
  {
    files: ['src/game/index.ts', 'src/game/{scenes,systems}/**/*.ts'],
    rules: restrictImports({ paths: [NO_VUE], patterns: [NO_APP] }),
  },
  {
    // Tests hand mocked methods to expect() and vi.mocked()
    files: ['**/*.test.ts', 'src/__tests__/**'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  prettierConfig
)
