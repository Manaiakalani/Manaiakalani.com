/*
 * Service worker - offline support for manaiakalani.com
 * Strategy:
 *   - HTML documents (navigations AND prefetched pages): network-first, fall back
 *     to recent cached pages after 250 ms or any cached copy when offline. Routing by
 *     destination (not just req.mode) keeps prefetched documents off the cache-first
 *     path so they can never strand users on a stale page.
 *   - Versioned static assets (?v=…): cache-first (immutable - a new deploy requests
 *     a new URL and never serves stale content).
 *   - Unversioned assets (favicon, manifest, og-image): network-first so they can't
 *     get locked to a stale copy until the cache name is bumped.
 *   - Same-origin API calls (/api/*): never intercepted - always go straight to the
 *     network so a live count / guestbook can never be served from a stale cache.
 *   - Cross-origin requests (fonts, CDN, analytics, GitHub API): left to the
 *     network - the worker never intercepts them.
 * Bump CACHE on every deploy so the activate step purges the previous cache.
 */
var CACHE = 'mnk-cache-v17';
var PRETTY = {
    '/thoughts': '/thoughts.html',
    '/projects': '/projects.html',
    '/uses': '/uses.html',
    '/colophon': '/colophon.html',
    '/guestbook': '/guestbook.html',
    '/now': '/now.html'
};
var THOUGHT_PAGE = /^\/thoughts\/[a-z0-9-]+$/;
function isDocPath(pathname) {
    if (pathname === '/') return true;
    if (THOUGHT_PAGE.test(pathname)) return true;
    if (/\.html$/.test(pathname)) return true;
    return Object.prototype.hasOwnProperty.call(PRETTY, pathname);
}
function htmlTwin(pathname) {
    // Canonical pages are cached once. Old .html bookmarks still work offline.
    if (pathname.endsWith('.html')) {
        var pretty = pathname.slice(0, -5);
        if (PRETTY[pretty] === pathname || THOUGHT_PAGE.test(pretty)) return pretty;
    }
    if (THOUGHT_PAGE.test(pathname)) return pathname + '.html';
    return PRETTY[pathname] || pathname;
}
// The offline shell (home + 404) MUST land before activate purges the old cache;
// the rest are best-effort niceties.
var CORE_ESSENTIAL = ['/', '/404.html'];
var CORE_EXTRA = [
    '/projects',
    '/thoughts',
    '/uses',
    '/colophon',
    '/guestbook',
    '/now',
    '/humans.txt',
    '/llms.txt',
    '/badge-88x31.png',
    '/cube-poster.svg',
    '/manifest.json',
    '/icon-192.png',
    '/icon-512.png',
    '/favicon.png',
    '/favicon-32.png',
    '/og-image.png'
];

self.addEventListener('install', function (event) {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            // Require the essential shell so a flaky update can't leave an empty
            // new cache after activate deletes the old one; if it fails, the install
            // rejects and the previous worker (and its cache) stays in place.
            return cache.addAll(CORE_ESSENTIAL).then(function () {
                // Extras added individually so one missing file can't abort the update.
                return Promise.all(CORE_EXTRA.map(function (url) {
                    return cache.add(url).catch(function () { /* ignore */ });
                }));
            });
        })
    );
});

self.addEventListener('activate', function (event) {
    // Start the document request in parallel with a cold worker startup.
    if (self.registration.navigationPreload) {
        event.waitUntil(self.registration.navigationPreload.enable().catch(function () {}));
    }
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (key) {
                if (key !== CACHE) return caches.delete(key);
            }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (event) {
    var req = event.request;
    if (req.method !== 'GET') return;

    var url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (url.origin !== self.location.origin) return; // never touch cross-origin
    if (url.pathname.indexOf('/api/') === 0) return; // never cache API calls - always hit the network

    // Treat HTML documents (real navigations AND prefetched documents, which are
    // NOT req.mode==='navigate') as network-first so a new deploy is picked up and
    // a prefetch can never pin a stale page into the cache-first bucket.
    var isDoc = req.mode === 'navigate' || req.destination === 'document' ||
        isDocPath(url.pathname);

    if (isDoc) {
        var response = Promise.resolve(event.preloadResponse)
            .catch(function () { return null; })
            .then(function (preload) { return preload || fetch(req); });
        // Keep the refresh alive even after a cached page wins. Clone before
        // respondWith can consume the response body.
        event.waitUntil(response.then(function (res) {
            if (res.status !== 200 || res.type !== 'basic') return;
            var copy = res.clone();
            return caches.open(CACHE).then(function (cache) {
                return cache.put(req, copy);
            });
        }).catch(function () { /* offline or cache unavailable */ }));

        var result = response;
        if (req.mode === 'navigate' && isDocPath(url.pathname) && !url.search &&
            !req.isReloadNavigation && req.cache !== 'reload' && req.cache !== 'no-cache') {
            var timer;
            var fallback = new Promise(function (resolve) {
                timer = setTimeout(resolve, 250);
            }).then(function () {
                return caches.match(req, { cacheName: CACHE });
            }).catch(function () { return null; }).then(function (hit) {
                // Older pages may reference assets removed in a later deploy.
                var age = hit && Date.now() - Date.parse(hit.headers.get('date'));
                return hit && age < 86400000 ? hit : response;
            });
            result = Promise.race([response, fallback]).finally(function () { clearTimeout(timer); });
        }
        event.respondWith(
            result.catch(function () {
                return caches.match(req, { ignoreSearch: true }).then(function (hit) {
                    if (hit) return hit;
                    var twin = htmlTwin(url.pathname);
                    return caches.match(twin).then(function (alt) {
                        if (alt) return alt;
                        return caches.match('/404.html').then(function (f404) {
                            return f404 || caches.match('/');
                        });
                    });
                });
            })
        );
        return;
    }

    // Versioned static assets (?v=…) are immutable → cache-first.
    // Unversioned assets (favicon, manifest, og-image) → network-first so they
    // can't get locked to a stale copy until the cache name is bumped.
    if (url.search.indexOf('v=') !== -1) {
        event.respondWith(
            caches.match(req).then(function (hit) {
                if (hit) return hit;
                return fetch(req).then(function (res) {
                    if (res && res.status === 200 && res.type === 'basic') {
                        var copy = res.clone();
                        event.waitUntil(caches.open(CACHE).then(function (cache) {
                            return cache.put(req, copy);
                        }).catch(function () { /* ignore */ }));
                    }
                    return res;
                });
            }).catch(function () { return caches.match(req, { ignoreSearch: true }); })
        );
    } else {
        event.respondWith(
            fetch(req).then(function (res) {
                if (res && res.status === 200 && res.type === 'basic') {
                    var copy = res.clone();
                    event.waitUntil(caches.open(CACHE).then(function (cache) {
                        return cache.put(req, copy);
                    }).catch(function () { /* ignore */ }));
                }
                return res;
            }).catch(function () { return caches.match(req, { ignoreSearch: true }); })
        );
    }
});
