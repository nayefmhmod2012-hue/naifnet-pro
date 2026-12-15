// نائف نت - نظام المحاسبة (Service Worker)
// مهم: البرنامجان على نفس النطاق يتشاركان مخزن الكاش، لذلك كل برنامج يحذف كاشه القديم فقط
const CACHE_PREFIX = 'naifnet-pro-';
const OLD_PREFIXES = ['naifnet-accounting-'];
const CACHE_NAME = CACHE_PREFIX + 'v8-2026-12-15'; // غيّر هذا الرقم مع كل إصدار
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-512.png',
  'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap'
];
// مضيفات مسموح تخزينها (الخطوط فقط). السحابة وتيليجرام لا تُخزَّن أبداً
const ALLOWED_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  self.skipWaiting();
  // كل ملف لحاله: فشل ملف واحد لا يلغي تخزين الباقي
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(ASSETS.map(u => cache.add(u).catch(() => {})))
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME &&
        (k.startsWith(CACHE_PREFIX) || OLD_PREFIXES.some(p => k.startsWith(p))))
        .map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

function store(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const clone = res.clone();
    caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const allowedExternal = ASSETS.includes(req.url) || ALLOWED_HOSTS.includes(url.hostname);
  if (!sameOrigin && !allowedExternal) return; // script.google.com و api.telegram.org: مباشرة بلا كاش

  if (req.mode === 'navigate' || sameOrigin) {
    // صفحات التطبيق: الشبكة أولاً حتى تصل التحديثات، ثم الكاش عند انقطاع الاتصال
    event.respondWith(
      fetch(req).then(res => store(req, res)).catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const page = await caches.match('./index.html');
          if (page) return page;
        }
        return Response.error();
      })
    );
  } else {
    // المكتبات والخطوط: الكاش أولاً (أسرع، ويعمل بدون إنترنت)
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => store(req, res)).catch(() => Response.error()))
    );
  }
});
