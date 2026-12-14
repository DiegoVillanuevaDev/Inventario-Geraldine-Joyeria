"use client";

import type JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types";
import type { TareaFoto } from "./fotos";

/** Original guardado en el bucket privado: lado mayor y calidad WebP. */
const ORIGINAL = { lado: 1600, calidad: 0.82 };
/** Copia pública del catálogo (bucket "catalogo"). */
const CATALOGO = { lado: 1200, calidad: 0.8 };
const EN_PARALELO = 4;

export type ResultadoFotos = {
  subidas: number;
  publicadas: number;
  fallidas: { codigo: string; archivo: string; motivo: string }[];
};

type Imagen = { blob: Blob; ancho: number; alto: number };

/** Redimensiona (sin agrandar) y convierte a WebP. Respeta la orientación EXIF. */
async function comprimir(bitmap: ImageBitmap, lado: number, calidad: number): Promise<Imagen> {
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

function tipoPorExtension(nombre: string) {
  if (/\.png$/i.test(nombre)) return "image/png";
  if (/\.webp$/i.test(nombre)) return "image/webp";
  return "image/jpeg";
}

/**
 * Sube las fotos del plan: comprime cada una, guarda el original en
 * "productos", la copia pública en "catalogo" (si corresponde) y registra la
 * fila en producto_fotos. Una foto que falla no detiene a las demás.
 */
export async function subirFotos(
  supabase: SupabaseClient<Database>,
  zip: JSZip,
  tareas: TareaFoto[],
  productoIdPorCodigo: ReadonlyMap<string, string>,
  alProgresar: (hechas: number, total: number) => void,
): Promise<ResultadoFotos> {
  const resultado: ResultadoFotos = { subidas: 0, publicadas: 0, fallidas: [] };
  let hechas = 0;
  let siguiente = 0;

  async function procesar(tarea: TareaFoto) {
    const productoId = productoIdPorCodigo.get(tarea.codigo);
    if (!productoId) throw new Error("El producto no existe en el sistema");

    const entrada = zip.file(tarea.entradaZip);
    if (!entrada) throw new Error("No está en el .zip");
    const datos = await entrada.async("arraybuffer");
    const bitmap = await createImageBitmap(new Blob([datos], { type: tipoPorExtension(tarea.entradaZip) }), {
      imageOrientation: "from-image",
    });

    try {
      const original = await comprimir(bitmap, ORIGINAL.lado, ORIGINAL.calidad);
      await reintentar(() =>
        supabase.storage.from("productos").upload(tarea.ruta, original.blob, {
          contentType: "image/webp",
          upsert: true,
          cacheControl: "31536000",
        }),
      );

      const id = crypto.randomUUID();
      let rutaCatalogo: string | null = null;
      if (tarea.publica) {
        const copia = await comprimir(bitmap, CATALOGO.lado, CATALOGO.calidad);
        rutaCatalogo = `${tarea.codigo}/${id}.webp`;
        await reintentar(() =>
          supabase.storage.from("catalogo").upload(rutaCatalogo!, copia.blob, {
            contentType: "image/webp",
            upsert: true,
            cacheControl: "31536000",
          }),
        );
      }

      const { error } = await supabase.from("producto_fotos").upsert(
        {
          id,
          producto_id: productoId,
          ruta: tarea.ruta,
          orden: tarea.orden,
          publica: tarea.publica,
          ruta_catalogo: rutaCatalogo,
          origen: "importacion",
          ancho: original.ancho,
          alto: original.alto,
        },
        { onConflict: "ruta", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);

      resultado.subidas++;
      if (tarea.publica) resultado.publicadas++;
    } finally {
      bitmap.close();
    }
  }

  async function trabajador() {
    while (siguiente < tareas.length) {
      const tarea = tareas[siguiente++];
      try {
        await procesar(tarea);
      } catch (e) {
        resultado.fallidas.push({
          codigo: tarea.codigo,
          archivo: tarea.archivo,
          motivo: e instanceof Error ? e.message : String(e),
        });
      }
      hechas++;
      alProgresar(hechas, tareas.length);
    }
  }

  alProgresar(0, tareas.length);
  await Promise.all(Array.from({ length: Math.min(EN_PARALELO, tareas.length) }, trabajador));
  return resultado;
}

/** Un reintento ante fallos de red o del servidor (no ante errores de permisos). */
async function reintentar(subir: () => Promise<{ error: { message: string } | null }>) {
  let { error } = await subir();
  if (error && !/permission|policy|unauthorized|not allowed|row-level/i.test(error.message)) {
    await new Promise((r) => setTimeout(r, 1500));
    ({ error } = await subir());
  }
  if (error) throw new Error(error.message);
}
