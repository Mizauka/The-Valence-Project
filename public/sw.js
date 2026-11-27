// Valence PWA Service Worker — Offline App-Shell Cache + Medication Reminder Notifications
const CACHE_NAME = 'valence-pwa-v2'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['./', './manifest.webmanifest', './favicon.svg']).catch(() => undefined)),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Never intercept Vite dev modules or unhashed source/dependency paths
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return
  }

  // Network-first for HTML navigation so deployments update immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined)
          return res
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./'))),
    )
    return
  }

  // Stale-while-revalidate for static assets (JS, CSS, icons, datasets)
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined)
          }
          return res
        })
        .catch(() => cached)
      return cached || fetchPromise
    }),
  )
})

// Allow client app to dispatch local reminder notifications via SW (required on iOS & Android PWA)
self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting()
    return
  }

  if (data.type === 'SHOW_REMINDER' && self.registration) {
    const title = typeof data.title === 'string' ? data.title : 'Valence 用药提醒'
    const options = {
      body: typeof data.body === 'string' ? data.body : '已到达计划用药时间',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: typeof data.tag === 'string' ? data.tag : 'valence-reminder',
      renotify: true,
      data: {
        planId: data.planId || '',
        url: './',
      },
    }
    event.waitUntil(self.registration.showNotification(title, options))
  }
})

// Focus app and pre-apply the reminded medication plan when user taps notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const planId = event.notification.data?.planId || ''
  const targetUrl = planId ? `./?applyPlan=${encodeURIComponent(planId)}` : './'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'OPEN_PLAN_DOSE', planId })
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    }),
  )
})
