import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const mobileRoot = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = fileURLToPath(new URL('..', import.meta.url))

// Mobile PWA entry, served at https://www.wukongquant.top/m/.
// Built by the root `npm run build` into dist/m so the existing nginx image
// (which serves dist/ as /) ships it with zero infrastructure changes.
export default defineConfig({
  root: mobileRoot,
  base: '/m/',
  plugins: [vue()],
  build: {
    outDir: fileURLToPath(new URL('../dist/m', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: fileURLToPath(new URL('./index.html', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5174,
    fs: {
      // Reuse shared helpers from the desktop app (e.g. src/utils/assistantSse.js).
      allow: [repoRoot],
    },
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
