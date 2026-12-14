/**
 * Datos del catálogo público, leídos en el servidor como visitante (anon) y
 * cacheados unos minutos: la web no consulta la base en cada visita. El stock
 * real se vuelve a comprobar al apartar (crear_apartado), así que un listado
 * con un minuto de atraso nunca aparta algo que no hay.
 */
import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import type { Database } from "@/lib/supabase/database.types";
import { todas } from "@/lib/supabase/todas";
import { hoySV } from "@/lib/formato";
import { agrupar, type FichaCatalogo, type ProductoCatalogo, type Tarjeta, type Tienda } from "./catalogo";

function anonimo() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function obtenerTienda(): Promise<Tienda> {
  "use cache";
  cacheLife("hours");
  const { data, error } = await anonimo().rpc("catalogo_tienda");
  if (error) throw new Error(`Catálogo: ${error.message}`);
  return data as unknown as Tienda;
}

export async function obtenerProductos(): Promise<ProductoCatalogo[]> {
  "use cache";
  cacheLife("minutes");
  const supabase = anonimo();
  const filas = await todas((desde, hasta) => supabase.rpc("catalogo_productos").order("codigo").range(desde, hasta));
  return filas.map((f) => ({ ...f, precio: Number(f.precio) }) as ProductoCatalogo);
}

export async function obtenerFicha(codigo: string): Promise<FichaCatalogo | null> {
  "use cache";
  cacheLife("minutes");
  const { data, error } = await anonimo().rpc("catalogo_producto", { p_codigo: codigo });
  if (error) throw new Error(`Catálogo: ${error.message}`);
  if (!data) return null;
  const f = data as unknown as FichaCatalogo;
  return { ...f, precio: Number(f.precio), variantes: f.variantes.map((v) => ({ ...v, precio: Number(v.precio) })) };
}

/** URL pública del sitio (para enlaces, QR y vistas previas al compartir). */
export function urlSitio(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Tarjetas ya agrupadas (la fecha para "Nuevo" se fija al cachear). */
export async function obtenerTarjetas(): Promise<Tarjeta[]> {
  "use cache";
  cacheLife("minutes");
  return agrupar(await obtenerProductos(), hoySV());
}
