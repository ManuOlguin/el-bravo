/* Service worker de El Bravo (versión base, W0-B).
 * Sin caché a propósito: sin red muestra una sola página, escrita acá adentro.
 * W2-3: handlers de Web Push ("push" y "notificationclick"). El payload lo arma
 * src/server/notifications/push.ts: { title, body?, icon, badge, image?, tag?, href }.
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Va escrita acá adentro: sin red no se puede pedir ni la hoja de estilos. Los colores son los de `app/globals.css`.
const OFFLINE_HTML = `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1f2221">
<title>Sin conexión | El Bravo</title>
<style>
:root { color-scheme: only dark; }
body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; box-sizing: border-box; padding: 16px; background: #1f2221; color: #f5f7f1; font-family: "Mona Sans", system-ui, sans-serif; }
main { width: 100%; max-width: 360px; box-sizing: border-box; padding: 24px; border-radius: 24px; background: #2c302e; text-align: center; }
h1 { margin: 0; font-size: 1.75rem; line-height: 1.15; }
p { margin: 8px 0 24px; font-size: 1rem; line-height: 1.4; color: #c4cbc6; }
a { display: grid; place-items: center; min-height: 56px; border-radius: 18px; background: #b8f135; box-shadow: 0 4px 0 #587f12; color: #1f2221; font-weight: 700; text-decoration: none; }
a:focus-visible { outline: 3px solid #f5f7f1; outline-offset: 3px; }
</style>
</head>
<body>
<main>
<h1>Sin conexión</h1>
<p>Cuando vuelva, tocá Reintentar.</p>
<a href="">Reintentar</a>
</main>
</body>
</html>`;

// Solo pantallas enteras. No se guarda nada: con red, la app es siempre la última.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })
    )
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "El Bravo" };
  }
  const title = data.title || "El Bravo";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/icon-192.png",
    badge: data.badge || "/icons/badge-96.png",
    data: { href: data.href || "/notifications" },
  };
  if (data.image) options.image = data.image;
  if (data.tag) {
    options.tag = data.tag;
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const href = data.href || "/notifications";
  const target = new URL(href, self.location.origin);
  // Solo rutas propias: nunca abrir un origen externo desde una notificación.
  const url = target.origin === self.location.origin ? target.href : self.location.origin + "/notifications";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // El fin del descanso: si el entrenamiento ya está abierto, solo se trae adelante, sin recargarlo.
      const open = data.focusOnly && windows.find((client) => client.url === url);
      if (open) return void (await open.focus());
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        await client.focus();
        if ("navigate" in client) {
          try {
            await client.navigate(url);
            return;
          } catch {
            // ventana no controlada por este SW: abrir una nueva
          }
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
