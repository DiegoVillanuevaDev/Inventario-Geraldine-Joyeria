"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types";

/** Original guardado en el bucket privado "productos": lado mayor y calidad WebP. */
export const ORIGINAL = { lado: 1600, calidad: 0.82 };
/** Copia pública del catálogo web (bucket "catalogo"). */
export const CATALOGO = { lado: 1200, calidad: 0.8 };

export type Imagen = { blob: Blob; ancho: number; alto: number };
type Cliente = SupabaseClient<Database>;

/** Redimensiona (sin agrandar) y convierte a WebP. */
export async function comprimir(bitmap: ImageBitmap, lado: number, calidad: number): Promise<Imagen> {
  const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);
  const lienzo = new OffscreenCanvas(ancho, alto);
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no puede procesar imágenes");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, ancho, alto);
  const blob = await lienzo.convertToBlob({ type: "image/webp", quality: calidad });
  if (blob.type !== "image/webp") throw new Error("El navegador no genera WebP");
  return { blob, ancho, alto };
}

/** Abre una imagen respetando la orientación de la cámara (EXIF). */
export function abrirImagen(datos: Blob): Promise<ImageBitmap> {
  return createImageBitmap(datos, { imageOrientation: "from-image" });
}

const SUBIDA = { contentType: "image/webp", upsert: true, cacheControl: "31536000" } as const;

export type FotoProducto = {
  id: string;
  producto_id: string;
  ruta: string;
  orden: number;
  publica: boolean;
  ruta_catalogo: string | null;
};

/**
 * Foto nueva tomada o elegida en la tablet: se comprime, se sube al bucket
 * privado (y al catálogo si es pública) y se registra al final del orden.
 */
export async function agregarFoto(
  supabase: Cliente,
  archivo: Blob,
  producto: { id: string; codigo: string },
  opciones: { orden: number; publica: boolean },
): Promise<void> {
  const bitmap = await abrirImagen(archivo);
  try {
    const id = crypto.randomUUID();
    const original = await comprimir(bitmap, ORIGINAL.lado, ORIGINAL.calidad);
    const ruta = `${producto.codigo}/${id}.webp`;
    const subida = await supabase.storage.from("productos").upload(ruta, original.blob, SUBIDA);
    if (subida.error) throw new Error(subida.error.message);

    let rutaCatalogo: string | null = null;
    if (opciones.publica) {
      const copia = await comprimir(bitmap, CATALOGO.lado, CATALOGO.calidad);
      rutaCatalogo = `${producto.codigo}/${id}.webp`;
      const pub = await supabase.storage.from("catalogo").upload(rutaCatalogo, copia.blob, SUBIDA);
      if (pub.error) throw new Error(pub.error.message);
    }

    const { error } = await supabase.from("producto_fotos").insert({
      id,
      producto_id: producto.id,
      ruta,
      orden: opciones.orden,
      publica: opciones.publica,
      ruta_catalogo: rutaCatalogo,
      origen: "manual",
      ancho: original.ancho,
      alto: original.alto,
    });
    if (error) {
      await supabase.storage.from("productos").remove([ruta]);
      if (rutaCatalogo) await supabase.storage.from("catalogo").remove([rutaCatalogo]);
      throw new Error(error.message);
    }
  } finally {
    bitmap.close();
  }
}

/**
 * Publica o despublica una foto en el catálogo web. Publicar crea la copia
 * pública a partir del original; despublicar la borra. Nunca deja la fila
 * diciendo una cosa y el bucket otra (v_fotos_por_sincronizar lo vigila).
 */
export async function cambiarPublica(supabase: Cliente, foto: FotoProducto, codigo: string, publica: boolean): Promise<void> {
  if (publica) {
    const descarga = await supabase.storage.from("productos").download(foto.ruta);
    if (descarga.error || !descarga.data) throw new Error(descarga.error?.message ?? "No se pudo leer la foto");
    const bitmap = await abrirImagen(descarga.data);
    try {
      const copia = await comprimir(bitmap, CATALOGO.lado, CATALOGO.calidad);
      const ruta = `${codigo}/${foto.id}.webp`;
      const pub = await supabase.storage.from("catalogo").upload(ruta, copia.blob, SUBIDA);
      if (pub.error) throw new Error(pub.error.message);
      const { error } = await supabase.from("producto_fotos").update({ publica: true, ruta_catalogo: ruta }).eq("id", foto.id);
      if (error) throw new Error(error.message);
    } finally {
      bitmap.close();
    }
  } else {
    const { error } = await supabase.from("producto_fotos").update({ publica: false, ruta_catalogo: null }).eq("id", foto.id);
    if (error) throw new Error(error.message);
    if (foto.ruta_catalogo) await supabase.storage.from("catalogo").remove([foto.ruta_catalogo]);
  }
}

/** Borra la foto (fila y archivos). */
export async function borrarFoto(supabase: Cliente, foto: FotoProducto): Promise<void> {
  const { error } = await supabase.from("producto_fotos").delete().eq("id", foto.id);
  if (error) throw new Error(error.message);
  await borrarArchivos(supabase, [foto]);
}

/** Borra de los buckets los archivos de fotos que ya no están registradas. */
export async function borrarArchivos(supabase: Cliente, fotos: { ruta: string; ruta_catalogo: string | null }[]): Promise<void> {
  if (fotos.length === 0) return;
  await supabase.storage.from("productos").remove(fotos.map((f) => f.ruta));
  const publicas = fotos.flatMap((f) => (f.ruta_catalogo ? [f.ruta_catalogo] : []));
  if (publicas.length) await supabase.storage.from("catalogo").remove(publicas);
}

/** Guarda el orden (0 = principal) de las fotos que cambiaron de posición. */
export async function guardarOrden(supabase: Cliente, fotos: FotoProducto[]): Promise<void> {
  const cambios = fotos.map((f, i) => ({ f, i })).filter(({ f, i }) => f.orden !== i);
  for (const { f, i } of cambios) {
    const { error } = await supabase.from("producto_fotos").update({ orden: i }).eq("id", f.id);
    if (error) throw new Error(error.message);
  }
}
