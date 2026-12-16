/**
 * Datos del catálogo público, leídos en el servidor como visitante (anon) y
 * cacheados: la web no consulta la base en cada visita. Al guardar un producto
 * el panel borra esta copia (avisarCatalogo) y el cambio se ve enseguida; si el
 * aviso no llega, se renueva sola (VIGENCIA). El stock y el precio se vuelven a
 * comprobar al apartar, así que un listado atrasado nunca aparta algo que no hay
 * ni a otro precio.
 */
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import type { Database } from "@/lib/supabase/database.types";
import { todas } from "@/lib/supabase/todas";
import { hoySV } from "@/lib/formato";
import { ETIQUETA_CATALOGO, agrupar, type FichaCatalogo, type ProductoCatalogo, type Tarjeta, type Tienda } from "./catalogo";

/** Se renueva cada minuto si hay visitas; tras 15 min sin visitas no se usa la copia vieja. */
const VIGENCIA = { stale: 60, revalidate: 60, expire: 900 };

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
  cacheLife(VIGENCIA);
  cacheTag(ETIQUETA_CATALOGO);
  const supabase = anonimo();
  const filas = await todas((desde, hasta) => supabase.rpc("catalogo_productos").order("codigo").range(desde, hasta));
  return filas.map((f) => ({ ...f, precio: Number(f.precio) }) as ProductoCatalogo);
}

export async function obtenerFicha(codigo: string): Promise<FichaCatalogo | null> {
  "use cache";
  cacheLife(VIGENCIA);
  cacheTag(ETIQUETA_CATALOGO);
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
  cacheLife(VIGENCIA);
  cacheTag(ETIQUETA_CATALOGO);
  return agrupar(await obtenerProductos(), hoySV());
}
