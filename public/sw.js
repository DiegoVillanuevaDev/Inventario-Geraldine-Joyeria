/*
 * Service worker de Gery Collection — fase 1.
 *
 * No guarda datos ni permite vender sin conexión (decisión de la fase 1).
 * Solo: si una navegación falla por falta de internet, muestra
 * /sin-conexion.html en lugar de la página de error del navegador.
 */
const CACHE = "gery-v1";
const PAGINA_SIN_CONEXION = "/sin-conexion.html";
const PRECARGA = [PAGINA_SIN_CONEXION, "/iconos/icono-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECARGA)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(PAGINA_SIN_CONEXION).then((r) => r || Response.error()),
    ),
  );
});
