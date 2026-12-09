import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Relative base, so the same build works at any GitHub Pages path.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        // Libraries change far less often than the app, so each is a file of its own that stays cached across updates.
        manualChunks: (id) => (/node_modules\/three\/(build|src)\//.test(id) ? 'three' : /node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'react' : /node_modules\/(zod|@dnd-kit|papaparse)\//.test(id) ? 'libs' : undefined),
      },
    },
    // three.js alone is bigger than the default warning size.
    chunkSizeWarningLimit: 800,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['surfaces/**'],
        // The pictures of the house's own surfaces are kept after their first use, so it still shows them offline.
        runtimeCaching: [{
          urlPattern: /\/surfaces\/.+\.webp$/, handler: 'CacheFirst',
          options: { cacheName: 'surfaces', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 60, maxAgeSeconds: 180 * 86400, purgeOnQuotaError: true } },
        }],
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