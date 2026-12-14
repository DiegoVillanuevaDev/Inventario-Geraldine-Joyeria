import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/panel",
    name: "Gery Collection",
    short_name: "Gery",
    description: "Ventas e inventario de Gery Collection",
    lang: "es",
    start_url: "/panel",
    scope: "/",
    display: "standalone",
    // La tablet se usa en horizontal o vertical: que decida la dueña.
    orientation: "any",
    background_color: "#fbf8f3",
    theme_color: "#fbf8f3",
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
