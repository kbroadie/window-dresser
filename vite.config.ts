import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** Files that never change once made are kept after their first use, so a house still shows its free textures and models offline. */
const keep = (cacheName: string, urlPattern: RegExp, maxEntries: number) => ({
  urlPattern, handler: 'CacheFirst' as const, options: { cacheName, cacheableResponse: { statuses: [200] }, expiration: { maxEntries, maxAgeSeconds: 180 * 86400, purgeOnQuotaError: true } },
});

// Relative base, so the same build works at any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['library/**'],
        runtimeCaching: [
          { urlPattern: /\/library\/index\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'library-list' } },
          keep('library', /\/library\/.+\.(glb|webp)$/, 400),
          keep('library-files', /^https:\/\/(dl\.polyhaven\.org\/file\/ph-assets|api\.polyhaven\.com\/files|f003\.backblazeb2\.com\/file\/ambientCG-Web|cdn\.3dassets\.dev\/assets)\/(?!.+\/thumb\.webp)/, 300),
        ],
      },
      manifest: {
        name: 'Window Dresser',
        short_name: 'Window Dresser',
        description: 'Walk through your house in 3D, and try finishes, fixtures and furniture at their real size.',
        display: 'standalone',
        start_url: './',
        scope: './',
        theme_color: 'hsl(168, 42%, 17%)',
        background_color: 'hsl(150, 10%, 93%)',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});