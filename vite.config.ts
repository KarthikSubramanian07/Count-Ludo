/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { countLudoSite } from './src/site/plugin.ts';

// Count Ludo ships as a fully static site: zero backend, zero runtime deps.
// The PWA plugin gives us installability + offline once the assets are cached.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // The whole game is small enough to want a single legible bundle.
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
  plugins: [
    countLudoSite(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'robots.txt'],
      manifest: {
        name: 'Count Ludo',
        short_name: 'Count Ludo',
        description: 'Play Ludo online free. No ads, no downloads, no signup.',
        theme_color: '#fdfcfb',
        background_color: '#fdfcfb',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['404.html', 'og-image.*'],
        // Only the game itself falls back to the cached shell offline. The
        // information pages are precached under their own URLs, and unknown
        // paths must reach the network so they get a real 404.
        navigateFallbackAllowlist: [/^\/(?:\?.*)?$/],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/site/**/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
