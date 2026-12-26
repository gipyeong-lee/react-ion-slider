import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: here('.'),
  // GitHub Pages serves the demo from /react-ion-slider/.
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      'react-ion-slider/styles.css': here('../src/styles.css'),
      'react-ion-slider': here('../src/index.ts'),
    },
  },
})
