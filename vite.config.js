import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Site multi-pages : chaque page charge uniquement ce dont elle a besoin (EROOM)
const pages = ['index', 'salle', 'fiche', 'visite', 'verifier', 'mentions-legales', 'confidentialite']

export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries(pages.map(p => [p, resolve(import.meta.dirname, `${p}.html`)]))
    }
  }
})
