import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const isHmrDisabled = process.env.DISABLE_HMR === 'true';
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'favicon-32x32.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'assets/dz-header-logo.webp',
        ],
        manifest: {
          id: '/',
          name: 'DZ PRO SPORT',
          short_name: 'DZ PRO SPORT',
          description: 'التطبيق الرياضي الجزائري الشامل لمتابعة الأخبار، نتائج المباريات، جداول الترتيب، الكؤوس، والرياضات الفردية.',
          dir: 'rtl',
          lang: 'ar',
          orientation: 'portrait-primary',
          categories: ['sports', 'news'],
          theme_color: '#153623',
          background_color: '#072B1C',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          start_url: '/',
          scope: '/',
          shortcuts: [
            {
              name: 'المباريات المباشرة',
              short_name: 'المباريات',
              url: '/?tab=matches',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'جداول الترتيب',
              short_name: 'الترتيب',
              url: '/?tab=standings',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'المفضلة',
              short_name: 'المفضلة',
              url: '/?tab=favorites',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/icons/store-icon-1024x1024.png',
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          globIgnores: [
            '**/assets/aistudio/**',
            '**/assets/dz-header-logo.png',
            '**/icons/store-icon-*.png',
            '**/icons/og-share-*.png',
            '**/Admin*.js',
            '**/SavedClubsVaultModal*.js',
            '**/StandingsImageDesignerModal*.js',
            '**/MatchesImageDesignerModal*.js',
            '**/ShareCardModal*.js',
            '**/UnifiedProviderSyncPanel*.js',
            '**/OddsApiSyncPanel*.js',
            '**/Lirf*.js',
            '**/FootballDataSyncPanel*.js',
            '**/ManualStandingsEditorModal*.js',
            '**/catalog-data-*.js',
            '**/*.map',
          ],
          navigateFallbackDenylist: [/^\/api\//, /^\/__/],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({url, request}) =>
                request.method === 'GET' &&
                url.pathname.startsWith('/assets/') &&
                /\.(?:js|css)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'dzsport-chunks-v1',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({url, request}) =>
                request.method === 'GET' &&
                (url.pathname.startsWith('/api/providers/status') ||
                  url.pathname.startsWith('/api/auth/telegram/config') ||
                  url.pathname.startsWith('/api/espn/')),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'dzsport-api-swr-v2',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 2,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({url, request}) =>
                request.method === 'GET' &&
                (url.pathname.startsWith('/assets/') ||
                  url.pathname.startsWith('/api/proxy-image')),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'dzsport-media-swr-v1',
                expiration: {
                  maxEntries: 140,
                  maxAgeSeconds: 60 * 60 * 24 * 21,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|webp|svg|gif)(?:\?.*)?$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'dzsport-remote-logos-swr-v1',
                expiration: {
                  maxEntries: 160,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const norm = id.replace(/\\/g, '/');
            if (norm.includes('node_modules')) {
              if (norm.includes('firebase')) return 'vendor-firebase';
              if (norm.includes('lucide-react')) return 'vendor-icons';
              if (norm.includes('react') || norm.includes('scheduler')) return 'vendor-react';
              return undefined;
            }
            if (norm.includes('/src/data/')) return 'catalog-data';
            if (
              norm.includes('/src/utils/standingsEngine') ||
              norm.includes('/src/utils/footballDataMerge') ||
              norm.includes('/src/utils/lirfMerge') ||
              norm.includes('/src/utils/multiProviderMerge') ||
              norm.includes('/src/utils/oddsApiMerge') ||
              norm.includes('/src/utils/catalogOptimizer')
            ) {
              return 'sport-engines';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(configDir, '.'),
      },
    },
    server: {
      hmr: !isHmrDisabled,
      watch: isHmrDisabled ? null : {},
    },
  };
});
