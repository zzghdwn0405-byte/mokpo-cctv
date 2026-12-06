/* 목포 전지역 CCTV — 서비스워커
   껍데기(HTML/아이콘/매니페스트)만 캐시하고, 영상·ITS API·hls.js 같은 외부 요청은 그대로 통과시킵니다. */
const CACHE = "mokpo-cctv-v5";
const ASSETS = [
  "./",
  "index.html",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
  "favicon-32.png",
  "favicon-16.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  // 다른 도메인(영상 스트림, ITS API, CDN)은 서비스워커가 건드리지 않습니다.
  if (url.origin !== self.location.origin) return;

  // 동료용 앱(/mokpo-cctv/hjb/)은 그 폴더의 서비스워커(hjb/sw.js)가 맡습니다.
  // 여기서 가로채면 부모 캐시에 섞이므로 그냥 네트워크로 넘깁니다.
  const hjbPath = new URL("hjb/", self.location.href).pathname;
  if (url.pathname === hjbPath.slice(0, -1) || url.pathname.startsWith(hjbPath)) return;

  // 페이지 이동은 네트워크 우선(업데이트 즉시 반영), 실패하면 캐시로.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("index.html")))
    );
    return;
  }

  // 정적 파일은 캐시 우선 + 백그라운드 갱신.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
