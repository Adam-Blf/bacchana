/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt' et non 'autoUpdate', et `injectRegister: null` : l'enregistrement
      // se fait dans src/lib/miseAJour.ts. Motif ecrit la-bas - 'autoUpdate'
      // recharge la page des que le nouveau service worker prend la main, ce qui
      // sur un jeu de soiree coupe une manche devant six personnes. On cherche
      // souvent, on applique quand personne ne joue.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Bacchana',
        short_name: 'Bacchana',
        // Le document HTML declare `lang="fr"`, le manifeste declarait
        // l'anglais par defaut. C'est le manifeste que lisent les magasins
        // d'applications et les synthetiseurs vocaux une fois l'application
        // installee sur l'ecran d'accueil : une application entierement
        // francaise s'y annoncait en anglais.
        lang: 'fr',
        dir: 'ltr',
        description: 'Bacchana - Les meilleurs jeux de soirée, réunis dans une seule app',
        // theme_color colore le chrome OS (barre de statut Android, carte du
        // multitâche) une fois l'app lancée : doit matcher l'interface réelle
        // (crème), pas le logo. background_color peint le splash Android au
        // premier lancement, DERRIÈRE l'icône : reste pourpre pour se fondre
        // avec le fond plein-pourpre de icon.svg (couture invisible). Les deux
        // valeurs divergent volontairement - voir CHANGELOG 0.37.0.
        theme_color: '#fff9f0',
        background_color: '#5B2C87',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'pwa-48x48.png', sizes: '48x48', type: 'image/png' },
          { src: 'pwa-72x72.png', sizes: '72x72', type: 'image/png' },
          { src: 'pwa-96x96.png', sizes: '96x96', type: 'image/png' },
          { src: 'pwa-144x144.png', sizes: '144x144', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-256x256.png', sizes: '256x256', type: 'image/png' },
          { src: 'pwa-384x384.png', sizes: '384x384', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          // Padded variants (glyph at ~66% of the canvas) so Android's circle
          // mask never crops the logo.
          { src: 'pwa-192x192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'pwa-512x512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // `clientsClaim` : sans lui, le nouveau service worker s'active mais
        // n'adopte pas les onglets deja ouverts, et la page rechargee peut
        // repartir servie par l'ancien. Avec, il prend la main immediatement,
        // ce qui est exactement ce qu'on veut puisque c'est NOUS qui decidons
        // du moment - entre deux parties, jamais au milieu d'une.
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        // Facturation et analytics sont charges a la demande : les precacher imposait
        // 1 Mo de telechargement a tout visiteur, y compris celui qui refuse les
        // cookies et n'ouvre jamais le paywall.
        globIgnores: ['**/vendor-billing-*.js', '**/vendor-analytics-*.js', '**/vendor-monitoring-*.js'],
        // Fonts are self-hosted (no-CDN rule) - precache covers them via globPatterns.
        runtimeCaching: [],
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
  base: '/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
    cssCodeSplit: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            // Les trois SDK charges a la demande, AVEC leurs dependances. Ne nommer
            // que `posthog-js` laissait `@posthog/*` et tout `@sentry/*` tomber dans
            // le fourre-tout `vendor`, importe par l'entree : 1 060 Ko telecharges
            // avant le premier ecran en production, contre 584 en local ou les cles
            // sont absentes et ou Sentry disparait du build. Voir check_entree.mjs.
            if (/node_modules\/@?posthog/.test(id)) return 'vendor-analytics'
            if (/node_modules\/@sentry/.test(id)) return 'vendor-monitoring'
            if (id.includes('@revenuecat')) return 'vendor-billing'
            if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'vendor-motion'
            if (id.includes('zustand')) return 'vendor-state'
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor'
            // Le reste va ou il sert : pas de fourre-tout, une dependance d'un seul
            // ecran voyage avec cet ecran.
          }
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
