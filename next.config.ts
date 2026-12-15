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

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const supabaseLocal = /^(127\.0\.0\.1|localhost)$/.test(supabaseUrl.hostname);

const nextConfig: NextConfig = {
  cacheComponents: true,
  images: {
    // Fotos del catálogo: solo del bucket público "catalogo" de nuestro Supabase.
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol.replace(":", "") as "http" | "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/public/catalogo/**",
      },
    ],
    qualities: [70, 80],
    // Solo en desarrollo: la base local vive en 127.0.0.1.
    dangerouslyAllowLocalIP: supabaseLocal,
    minimumCacheTTL: 60 * 60 * 24 * 7,
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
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
        // Archivo estático: sin esto, Netlify lo sirve como octet-stream.
        source: "/manifest.webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }],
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
