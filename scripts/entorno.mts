/**
 * Conexión de los scripts a Supabase con la llave secreta.
 *
 * Por defecto lee .env.local (la base local). Para producción se pasa
 * --env .env.produccion (archivo ignorado por git, ver docs/PUBLICAR.md).
 * Siempre muestra contra qué servidor va a trabajar.
 */
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";

/** Quita "--env <archivo>" de los argumentos y carga ese archivo. */
export function cargarEntorno(args: string[]): { args: string[]; archivo: string } {
  const i = args.indexOf("--env");
  const archivo = i >= 0 ? args[i + 1] : ".env.local";
  if (i >= 0) args = [...args.slice(0, i), ...args.slice(i + 2)];
  if (!archivo || !existsSync(archivo)) {
    console.error(`No existe el archivo de entorno "${archivo ?? ""}".`);
    process.exit(1);
  }
  process.loadEnvFile(archivo);
  return { args, archivo };
}

export function clienteSecreto(archivo: string): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !llave) {
    console.error(`Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en ${archivo}.`);
    process.exit(1);
  }
  const host = new URL(url).host;
  const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  console.log(`→ ${local ? "Base LOCAL" : "Base de PRODUCCIÓN"} (${host}), desde ${archivo}\n`);
  return createClient<Database>(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });
}
