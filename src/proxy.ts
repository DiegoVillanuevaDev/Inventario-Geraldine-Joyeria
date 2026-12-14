import type { NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/sesion-proxy";

export async function proxy(request: NextRequest) {
  return actualizarSesion(request);
}

export const config = {
  // Solo páginas: se excluyen archivos estáticos, imágenes, íconos, el
  // manifest y el service worker (deben cargar aunque no haya sesión).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|sin-conexion.html|iconos/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
