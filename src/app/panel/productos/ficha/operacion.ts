import { esErrorDeRed, reportarFalloDeRed } from "@/lib/conexion";
import { supabaseNavegador } from "@/lib/supabase/cliente";

/**
 * Entrada o ajuste de stock que se envió y quedó sin respuesta (sin internet).
 * Se anota en la tablet para preguntarle a la base si se guardó antes de dejar
 * registrar otro: así no se suma dos veces la misma mercadería.
 */
export type OperacionStock = { id: string; productoId: string; texto: string };

/** Envíos que aún esperan respuesta: todavía no hay nada que aclarar. */
const enCurso = new Set<string>();

const clave = (productoId: string) => `gery:stock:v1:${productoId}`;

/** Al enviar. Si la app se cierra a medias, al volver se aclara. */
export function anotarOperacion(op: OperacionStock) {
  enCurso.add(op.id);
  try {
    localStorage.setItem(clave(op.productoId), JSON.stringify(op));
  } catch {}
}

/** Al llegar la respuesta, o al fallar la conexión. */
export function terminarEnvio(id: string) {
  enCurso.delete(id);
}

export function olvidarOperacion(productoId: string) {
  try {
    localStorage.removeItem(clave(productoId));
  } catch {}
}

export function operacionEnDuda(productoId: string): OperacionStock | null {
  try {
    const op = JSON.parse(localStorage.getItem(clave(productoId)) ?? "null") as OperacionStock | null;
    return op?.id ? op : null;
  } catch {
    return null;
  }
}

export type Revision = { estado: "nada" } | { estado: "sin-respuesta" } | { estado: "guardada" | "no-guardada"; texto: string };

const revisiones = new Map<string, Promise<Revision>>();

/**
 * Aclara con la base la operación en duda de este producto, si hay una. Si ya
 * se está aclarando, todos reciben la misma respuesta.
 */
export function revisarOperacion(productoId: string): Promise<Revision> {
  let revision = revisiones.get(productoId);
  if (!revision) {
    revision = revisar(productoId).finally(() => revisiones.delete(productoId));
    revisiones.set(productoId, revision);
  }
  return revision;
}

async function revisar(productoId: string): Promise<Revision> {
  const op = operacionEnDuda(productoId);
  if (!op || enCurso.has(op.id)) return { estado: "nada" };
  const { data, error } = await supabaseNavegador()
    .from("movimientos_inventario")
    .select("id")
    .eq("operacion_id", op.id)
    .limit(1)
    .retry(false);
  if (error) {
    if (esErrorDeRed(error)) reportarFalloDeRed();
    return { estado: "sin-respuesta" };
  }
  olvidarOperacion(productoId);
  return { estado: data.length > 0 ? "guardada" : "no-guardada", texto: op.texto };
}
