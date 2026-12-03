// Service Worker - ระบบสวนพฤกษศาสตร์โรงเรียน
// เมื่อแก้ไฟล์แอป ให้เปลี่ยนเลขเวอร์ชันด้านล่าง เพื่อให้เครื่องผู้ใช้อัปเดตตาม
const VERSION = 'v2';
const SHELL_CACHE = 'garden-shell-' + VERSION;
const RUNTIME_CACHE = 'garden-runtime-' + VERSION;

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

// ไลบรารีจาก CDN ที่แคชไว้ให้เปิดแอปได้เร็วและเปิดได้แม้เน็ตหลุด
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdnjs.cloudflare.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // ข้อมูลจริง (Google Apps Script), แผนที่ และการค้นหา ต้องออนไลน์เสมอ ไม่แคช
  if (url.hostname.endsWith('script.google.com') ||
      url.hostname.endsWith('googleusercontent.com') ||
      url.hostname.includes('tile.openstreetmap.org') ||
      url.hostname.includes('arcgisonline.com') ||
      url.hostname.includes('nominatim.openstreetmap.org')) {
    return;
  }

  // หน้าเว็บหลัก: ลองโหลดจากเน็ตก่อน ถ้าไม่ได้ใช้ของที่แคชไว้
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // ไฟล์ของแอปเอง: ใช้ของในแคชก่อน
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // ไลบรารีจาก CDN: ใช้ของในแคชก่อน แล้วอัปเดตเบื้องหลัง
  if (CDN_HOSTS.some((h) => url.hostname === h)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const network = fetch(req).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
            return res;
          }).catch(() => cached);
          return cached || network;
        })
      )
    );
  }
});
