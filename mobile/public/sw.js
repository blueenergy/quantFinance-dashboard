// Service worker for the mobile PWA at /m/.
// Strategy:
//   - navigations: network-first, fall back to the cached app shell offline
//   - /m/assets/*: cache-first (content-hashed by Vite, safe to keep forever)
//   - /api/* and everything else: untouched (always straight to the network)
// Bump CACHE_VERSION when the shell strategy changes, or when shipping a
// mobile JS update that already-open PWAs must pick up. An unchanged sw.js is
// byte-identical, so the periodic registration.update() in main.js finds no
// new worker and a long-running standalone PWA keeps the old bundle until it is
// force-closed. A new value changes sw.js, activates the new worker, and the
// `sw-updated` message reloads open clients.
const CACHE_VERSION = 'm-v8'
const SHELL_CACHE = `shell-${CACHE_VERSION}`
const ASSET_CACHE = `assets-${CACHE_VERSION}`
const SHELL_URLS = ['/m/', '/m/index.html', '/m/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() =>
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
          for (const client of clients) {
            try {
              client.postMessage({ type: 'sw-updated', version: CACHE_VERSION })
            } catch {
              // ignore
            }
          }
        }),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith('/m/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(SHELL_CACHE).then((cache) => cache.put('/m/index.html', copy))
          }
          return response
        })
        .catch(() =>
          caches
            .match(SHELL_CACHE, '/m/index.html')
            .then((cached) => cached || caches.match(SHELL_CACHE, '/m/'))
            .then((cached) => cached || new Response('offline', { status: 503 })),
        ),
    )
    return
  }

  if (url.pathname.startsWith('/m/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone()
              caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
    return
  }

  // Other same-scope static files (icons, manifest): stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})

// ── Web Push ─────────────────────────────────────────────────────────────
// Badging API: iOS/Android show the unread count on the home-screen icon, so a
// notification the OS decided not to banner still leaves a visible mark.
async function applyAppBadge(count) {
  try {
    const parsed = Number(count)
    const value = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1
    if (self.registration && typeof self.registration.setAppBadge === 'function') {
      await self.registration.setAppBadge(value)
    } else if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      await self.navigator.setAppBadge(value)
    }
  } catch {
    // Badging is unsupported on this platform; the notification still shows.
  }
}

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    try {
      payload = { body: event.data ? event.data.text() : '' }
    } catch {
      payload = {}
    }
  }
  const title = payload.title || '悟空量化'
  const options = {
    body: payload.body || '',
    icon: '/m/icons/icon-192-v2.png',
    badge: '/m/icons/icon-192-v2.png',
    data: {
      url: payload.url || '/m/?tab=me&view=notifications',
      notification_id: payload.notification_id || null,
      type: payload.type || null,
    },
  }
  if (payload.notification_id) options.tag = `notif-${payload.notification_id}`
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      applyAppBadge(payload.unread),
    ]),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const rawUrl = event.notification.data?.url || '/m/'
  let targetUrl = '/m/'
  try {
    const parsed = new URL(rawUrl, self.location.origin)
    if (parsed.origin === self.location.origin && parsed.pathname.startsWith('/m/')) {
      targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`
    }
  } catch {
    targetUrl = '/m/'
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          try {
            const url = new URL(client.url)
            if (url.origin === self.location.origin && url.pathname.startsWith('/m/')) {
              return client.focus().then(() => {
                client.postMessage({ type: 'push-open', url: targetUrl })
                return undefined
              })
            }
          } catch {
            // ignore malformed client URLs
          }
        }
        return self.clients.openWindow(targetUrl)
      }),
  )
})
