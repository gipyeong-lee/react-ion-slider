import { copyFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The classic transform keeps the package free of react/jsx-runtime, which React 16.8 lacks.
  oxc: { jsx: { runtime: 'classic' } },
  build: {
    target: 'es2020',
    minify: false,
    sourcemap: true,
    lib: {
      entry: 'src/index.ts',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
    },
    rolldownOptions: {
      external: ['react'],
      output: { exports: 'named', banner: "'use client';" },
    },
  },
  plugins: [
    {
      name: 'copy-styles',
      closeBundle: () => copyFileSync('src/styles.css', 'dist/styles.css'),
    },
  ],
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    coverage: { include: ['src/**'], exclude: ['src/index.ts', 'src/types.ts', 'src/styles.css'] },
  },
})
