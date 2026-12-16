"use client";

import { createBrowserClient } from "@supabase/ssr";
import { fetchConLimite } from "../conexion";
import type { Database } from "./database.types";

let cliente: ReturnType<typeof createBrowserClient<Database>> | undefined;

/**
 * Cliente de Supabase para el navegador (un solo cliente por pestaña).
 * La sesión vive en cookies; el proxy la renueva en cada navegación.
 * Todo acceso a datos pasa por RLS: el navegador nunca usa la service key.
 */
export function supabaseNavegador() {
  cliente ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: fetchConLimite } },
  );
  return cliente;
}
