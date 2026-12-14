import type { NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/sesion-proxy";

export async function proxy(request: NextRequest) {
  return actualizarSesion(request);
}

export const config = {
  // Solo el panel y el login usan sesión. El catálogo público no pasa por aquí
  // (más rápido y cacheable).
  matcher: ["/panel/:path*", "/login"],
};
