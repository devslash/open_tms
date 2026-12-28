import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { BRAND } from '@open-tms/shared'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // Vite doesn't populate process.env from .env files for the config file
  // itself (only for client-side import.meta.env) - load it explicitly so
  // frontend/.env's VITE_API_URL actually takes effect below.
  const env = loadEnv(mode, process.cwd(), '')
  // BUILD_PROFILE is passed as a Docker build arg / environment variable. Source builds
  // default to client (fail closed), while local dev defaults to demo for convenience.
  const buildProfile = (
    process.env.BUILD_PROFILE ||
    env.BUILD_PROFILE ||
    (mode === 'development' ? 'demo' : 'client')
  ).trim()

  return {
    plugins: [
      react(),
      {
        name: 'fleetexia-brand-html',
        transformIndexHtml: {
          // Must run before Vite's own dev HTML hook. Otherwise the bare
          // `__BRAND_FAVICON__` placeholder is treated as a relative URL on
          // non-root routes and prefixed with the base ("/" + placeholder), so
          // replacing it with "/favicon.svg" produced "//favicon.svg" (a
          // protocol-relative URL whose host is favicon.svg).
          order: 'pre',
          handler(html) {
            return html
              .replaceAll('__BRAND_NAME__', BRAND.name)
              .replaceAll('__BRAND_SIGNATURE__', BRAND.signature)
              .replaceAll('__BRAND_FAVICON__', BRAND.logo.favicon)
          },
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (id.includes('node_modules')) {
              return 'vendor';
            }
            if (id.includes('/vnext-design/')) {
              const name = id.match(/\/vnext-design\/([^/\\]+)/)?.[1];
              if (name) return `page-${name}`;
            }
            if (id.includes('/components/')) {
              return 'components';
            }
            if (id.includes('/lib/')) {
              return 'lib';
            }
            if (id.includes('/hooks/')) {
              return 'hooks';
            }
          },
          chunkFileNames: (chunkInfo) => {
            if (chunkInfo.name === 'vendor') return 'assets/vendor-[hash].js';
            if (chunkInfo.name?.startsWith('page-')) return 'assets/[name]-[hash].js';
            return 'assets/[name]-[hash].js';
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: parseInt(env.VITE_PORT || '5173'),
      strictPort: false, // Automatically try next port if in use
      allowedHosts: [
        '.ngrok-free.dev',
        '.ngrok.io',
        '.ngrok.app',
        '.devtunnels.ms',
      ],
      // Same-origin API calls go through Vite so a port-forwarded frontend
      // (VS Code dev tunnel, ngrok, etc.) also reaches the backend on 3001.
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:3001',
          changeOrigin: true,
          ws: true,
        },
        '/health': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:3001',
          changeOrigin: true,
        },
        // Proxy OSM tiles in dev so tunnelled origins (devtunnel, ngrok) are not
        // blocked by the tile server's referrer / usage policy.
        '/map-tiles': {
          target: 'https://tile.openstreetmap.org',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/map-tiles/, ''),
          headers: {
            Referer: 'http://localhost:5173/',
            'User-Agent': 'OpenTMS/1.0',
          },
        },
      },
    },
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(env.VITE_API_URL || ''),
      'import.meta.env.VITE_BUILD_PROFILE': JSON.stringify(buildProfile)
    }
  }
})
