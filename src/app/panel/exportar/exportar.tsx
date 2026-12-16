"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, DatabaseBackup, Download, Gem, Receipt, ShieldCheck, type LucideIcon } from "lucide-react";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { csv, hojaInventario, hojaMovimientos, hojasVentas, libroXlsx, type Hoja, type MovimientoExportar, type ProductoExportar, type VentaExportar } from "@/lib/exportar/hojas";
import { formatearDia, hoySV, sumarDias } from "@/lib/formato";
import { BUCKET_RESPALDOS, leerRespaldo, libroRespaldo, nombreRespaldo } from "@/lib/respaldo/respaldo";
import { finMes, inicioMes, nombreMes, sumarMeses } from "@/lib/resumen/analisis";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { todas } from "@/lib/supabase/todas";
import { COLUMNAS_PRODUCTO } from "../productos/datos";
import { usePerfil } from "../sesion";

type Formato = "xlsx" | "csv";
type Tarea = "inventario" | "ventas" | "movimientos" | "respaldo";
type Respaldo = { nombre: string; dia: string; tamano: number };

const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function descargar(contenido: Uint8Array | string, nombre: string, tipo: string) {
  const parte = typeof contenido === "string" ? contenido : (contenido as Uint8Array<ArrayBuffer>);
  const url = URL.createObjectURL(new Blob([parte], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const tamano = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

export function ExportarPagina() {
  const perfil = usePerfil();
  if (!perfil) return null;
  if (!perfil.esGestor) return <p className="p-10 text-center text-xl text-tinta-suave">Solo la dueña o un admin puede exportar.</p>;
  return <Exportar />;
}

function Exportar() {
  const hoy = hoySV();
  const [mes, setMes] = useState(inicioMes(hoy));
  const [todo, setTodo] = useState(false);
  const [formato, setFormato] = useState<Formato>("xlsx");
  const [ocupado, setOcupado] = useState<Tarea | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respaldos, setRespaldos] = useState<Respaldo[] | null>(null);

  const desde = todo ? "2000-01-01" : mes;
  const hasta = todo ? hoy : finMes(mes);
  const periodo = todo ? "todo" : mes.slice(0, 7);
  const textoPeriodo = todo ? "todo el historial" : nombreMes(mes).toLowerCase();

  const cargarRespaldos = useCallback(async () => {
    const { data, error } = await supabaseNavegador()
      .storage.from(BUCKET_RESPALDOS)
      .list("", { limit: 100, sortBy: { column: "name", order: "desc" } });
    if (error) {
      setRespaldos([]);
      return;
    }
    setRespaldos(
      (data ?? [])
        .map((a) => ({ nombre: a.name, dia: /(\d{4}-\d{2}-\d{2})/.exec(a.name)?.[1] ?? "", tamano: Number(a.metadata?.size ?? 0) }))
        .filter((r) => r.dia),
    );
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargarRespaldos();
  }, [cargarRespaldos]);

  async function ejecutar(tarea: Tarea, trabajo: () => Promise<string>) {
    setOcupado(tarea);
    setAviso(null);
    setError(null);
    try {
      const mensaje = await trabajo();
      reportarExito();
      setAviso(mensaje);
    } catch (e) {
      if (esErrorDeRed(e)) reportarFalloDeRed();
      setError(esErrorDeRed(e) ? "Sin conexión. Vuelve a intentarlo." : "No se pudo crear el archivo.");
    } finally {
      setOcupado(null);
    }
  }

  function guardar(hojas: Hoja[], base: string) {
    if (formato === "xlsx") descargar(libroXlsx(hojas), `${base}.xlsx`, TIPO_XLSX);
    else descargar(csv(hojas[hojas.length > 1 ? 1 : 0]), `${base}.csv`, "text/csv;charset=utf-8");
  }

  const inventario = () =>
    ejecutar("inventario", async () => {
      const productos = await todas<ProductoExportar>((d, h) =>
        supabaseNavegador().from("v_productos").select(COLUMNAS_PRODUCTO).order("codigo").range(d, h).overrideTypes<ProductoExportar[], { merge: false }>(),
      );
      guardar([hojaInventario(productos)], `inventario-${hoy}`);
      return `Inventario descargado: ${productos.length} productos.`;
    });

  const ventas = () =>
    ejecutar("ventas", async () => {
      const filas = await todas<VentaExportar>((d, h) =>
        supabaseNavegador()
          .from("ventas")
          .select(
            "numero, fecha, subtotal, descuento_total, total, estado, origen, canal, nota, motivo_anulacion, venta_items(codigo, nombre, cantidad, precio_unitario, costo_unitario, descuento, total_linea), venta_pagos(metodo, monto)",
          )
          .gte("dia", desde)
          .lte("dia", hasta)
          .order("numero")
          .range(d, h)
          .overrideTypes<VentaExportar[], { merge: false }>(),
      );
      guardar(hojasVentas(filas), `ventas-${periodo}`);
      return `Ventas de ${textoPeriodo} descargadas: ${filas.length} ${filas.length === 1 ? "venta" : "ventas"}.`;
    });

  const movimientos = () =>
    ejecutar("movimientos", async () => {
      const filas = await todas<MovimientoExportar>((d, h) =>
        supabaseNavegador()
          .from("movimientos_inventario")
          .select("fecha, tipo, cantidad, costo_unitario, motivo, productos(codigo, nombre), ventas(numero)")
          .gte("fecha", `${desde}T00:00:00-06:00`)
          .lt("fecha", `${sumarDias(hasta, 1)}T00:00:00-06:00`)
          .order("id")
          .range(d, h)
          .overrideTypes<MovimientoExportar[], { merge: false }>(),
      );
      guardar([hojaMovimientos(filas)], `movimientos-${periodo}`);
      return `Movimientos de ${textoPeriodo} descargados: ${filas.length}.`;
    });

  const respaldo = () =>
    ejecutar("respaldo", async () => {
      const datos = await leerRespaldo(supabaseNavegador());
      descargar(await libroRespaldo(datos), nombreRespaldo(hoy), TIPO_XLSX);
      return "Respaldo descargado. Guárdalo también en Drive o mándatelo por correo.";
    });

  async function bajarRespaldo(r: Respaldo) {
    const { data, error } = await supabaseNavegador().storage.from(BUCKET_RESPALDOS).createSignedUrl(r.nombre, 120, { download: r.nombre });
    if (error || !data) {
      setError("No se pudo bajar el respaldo.");
      return;
    }
    const enlace = document.createElement("a");
    enlace.href = data.signedUrl;
    enlace.click();
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-center gap-2">
        <Link href="/panel" aria-label="Volver al inicio" className="flex size-12 shrink-0 items-center justify-center rounded-xl active:bg-oro-claro">
          <ChevronLeft className="size-7" />
        </Link>
        <h1 className="font-marca text-3xl font-semibold text-cafe">Exportar y respaldos</h1>
      </div>

      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-lg text-peligro">{error}</p>}
      {aviso && (
        <p role="status" className="rounded-2xl bg-exito-claro p-4 text-lg text-exito">
          {aviso}
        </p>
      )}

      <section aria-labelledby="titulo-bajar" className="flex flex-col gap-4 rounded-3xl border border-borde bg-superficie p-4 sm:p-6">
        <h2 id="titulo-bajar" className="font-marca text-2xl font-semibold text-cafe">
          Bajar a Excel
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <div className={`flex items-center gap-1 rounded-2xl border border-borde bg-white p-1 ${todo ? "opacity-40" : ""}`}>
            <button type="button" disabled={todo} onClick={() => setMes(sumarMeses(mes, -1))} aria-label="Mes anterior" className="flex size-12 items-center justify-center rounded-xl active:bg-oro-claro">
              <ChevronLeft className="size-6" />
            </button>
            <span className="min-w-44 text-center text-xl font-semibold">{nombreMes(mes)}</span>
            <button
              type="button"
              disabled={todo || mes >= inicioMes(hoy)}
              onClick={() => setMes(sumarMeses(mes, 1))}
              aria-label="Mes siguiente"
              className="flex size-12 items-center justify-center rounded-xl active:bg-oro-claro disabled:opacity-30"
            >
              <ChevronRight className="size-6" />
            </button>
          </div>
          <label className="flex min-h-12 items-center gap-3 text-lg">
            <input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} className="size-6 accent-oro" />
            Todo el historial
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-lg">
          <span className="text-tinta-suave">Formato:</span>
          {(["xlsx", "csv"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={formato === f}
              onClick={() => setFormato(f)}
              className={`min-h-12 rounded-xl border-2 px-4 ${formato === f ? "border-oro bg-oro-claro font-semibold" : "border-borde bg-white"}`}
            >
              {f === "xlsx" ? "Excel" : "CSV"}
            </button>
          ))}
          {formato === "csv" && <span className="text-tinta-suave">Una sola tabla (en ventas: los productos vendidos).</span>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tarjeta icono={Gem} titulo="Inventario" detalle="Todos los productos: stock, precio, costo y cuánto vale." nota="Hoy" ocupado={ocupado === "inventario"} deshabilitado={!!ocupado} onClick={() => void inventario()} />
          <Tarjeta icono={Receipt} titulo="Ventas" detalle="Cada venta y cada producto vendido, con su ganancia." nota={todo ? "Todo" : nombreMes(mes)} ocupado={ocupado === "ventas"} deshabilitado={!!ocupado} onClick={() => void ventas()} />
          <Tarjeta icono={ArrowLeftRight} titulo="Movimientos" detalle="Entradas, ventas, ajustes y anulaciones del inventario." nota={todo ? "Todo" : nombreMes(mes)} ocupado={ocupado === "movimientos"} deshabilitado={!!ocupado} onClick={() => void movimientos()} />
        </div>
      </section>

      <section aria-labelledby="titulo-respaldo" className="flex flex-col gap-4 rounded-3xl border border-borde bg-superficie p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck aria-hidden className="size-9 shrink-0 text-exito" strokeWidth={1.5} />
          <div>
            <h2 id="titulo-respaldo" className="font-marca text-2xl font-semibold text-cafe">
              Respaldos
            </h2>
            <p className="text-lg text-tinta-suave">
              Toda la información de la tienda en un Excel (productos, ventas, caja, movimientos…). Las fotos no van en el respaldo.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void respaldo()}
          disabled={!!ocupado}
          className="flex min-h-16 items-center justify-center gap-3 rounded-2xl bg-oro-oscuro px-6 text-xl font-semibold text-white active:bg-cafe disabled:opacity-50"
        >
          <DatabaseBackup aria-hidden className="size-7" />
          {ocupado === "respaldo" ? "Creando respaldo…" : "Descargar respaldo completo ahora"}
        </button>

        <div>
          <h3 className="mb-2 text-lg font-semibold">Automáticos (uno cada noche)</h3>
          {respaldos === null ? (
            <p className="text-tinta-suave">Cargando…</p>
          ) : respaldos.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-borde p-4 text-lg text-tinta-suave">
              Todavía no hay. Se crean solos cada noche (1 a. m.) cuando la app esté publicada, y se guardan los últimos 90 días.
            </p>
          ) : (
            <ul className="divide-y divide-borde rounded-2xl border border-borde bg-white">
              {respaldos.slice(0, 14).map((r) => (
                <li key={r.nombre}>
                  <button type="button" onClick={() => void bajarRespaldo(r)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-lg active:bg-oro-claro">
                    <span className="flex-1">{r.dia === hoy ? "Hoy" : formatearDia(r.dia)}</span>
                    <span className="text-tinta-suave">{tamano(r.tamano)}</span>
                    <Download aria-hidden className="size-6 text-oro" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {respaldos && respaldos.length > 14 && <p className="mt-2 text-tinta-suave">Hay {respaldos.length} respaldos guardados; se muestran los 14 más recientes.</p>}
        </div>
      </section>
    </div>
  );
}

function Tarjeta({
  icono: Icono,
  titulo,
  detalle,
  nota,
  ocupado,
  deshabilitado,
  onClick,
}: {
  icono: LucideIcon;
  titulo: string;
  detalle: string;
  nota: string;
  ocupado: boolean;
  deshabilitado: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={deshabilitado}
      className="flex min-h-40 flex-col items-start gap-2 rounded-2xl border border-borde bg-white p-4 text-left active:bg-oro-claro disabled:opacity-60"
    >
      <span className="flex w-full items-center gap-2">
        <Icono aria-hidden className="size-7 text-oro" strokeWidth={1.5} />
        <span className="flex-1 text-xl font-semibold text-cafe">{titulo}</span>
        <span className="whitespace-nowrap rounded-full bg-oro-claro px-2 text-sm">{nota}</span>
      </span>
      <span className="flex-1 text-tinta-suave">{detalle}</span>
      <span className="flex items-center gap-2 text-lg font-semibold text-oro-oscuro">
        <Download aria-hidden className="size-5" /> {ocupado ? "Preparando…" : "Descargar"}
      </span>
    </button>
  );
}
