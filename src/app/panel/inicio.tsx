"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChartColumn, ChevronRight, DatabaseBackup, FileSpreadsheet, Gem, ScanLine, ShoppingBag, Tag, Wallet, type LucideIcon } from "lucide-react";
import { useAlVolver } from "@/lib/al-volver";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { formatearDolares, formatearFechaLarga, saludo } from "@/lib/formato";
import { usePerfil } from "./sesion";

type ResumenHoy = { total: string; ventas: number };

export function Inicio() {
  const perfil = usePerfil();
  const [resumen, setResumen] = useState<ResumenHoy | null>(null);
  const [apartados, setApartados] = useState<{ total: number; vencidos: number } | null>(null);

  const ultimaCarga = useRef(0);

  const cargar = useCallback(() => {
    if (!perfil) return;
    const carga = ++ultimaCarga.current;
    supabaseNavegador()
      .rpc("resumen_caja")
      .then(({ data, error }) => {
        if (error) {
          if (esErrorDeRed(error)) reportarFalloDeRed();
          return;
        }
        reportarExito();
        const r = data as { total_ventas: number | string; num_ventas: number };
        if (carga === ultimaCarga.current) setResumen({ total: formatearDolares(r.total_ventas), ventas: r.num_ventas });
      });
    supabaseNavegador()
      .from("apartados")
      .select("expira_en, estado")
      .in("estado", ["pendiente", "confirmado"])
      .then(({ data }) => {
        if (carga !== ultimaCarga.current || !data) return;
        const ahora = Date.now();
        const vencidos = data.filter((a) => a.estado === "pendiente" && new Date(a.expira_en).getTime() <= ahora).length;
        setApartados({ total: data.length - vencidos, vencidos });
      });
  }, [perfil]);

  useEffect(cargar, [cargar]);
  useAlVolver(cargar);

  if (!perfil) return null;

  // Después del guard: en el prerender (sin sesión) nunca se evalúa la hora.
  const ahora = new Date();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-lg text-tinta-suave">{formatearFechaLarga(ahora)}</p>
          <h1 className="font-marca text-4xl font-semibold text-cafe">
            {saludo(ahora)}, {perfil.nombre}
          </h1>
        </div>
        <p className="rounded-2xl bg-oro-claro px-5 py-3 text-xl" aria-live="polite">
          Hoy:{" "}
          {resumen ? (
            <>
              <strong className="font-semibold">{resumen.total}</strong> en {resumen.ventas}{" "}
              {resumen.ventas === 1 ? "venta" : "ventas"}
            </>
          ) : (
            <span className="text-tinta-suave">…</span>
          )}
        </p>
      </section>

      <nav aria-label="Acciones principales" className="grid flex-1 grid-cols-2 gap-4 landscape:md:grid-cols-3">
        <BotonPrincipal
          href="/panel/vender"
          icono={ScanLine}
          titulo="Vender"
          detalle="Escanear y cobrar"
          destacado
        />
        <BotonPrincipal href="/panel/productos" icono={Gem} titulo="Productos" detalle="Buscar, precios y stock" />
        <BotonPrincipal href="/panel/caja" icono={Wallet} titulo="Caja" detalle="Ventas del día y cierre" />
      </nav>

      <Link
        href="/panel/apartados"
        className={`flex min-h-16 items-center gap-4 rounded-3xl border px-6 py-3 active:bg-oro-claro ${
          apartados?.total || apartados?.vencidos ? "border-oro bg-oro-claro text-cafe" : "border-borde bg-superficie text-cafe"
        }`}
      >
        <ShoppingBag aria-hidden className="size-8 shrink-0 text-oro" strokeWidth={1.5} />
        <span className="flex-1 text-lg">
          <span className="font-semibold">Apartados de la web</span>
          <span className="text-tinta-suave">
            {" · "}
            {!apartados
              ? "…"
              : apartados.total === 0 && apartados.vencidos === 0
                ? "ninguno pendiente"
                : [
                    apartados.total && `${apartados.total} por entregar`,
                    apartados.vencidos && `${apartados.vencidos} vencido${apartados.vencidos > 1 ? "s" : ""}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-7 shrink-0 text-tinta-suave" />
      </Link>

      {perfil.esGestor && (
        <Link
          href="/panel/resumen"
          className="flex min-h-20 items-center gap-4 rounded-3xl border border-borde bg-superficie px-6 py-4 text-cafe shadow-sm active:bg-oro-claro"
        >
          <ChartColumn aria-hidden className="size-10 shrink-0 text-oro" strokeWidth={1.5} />
          <span className="flex-1">
            <span className="block font-marca text-2xl font-semibold">Resumen del negocio</span>
            <span className="text-lg text-tinta-suave">Lo más vendido, qué reponer, qué está quieto y consejos</span>
          </span>
          <ChevronRight aria-hidden className="size-7 shrink-0 text-tinta-suave" />
        </Link>
      )}

      {perfil.esGestor && (
        <nav aria-label="Más" className="grid gap-3 sm:grid-cols-3">
          <EnlaceSecundario href="/panel/etiquetas" icono={Tag} titulo="Etiquetas" detalle="Imprimir con QR" />
          <EnlaceSecundario href="/panel/exportar" icono={DatabaseBackup} titulo="Exportar y respaldos" detalle="Bajar todo a Excel" />
          <EnlaceSecundario href="/panel/importar" icono={FileSpreadsheet} titulo="Importar" detalle="Inventario desde Excel" />
        </nav>
      )}
    </div>
  );
}

function EnlaceSecundario({ href, icono: Icono, titulo, detalle }: { href: string; icono: LucideIcon; titulo: string; detalle: string }) {
  return (
    <Link href={href} className="flex min-h-16 items-center gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3 text-cafe active:bg-oro-claro">
      <Icono aria-hidden className="size-7 shrink-0 text-oro" strokeWidth={1.5} />
      <span>
        <span className="block text-lg font-semibold">{titulo}</span>
        <span className="text-tinta-suave">{detalle}</span>
      </span>
    </Link>
  );
}

function BotonPrincipal({
  href,
  icono: Icono,
  titulo,
  detalle,
  destacado = false,
}: {
  href: string;
  icono: LucideIcon;
  titulo: string;
  detalle: string;
  destacado?: boolean;
}) {
  return (
    <Link
      href={href}
      className={[
        "flex min-h-40 flex-col items-center justify-center gap-3 rounded-3xl border p-6 text-center shadow-sm transition-transform active:scale-[0.98] md:min-h-64",
        destacado
          ? "col-span-2 border-oro-oscuro bg-oro-oscuro text-white active:bg-cafe landscape:md:col-span-1"
          : "border-borde bg-superficie text-cafe active:bg-oro-claro",
      ].join(" ")}
    >
      <Icono aria-hidden className="size-16" strokeWidth={1.5} />
      <span className="font-marca text-3xl font-semibold sm:text-4xl">{titulo}</span>
      <span className={destacado ? "text-lg text-white/90" : "text-lg text-tinta-suave"}>{detalle}</span>
    </Link>
  );
}
