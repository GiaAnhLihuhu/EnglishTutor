// GitHub Pages cho trình duyệt giữ tệp cũ 10 phút. Tệp này bắt trình duyệt hỏi lại máy chủ mỗi lần mở trang,
// nên vừa đưa bản mới lên là tải lại trang sẽ thấy. Tệp không đổi thì không phải tải lại.
addEventListener("install", () => skipWaiting());
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  // Mất mạng thì dùng tệp trình duyệt còn giữ.
  e.respondWith(fetch(r, { cache: "no-cache" }).catch(() => fetch(r)));
});
