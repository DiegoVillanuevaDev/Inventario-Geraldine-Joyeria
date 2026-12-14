import type { NextConfig } from "next";

// En Netlify (NETLIFY=true durante el build), sin estas variables la app
// compilaría igual pero no podría conectarse: mejor que el build falle claro.
if (process.env.NETLIFY === "true") {
  for (const variable of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) {
    if (!process.env[variable]) throw new Error(`Falta la variable ${variable} en Netlify (ver docs/PUBLICAR.md).`);
  }
  if (/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL apunta a la base local; en Netlify va la URL del proyecto de Supabase.");
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // En la fase 2 la raíz será el catálogo público; por ahora, el panel.
      { source: "/", destination: "/panel", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Cámara solo para el escáner de la propia app; nada más.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
        ],
      },
      {
        // El service worker nunca se cachea: siempre la última versión.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
