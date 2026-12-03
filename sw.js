const CACHE_NAME = 'lumina-docs-shell-v108';
const APP_SHELL = ['./clinical-navigation.js','./clinical-design.css?v=108', './editor-redesign.css?v=106', './thesis-navigation.js','./home.css?v=103','./home.js?v=103', './thesis-publication.js', './thesis-dissertation.js', './analysis-core.js','./clinical-analysis.js', './clinical-followup.js', './thesis-preparation.js', './thesis-foundation.js', './my-thesis.html','./thesis-guide.js','./thesis-guide.css', './clinical-research.html', './clinical-research.js', './skin-seminar.html', './release-guide.html', './studio.html', './studio.css', './studio.js', './', './index.html', './docs.html', './thesis-checks.js', './advisor-review.html', './advisor-review.js', './office-import.js', './data.html', './data-tools.js', './data-tools.css', './pdf-review.html', './pdf-review.js', './pdf-review.css', './home.css?v=46', './home.js?v=47', './lumina-design.css?v=readable-1', './lumina-design.css?v=48', './lumina-bento.css?v=2', './lumina-bento.css?v=48', './lumina-design.js', './research-tools.js', './research-ui.js', './research-tools.css', './workspace.html', './workspace.css', './workspace.js?v=2', './workspace-backup.js', './library-store.js', './pdf-tools.html', './organize-pdf.html', './organize-pdf.css', './organize-pdf.js', './pdf-tools.js', './pdf-unlock-worker.js', './vendor/qpdf-0.3.0.js', './slides.html', './slides.css', './slides.js', './slide-canvas.js', './slide-canvas-ui.js', './vendor/pptxgen-3.12.0.min.js', './vendor/pdf-lib-1.17.1.min.js', './vendor/jszip-3.10.1.min.js', './accessibility.css', './accessibility.js', './lumina-storage.js', './vendor/lucide-1.79.0.min.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const CDN_HOSTS = new Set(['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com', 'cdn.jsdelivr.net']);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map(path => new Request(path, {cache:'reload'})));
    // Best-effort cache of runtime libraries for repeat/offline launches.
    const urls = [
      'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
    ];
    await Promise.allSettled(urls.map(async url => {
      const response = await fetch(url, {mode:'no-cors'});
      if (response && (response.ok || response.type === 'opaque')) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('lumina-docs-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      const scope = new URL(self.registration.scope).pathname;
      const relativePath = url.pathname.startsWith(scope) ? url.pathname.slice(scope.length) : null;
      const shellPage = relativePath === '' ? './index.html'
        : ['my-thesis.html','clinical-research.html','skin-seminar.html', 'release-guide.html', 'studio.html', 'index.html', 'docs.html', 'pdf-tools.html', 'slides.html', 'workspace.html', 'organize-pdf.html', 'pdf-review.html', 'data.html', 'advisor-review.html'].includes(relativePath) ? './' + relativePath : null;
      if (!shellPage) return;
      event.respondWith((async () => {
        try {
          const response = await fetch(request,{cache:'reload'});
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(shellPage, response.clone());
          }
          return response;
        } catch (error) {
          return (await caches.match(shellPage)) || Response.error();
        }
      })());
      return;
    }
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && url.origin === self.location.origin) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return Response.error();
      }
    })());
    return;
  }
  if (CDN_HOSTS.has(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, {ignoreVary:true});
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
  }
});
