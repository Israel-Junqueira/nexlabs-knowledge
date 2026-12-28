import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Build em arquivo único: o site roda em qualquer hospedagem estática (ou direto do disco).
// `--mode multiuniverso` é o build de TESTE (Missão 134.1): acrescenta o módulo fictício das fixtures e grava em
// tests/output/dist-multi/. O build publicado (`npm run build`) não passa por aqui.
const testSources = fileURLToPath(new URL('./tests/multiuniverso/sources.ts', import.meta.url))

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  base: './',
  build: {
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
    ...(mode === 'multiuniverso' ? { outDir: 'tests/output/dist-multi', emptyOutDir: true } : {}),
  },
  resolve: mode === 'multiuniverso' ? { alias: [{ find: /^\.\/sources$/, replacement: testSources }] } : {},
}))
