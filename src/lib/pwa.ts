import type { Metadata } from "next";

/**
 * App instalable: solo para el panel y el login. El catálogo público no la
 * enlaza, para que "Agregar a pantalla de inicio" desde ahí abra el catálogo
 * y no el panel. (Por eso el manifiesto vive en public/ y no en app/.)
 */
export const METADATOS_PWA: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Gery", statusBarStyle: "default" },
};
