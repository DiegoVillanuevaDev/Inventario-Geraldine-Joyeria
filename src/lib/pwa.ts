import type { Metadata } from "next";

/**
 * App instalable: solo para el panel y el login. El catálogo público no la
 * enlaza, para que "Agregar a pantalla de inicio" desde ahí abra el catálogo
 * y no el panel. (Por eso no se usa app/manifest.ts: se enlazaría en todas las páginas.)
 */
export const METADATOS_PWA: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Geraldine", statusBarStyle: "default" },
};
