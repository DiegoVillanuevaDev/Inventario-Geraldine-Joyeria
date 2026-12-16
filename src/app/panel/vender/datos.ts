"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAlVolver } from "@/lib/al-volver";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { todas } from "@/lib/supabase/todas";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import type { ProductoVenta } from "@/lib/venta/carrito";
import type { DatosTienda } from "@/lib/venta/recibo";

const COLUMNAS = "id, codigo, nombre, precio_venta, es_grupal, disponible, reservado, estado, foto_principal, categoria_nombre, modelo_nombre";

type FilaProducto = {
  id: string | null;
  codigo: string | null;
  nombre: string | null;
  precio_venta: number | string | null;
  es_grupal: boolean | null;
  disponible: number | null;
  reservado: number | null;
  estado: string | null;
  foto_principal: string | null;
  categoria_nombre: string | null;
  modelo_nombre: string | null;
};

function aProducto(f: FilaProducto): ProductoVenta {
  return {
    id: f.id!,
    codigo: f.codigo!,
    nombre: f.nombre ?? f.codigo!,
    precio_venta: Number(f.precio_venta ?? 0),
    es_grupal: Boolean(f.es_grupal),
    disponible: f.disponible ?? 0,
    reservado: f.reservado ?? 0,
    estado: f.estado === "archivado" ? "archivado" : "activo",
    foto_principal: f.foto_principal,
    categoria_nombre: f.categoria_nombre,
    modelo_nombre: f.modelo_nombre,
  };
}

/**
 * Todo el catálogo en memoria (unos cientos de productos): la búsqueda es
 * instantánea y no depende de la red. Se recarga después de cada venta para
 * tener el stock al día.
 */
export function useCatalogo() {
  const [productos, setProductos] = useState<ProductoVenta[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const filas = await todas<FilaProducto>((d, h) =>
        supabaseNavegador().from("v_productos").select(COLUMNAS).order("codigo").range(d, h),
      );
      reportarExito();
      setProductos(filas.filter((f) => f.id && f.codigo).map(aProducto));
      setError(null);
    } catch (e) {
      if (esErrorDeRed(e)) reportarFalloDeRed();
      setError("No se pudieron cargar los productos.");
    }
  }, []);

  useEffect(() => {
    // Carga inicial: el setState ocurre al terminar la consulta, no aquí.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [recargar]);
  useAlVolver(() => void recargar());

  const porCodigo = useMemo(() => new Map((productos ?? []).map((p) => [p.codigo, p])), [productos]);
  const porId = useMemo(() => new Map((productos ?? []).map((p) => [p.id, p])), [productos]);

  return { productos, error, recargar, porCodigo, porId };
}

const FOTO_VALE_SEG = 3600;
const RENOVAR_FOTO_MS = 50 * 60_000;

/** URLs firmadas (1 h) de las fotos privadas que se están mostrando; se renuevan antes de vencer. */
export function useMiniaturas(rutas: (string | null)[]) {
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  /** Cuándo se pidió cada una. */
  const pedidas = useRef(new Map<string, number>());
  const clave = [...new Set(rutas.filter(Boolean))].join("|");

  const pedir = useCallback(() => {
    const ahora = Date.now();
    const faltan = clave.split("|").filter((r) => r && ahora - (pedidas.current.get(r) ?? 0) > RENOVAR_FOTO_MS);
    if (faltan.length === 0) return;
    faltan.forEach((r) => pedidas.current.set(r, ahora));
    supabaseNavegador()
      .storage.from("productos")
      .createSignedUrls(faltan, FOTO_VALE_SEG)
      .then(({ data }) => {
        if (!data) {
          faltan.forEach((r) => pedidas.current.delete(r));
          return;
        }
        setUrls((previas) => {
          const nuevas = new Map(previas);
          for (const d of data) if (d.path && d.signedUrl) nuevas.set(d.path, d.signedUrl);
          return nuevas;
        });
      });
  }, [clave]);

  useEffect(() => {
    pedir();
    const t = setInterval(pedir, 5 * 60_000);
    return () => clearInterval(t);
  }, [pedir]);
  useAlVolver(pedir);

  return urls;
}

/** Nombre, Instagram y WhatsApp de la tienda (tabla configuracion), para el recibo. */
export function useTienda(): DatosTienda {
  const [tienda, setTienda] = useState<DatosTienda>({ nombre: "Geraldine Joyería y Accesorios", instagram: "@gerycollection.sv" });
  useEffect(() => {
    supabaseNavegador()
      .from("configuracion")
      .select("clave, valor")
      .in("clave", ["tienda_nombre", "tienda_instagram", "tienda_whatsapp"])
      .then(({ data }) => {
        if (!data) return;
        const v = Object.fromEntries(data.map((c) => [c.clave, typeof c.valor === "string" ? c.valor : null]));
        setTienda((t) => ({
          nombre: v.tienda_nombre ?? t.nombre,
          instagram: v.tienda_instagram ? `@${v.tienda_instagram.replace(/^@/, "")}` : t.instagram,
          whatsapp: v.tienda_whatsapp ?? null,
        }));
      });
  }, []);
  return tienda;
}
