const CACHE_NAME = 'uds-order-v1';
const ASSETS = [
    'index.html',
    'customer.html',
    'admin.html',
    'assets/css/style.css',
    'assets/js/loader.js',
    'assets/js/drive-service.js'
];

// Install Event
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('Caching assets');
            return cache.addAll(ASSETS);
        })
    );
});

// Fetch Event
self.addEventListener('fetch', (e) => {
    // Only cache static assets, let Firebase requests go through network
    if (e.request.url.includes('firebase') || e.request.url.includes('google')) {
        return;
    }

    e.respondWith(
        caches.match(e.request).then((res) => {
            return res || fetch(e.request);
        })
    );
});
