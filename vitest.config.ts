import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // GitHub has no .env, so a test that needs one must fail here too
  envDir: false,
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['{src,scripts}/**/*.{test,spec}.{js,ts}'],
    // A busy machine runs the longest ones past the usual five seconds
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'src/__tests__/setup.ts', '**/*.d.ts'],
    },
  },
})
