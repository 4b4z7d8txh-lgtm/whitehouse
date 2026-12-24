import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes a small service worker that precaches every built file, so the
 * installed app opens instantly and works offline. Production builds only.
 */
function offline(): Plugin {
  return {
    name: 'atelier-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [
        './',
        './index.html',
        './manifest.webmanifest',
        './icons/atelier-180.png',
        './icons/atelier-192.png',
        './icons/atelier-512.png',
        './icons/atelier-maskable.png',
        './icons/atelier-tab.png',
        ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `./${f}`),
      ];
      const version = Date.now().toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Atelier offline cache — generated at build time
const CACHE = 'atelier-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('atelier-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // fresh page when online, cached page when offline
    e.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }
  // file names change with their contents, so a saved copy is always the right one
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req)));
});
`,
      });
    },
  };
}

export default defineConfig({
  // relative paths so the build works from any folder, e.g. GitHub Pages /whitehouse/
  base: './',
  plugins: [react(), offline()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
});
