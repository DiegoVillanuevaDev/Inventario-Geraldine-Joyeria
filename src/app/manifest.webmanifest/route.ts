/**
 * Manifiesto de la app instalable. Es una ruta y no `app/manifest.ts` porque
 * ese se enlaza en todas las páginas, y el catálogo no debe llevarlo (ver
 * lib/pwa.ts). Tampoco va en public/: Netlify lo serviría como octet-stream.
 */
const MANIFIESTO = {
  "id": "/panel",
  "name": "Geraldine Joyería y Accesorios",
  "short_name": "Geraldine",
  "description": "Ventas e inventario de Geraldine",
  "lang": "es",
  "start_url": "/panel",
  "scope": "/",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#fbf8f3",
  "theme_color": "#fbf8f3",
  "icons": [
    {
      "src": "/iconos/icono-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/iconos/icono-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/iconos/icono-maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
};

export function GET() {
  return new Response(JSON.stringify(MANIFIESTO), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
