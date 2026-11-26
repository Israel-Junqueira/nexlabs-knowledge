import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Build em arquivo único: o site roda em qualquer hospedagem estática (ou direto do disco).
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  base: './',
  build: { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
})
