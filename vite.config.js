import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { resolve } from 'node:path'

// Site multi-pages : chaque page charge uniquement ce dont elle a besoin (EROOM)
const pages = ['index', 'salle', 'fiche', 'visite', 'verifier', 'mentions-legales', 'confidentialite']

export default defineConfig(({ mode }) => ({
  // Mode « reseau » (npm run dev:reseau / preview:reseau) : https sur le réseau local, pour tester la
  // visite entre amis sur deux PC. La connexion P2P a besoin d'une page sécurisée (https ou localhost).
  // Certificat auto-signé, généré en local : le navigateur affiche un avertissement à accepter une fois.
  plugins: mode === 'reseau' ? [basicSsl({ name: 'musee-2046' })] : [],
  build: {
    rollupOptions: {
      input: Object.fromEntries(pages.map(p => [p, resolve(import.meta.dirname, `${p}.html`)]))
    }
  }
}))
