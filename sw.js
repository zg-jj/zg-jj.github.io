// Cache the installable app shell and its public assets. Older Stellary shell
// caches are retired on activation when the cache revision changes.
const CACHE_NAME = 'stellary-shell-v9-team-showcase-seed'
const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/stellary-brand-mark.png',
  '/icons/stellary-180.png',
  '/icons/stellary-192.png',
  '/icons/stellary-512.png',
]
const SEGMENTATION_FILES = [
  '/segmentation/magic_touch.tflite',
  '/segmentation/vision_wasm_internal.js',
  '/segmentation/vision_wasm_internal.wasm',
  '/segmentation/vision_wasm_nosimd_internal.js',
  '/segmentation/vision_wasm_nosimd_internal.wasm',
]
const PUBLIC_FILES = new Set([
  ...SHELL_URLS,
  ...SEGMENTATION_FILES,
  '/stellary-icon-preview.svg',
  '/models/optimized/desk-shelf.glb',
  '/models/optimized/journal.glb',
  '/models/optimized/desk-decor/lamp.glb',
  '/models/optimized/desk-decor/mini-vase.glb',
  '/models/optimized/desk-decor/pencil-case.glb',
  '/models/optimized/desk-decor/star-person-pendant.glb',
  '/models/optimized/desk-decor/cup-saucer.glb',
  '/models/optimized/desk-decor/manifest.json',
  '/models/optimized/decor.glb',
  '/assets/desk-reference/vase.jpg',
  '/assets/desk-reference/plush.png',
  '/assets/desk-reference/calendar.png',
  '/assets/desk-reference/felt-board.jpg',
  '/assets/desk-reference/cup-saucer.jpg',
  '/assets/desk-reference/water-cup-reference.jpg',
  '/assets/desk-reference/drawers.png',
  '/assets/desk-reference/desk-concept.png',
  '/assets/desk-reference/lamp-reference.png',
  '/assets/desk-reference/pencil-cup-reference.png',
  '/assets/desk-reference/real/lamp-reference.png',
  '/assets/desk-reference/real/cup-reference.png',
  '/assets/desk-reference/real/pencil-case-reference.png',
  '/assets/desk-reference/cutouts/vase.png',
  '/assets/desk-reference/cutouts/plush.png',
  '/assets/desk-reference/cutouts/cup-saucer.png',
  '/assets/desk-reference/cutouts/lamp.png',
  '/assets/desk-reference/cutouts/pencil-cup.png',
  '/assets/desk-reference/cutouts/real-lamp.png',
  '/assets/desk-reference/cutouts/real-cup.png',
  '/assets/desk-reference/cutouts/real-pencil-case.png',
  '/assets/sticker-collection/left-note-frame.jpg',
  '/assets/sticker-collection/right-dot-paper.jpg',
])
const NAVIGATION_PATHS = new Set(['/', '/index.html'])
const BUILD_ASSET = new RegExp('^/assets/[A-Za-z0-9][A-Za-z0-9._-]*-[A-Za-z0-9_-]{8,}[.](?:js|css|woff2?|ttf|otf)$')

function publicRequestKind(request) {
  if (request.method !== 'GET') return null
  // Never cache or provide an offline substitute for authenticated requests.
  if (['authorization', 'proxy-authorization', 'apikey', 'x-api-key', 'range'].some(name => request.headers.has(name))) return null
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.username || url.password || url.search) return null
  if (request.mode === 'navigate') return NAVIGATION_PATHS.has(url.pathname) ? 'navigation' : null
  // Published-file allowlist: no media, imported files, uploads, APIs or cloud paths.
  return PUBLIC_FILES.has(url.pathname) || BUILD_ASSET.test(url.pathname) ? 'static' : null
}

function canStoreResponse(response, requestUrl) {
  if (response.status !== 200 || response.redirected || ['opaque', 'opaqueredirect', 'error'].includes(response.type)) return false
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase().split(',')
  if (cacheControl.some(value => ['private', 'no-store'].includes(value.split('=')[0].trim()))) return false
  const vary = (response.headers.get('vary') || '').toLowerCase().split(',')
  if (vary.some(value => ['authorization', 'cookie', '*'].includes(value.trim()))) return false
  if (response.url) {
    const responseUrl = new URL(response.url)
    const requested = new URL(requestUrl)
    if (responseUrl.origin !== self.location.origin || responseUrl.pathname !== requested.pathname || responseUrl.search) return false
  }
  return true
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    for (const path of SHELL_URLS) {
      // Public shell requests never carry account cookies or credentials.
      const request = new Request(new URL(path, self.location.origin), { credentials: 'omit', cache: 'reload', redirect: 'error' })
      const response = await fetch(request)
      if (canStoreResponse(response, request.url)) await cache.put(path, response)
    }
    // Large optional model assets should not prevent the app shell from installing.
    for (const path of SEGMENTATION_FILES) {
      try {
        const request = new Request(new URL(path, self.location.origin), { credentials: 'omit', cache: 'reload', redirect: 'error' })
        const response = await fetch(request)
        if (canStoreResponse(response, request.url)) await cache.put(path, response)
      } catch { /* Device storage or network may be limited; retry on first use. */ }
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith('stellary-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)))
    // Other apps and Stellary original/media caches are deliberately untouched.
    await self.clients.claim()
  })())
})

async function publicNetworkFirst(request, kind) {
  try {
    const response = await fetch(request)
    if (canStoreResponse(response, request.url)) {
      try {
        const cache = await caches.open(CACHE_NAME)
        await cache.put(request, response.clone())
      } catch { /* Full or blocked caches must not turn success into network failure. */ }
    }
    return response
  } catch {
    try {
      // Never search every origin cache; old private data could share a URL.
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(request)
      if (cached) return cached
      if (kind === 'navigation') {
        const shell = await cache.match('/index.html') || await cache.match('/')
        if (shell) return shell
      }
    } catch { /* Preserve network failure behavior when cache access is unavailable. */ }
    return Response.error()
  }
}

self.addEventListener('fetch', event => {
  const kind = publicRequestKind(event.request)
  if (!kind) return
  event.respondWith(publicNetworkFirst(event.request, kind))
})
