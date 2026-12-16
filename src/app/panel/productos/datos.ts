"use client";

import { useCallback, useEffect, useState } from "react";
import { useAlVolver } from "@/lib/al-volver";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { todas } from "@/lib/supabase/todas";
import type { ProductoFicha } from "@/lib/productos/formulario";

// Un solo literal: así supabase-js infiere el tipo de cada columna.
export const COLUMNAS_PRODUCTO =
  "id, codigo, nombre, precio_venta, costo_unitario, es_grupal, modelo_nombre, color, origen, proveedor_nombre, material, tipo_piedra, piedra_nombre, stock_minimo, descripcion, notas, estado, stock_fisico, disponible, stock_bajo, fotos_total, fotos_publicas, foto_principal, visible_web, categoria_nombre, margen_pct, fecha_ingreso";

/** Todos los productos (unos cientos): filtrar y buscar es instantáneo. */
export function useProductos() {
  const [productos, setProductos] = useState<ProductoFicha[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const filas = await todas<ProductoFicha>((d, h) =>
        supabaseNavegador().from("v_productos").select(COLUMNAS_PRODUCTO).order("codigo").range(d, h).overrideTypes<ProductoFicha[], { merge: false }>(),
      );
      reportarExito();
      setProductos(filas);
      setError(null);
    } catch (e) {
      if (esErrorDeRed(e)) reportarFalloDeRed();
      setError("No se pudieron cargar los productos.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void recargar();
  }, [recargar]);
  useAlVolver(() => void recargar());

  return { productos, error, recargar };
}

/** Nombres existentes de modelos y proveedores, para sugerir al escribir. */
export function useSugerencias() {
  const [modelos, setModelos] = useState<string[]>([]);
  const [proveedores, setProveedores] = useState<string[]>([]);
  useEffect(() => {
    const supabase = supabaseNavegador();
    void supabase
      .from("modelos")
      .select("nombre")
      .order("nombre")
      .then(({ data }) => setModelos((data ?? []).map((m) => m.nombre)));
    void supabase
      .from("proveedores")
      .select("nombre")
      .eq("activo", true)
      .order("nombre")
      .then(({ data }) => setProveedores((data ?? []).map((p) => p.nombre)));
  }, []);
  return { modelos, proveedores };
}

/** Mensaje entendible para un error de Supabase al guardar. */
export function mensajeError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "";
  if (esErrorDeRed(error)) return "Sin conexión. Vuelve a intentarlo.";
  if (error.code === "42501") return "Solo la dueña o un admin puede hacer esto.";
  return error.message ?? "No se pudo guardar.";
}
