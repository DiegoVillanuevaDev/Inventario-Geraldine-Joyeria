import type { MetadataRoute } from "next";
import { obtenerProductos, urlSitio } from "@/lib/catalogo/datos";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = urlSitio();
  const productos = await obtenerProductos();
  return [{ url: `${base}/`, changeFrequency: "daily", priority: 1 }, ...productos.map((p) => ({ url: `${base}/p/${p.codigo}`, changeFrequency: "weekly" as const, priority: 0.7 }))];
}
