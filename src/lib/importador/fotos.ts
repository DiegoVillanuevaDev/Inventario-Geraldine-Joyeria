import type { Problema, ProductoImportable } from "./tipos";

/** Una foto por subir: del .zip al bucket "productos" (y "catalogo" si es pública). */
export type TareaFoto = {
  codigo: string;
  /** Nombre del archivo tal como viene en el .zip (con su carpeta, si tiene). */
  entradaZip: string;
  /** Nombre como aparece en la columna Foto. */
  archivo: string;
  orden: number;
  publica: boolean;
  /** Ruta del original comprimido en el bucket privado "productos". */
  ruta: string;
};

export type PlanFotos = {
  tareas: TareaFoto[];
  problemas: Problema[];
  /** Fotos que ya estaban subidas (se saltan). */
  yaSubidas: number;
};

const EXTENSIONES = /\.(jpe?g|png|webp|heic)$/i;

/** Nombre base sin carpetas: "Fotos/ARE-001.jpg" → "ARE-001.jpg". */
export function nombreBase(ruta: string): string {
  return ruta.split(/[\\/]/).pop() ?? ruta;
}

/** Ruta en el bucket privado: ARE-001 + "ARE-001-1.jpg" → "ARE-001/ARE-001-1.webp". */
export function rutaOriginal(codigo: string, archivo: string): string {
  const sinExtension = nombreBase(archivo).replace(/\.[^.]+$/, "");
  const limpio = sinExtension.replace(/[^A-Za-z0-9._-]+/g, "_");
  return `${codigo}/${limpio}.webp`;
}

/**
 * Cruza la columna Foto con los archivos del .zip.
 * - Fotos referenciadas que no están en el zip → advertencia.
 * - Archivos del zip que ningún producto menciona → advertencia.
 * - Fotos cuya ruta ya está registrada → se saltan (re-importar es seguro).
 */
export function planificarFotos(
  productos: Pick<ProductoImportable, "codigo" | "fotos" | "publicar_fotos">[],
  entradasZip: string[],
  rutasYaSubidas: ReadonlySet<string> = new Set(),
): PlanFotos {
  const problemas: Problema[] = [];
  const porNombre = new Map<string, string>();
  for (const entrada of entradasZip) {
    const base = nombreBase(entrada);
    if (entrada.startsWith("__MACOSX/") || base.startsWith(".") || !EXTENSIONES.test(base)) continue;
    const repetida = porNombre.get(base.toLowerCase());
    if (repetida) {
      problemas.push({
        hoja: "Fotos",
        severidad: "advertencia",
        mensaje: `En el .zip hay dos fotos llamadas "${base}" (${repetida} y ${entrada}). Se usa la primera: revisa que sea la correcta.`,
      });
      continue;
    }
    porNombre.set(base.toLowerCase(), entrada);
  }

  const usadas = new Set<string>();
  const tareas: TareaFoto[] = [];
  let yaSubidas = 0;

  for (const p of productos) {
    p.fotos.forEach((archivo, orden) => {
      const clave = nombreBase(archivo).toLowerCase();
      const entrada = porNombre.get(clave) ?? porNombre.get(`${clave}.jpg`) ?? porNombre.get(`${clave}.jpeg`);
      if (!entrada) {
        problemas.push({
          hoja: "Fotos",
          codigo: p.codigo,
          severidad: "advertencia",
          mensaje: `La foto "${archivo}" de ${p.codigo} no está en el .zip.`,
        });
        return;
      }
      usadas.add(entrada);
      const ruta = rutaOriginal(p.codigo, entrada);
      if (rutasYaSubidas.has(ruta)) {
        yaSubidas++;
        return;
      }
      tareas.push({ codigo: p.codigo, entradaZip: entrada, archivo, orden, publica: p.publicar_fotos, ruta });
    });
  }

  for (const entrada of porNombre.values()) {
    if (!usadas.has(entrada)) {
      problemas.push({
        hoja: "Fotos",
        severidad: "advertencia",
        mensaje: `El archivo "${nombreBase(entrada)}" del .zip no aparece en la columna Foto de ningún producto.`,
      });
    }
  }

  return { tareas, problemas, yaSubidas };
}
