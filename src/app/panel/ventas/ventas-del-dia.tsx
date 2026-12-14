"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Ban, ChevronLeft, ChevronRight, MessageCircle, ScanLine, X } from "lucide-react";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { guardarDiaEnUrl, useDiaDeUrl } from "@/lib/fecha-url";
import { formatearDia, formatearDolares, formatearHora, hoySV, sumarDias } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { enlaceWhatsApp, nombreMetodo, telefonoValido, textoRecibo, type ResumenVenta } from "@/lib/venta/recibo";
import { useTienda } from "../vender/datos";
import { usePerfil, type Perfil } from "../sesion";

type FilaVenta = {
  id: string;
  numero: number;
  fecha: string;
  total: number | string;
  estado: "completada" | "anulada";
  origen: string;
  venta_items: { codigo: string; nombre: string; cantidad: number }[];
  venta_pagos: { metodo: string }[];
};

const MOTIVOS = ["Error al cobrar", "Devolución", "Cambio de pieza", "Prueba"];

export function VentasDelDia() {
  const perfil = usePerfil();
  const diaUrl = useDiaDeUrl();
  if (!perfil) return null;
  return <Lista perfil={perfil} diaInicial={diaUrl} />;
}

function Lista({ perfil, diaInicial }: { perfil: Perfil; diaInicial: string | null }) {
  const hoy = hoySV();
  const [dia, setDia] = useState(() => diaInicial ?? hoy);
  const [ventas, setVentas] = useState<FilaVenta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);

  const cargar = useCallback(async (d: string) => {
    const { data, error } = await supabaseNavegador()
      .from("ventas")
      .select("id, numero, fecha, total, estado, origen, venta_items(codigo, nombre, cantidad), venta_pagos(metodo)")
      .eq("dia", d)
      .order("numero", { ascending: false });
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setError("No se pudieron cargar las ventas.");
      return;
    }
    reportarExito();
    setError(null);
    setVentas(data as FilaVenta[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargar(dia);
  }, [dia, cargar]);

  const completadas = (ventas ?? []).filter((v) => v.estado === "completada");
  const total = completadas.reduce((s, v) => s + Number(v.total), 0);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-marca text-3xl font-semibold text-cafe">Ventas</h1>
        <Link
          href="/panel/vender"
          className="flex min-h-12 items-center gap-2 rounded-xl bg-oro px-4 text-lg font-semibold text-white active:bg-oro-oscuro"
        >
          <ScanLine className="size-5" /> Vender
        </Link>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-2xl border border-borde bg-superficie p-2">
        <button
          type="button"
          onClick={() => {
            setVentas(null);
            setDia(sumarDias(dia, -1));
            guardarDiaEnUrl(sumarDias(dia, -1));
          }}
          aria-label="Día anterior"
          className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro"
        >
          <ChevronLeft className="size-7" />
        </button>
        <div className="text-center">
          <p className="text-xl font-semibold">{dia === hoy ? "Hoy" : formatearDia(dia)}</p>
          <p className="text-tinta-suave">
            {ventas ? `${completadas.length} ${completadas.length === 1 ? "venta" : "ventas"} · ${formatearDolares(total)}` : "…"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setVentas(null);
            setDia(sumarDias(dia, 1));
            guardarDiaEnUrl(sumarDias(dia, 1));
          }}
          disabled={dia >= hoy}
          aria-label="Día siguiente"
          className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro disabled:opacity-30"
        >
          <ChevronRight className="size-7" />
        </button>
      </div>

      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}

      {ventas && ventas.length === 0 && <p className="py-10 text-center text-xl text-tinta-suave">No hay ventas este día.</p>}

      <ul className="flex flex-col gap-2">
        {(ventas ?? []).map((v) => {
          const anulada = v.estado === "anulada";
          const resumen = v.venta_items.map((i) => (i.cantidad > 1 ? `${i.cantidad}× ${i.nombre}` : i.nombre)).join(", ");
          return (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setAbierta(v.id)}
                className="flex w-full items-center gap-4 rounded-2xl border border-borde bg-superficie p-4 text-left active:bg-oro-claro"
              >
                <span className="flex w-24 shrink-0 flex-col">
                  <span className="font-semibold">V-{String(v.numero).padStart(5, "0")}</span>
                  <span className="text-sm text-tinta-suave">{formatearHora(v.fecha)}</span>
                </span>
                <span className={`min-w-0 flex-1 truncate ${anulada ? "text-tinta-suave line-through" : ""}`}>{resumen}</span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className={`text-xl font-semibold ${anulada ? "text-tinta-suave line-through" : "text-cafe"}`}>
                    {formatearDolares(v.total)}
                  </span>
                  <span className="text-sm text-tinta-suave">
                    {anulada
                      ? "Anulada"
                      : v.origen === "importacion"
                        ? "Importada"
                        : v.venta_pagos[0]
                          ? nombreMetodo(v.venta_pagos[0].metodo)
                          : "Sin pago"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {abierta && (
        <DetalleVenta
          id={abierta}
          puedeAnular={perfil.esGestor}
          alCerrar={() => setAbierta(null)}
          alAnular={() => void cargar(dia)}
        />
      )}
    </div>
  );
}

function DetalleVenta({
  id,
  puedeAnular,
  alCerrar,
  alAnular,
}: {
  id: string;
  puedeAnular: boolean;
  alCerrar: () => void;
  alAnular: () => void;
}) {
  const tienda = useTienda();
  const [venta, setVenta] = useState<ResumenVenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [telefono, setTelefono] = useState("");

  const cargar = useCallback(async () => {
    const { data, error } = await supabaseNavegador().rpc("venta_resumen", { p_venta_id: id });
    if (error) setError(esErrorDeRed(error) ? "Sin conexión." : error.message);
    else setVenta(data as unknown as ResumenVenta);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargar();
  }, [cargar]);

  async function anular() {
    setEnviando(true);
    const { error } = await supabaseNavegador().rpc("anular_venta", { p_venta_id: id, p_motivo: motivo.trim() });
    setEnviando(false);
    if (error) {
      setError(esErrorDeRed(error) ? "Sin conexión. Vuelve a intentarlo." : error.message);
      return;
    }
    setAnulando(false);
    alAnular();
    await cargar();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="Detalle de la venta">
      <div className="relative flex max-h-[95dvh] w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-t-3xl bg-fondo p-5 shadow-2xl sm:rounded-3xl sm:p-8">
        <button
          type="button"
          onClick={alCerrar}
          aria-label="Cerrar"
          className="absolute right-3 top-3 flex size-14 items-center justify-center rounded-full text-tinta-suave active:bg-oro-claro"
        >
          <X className="size-7" />
        </button>

        {!venta && !error && <p className="py-10 text-center text-tinta-suave">Cargando…</p>}
        {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}

        {venta && (
          <>
            <div>
              <h2 className="font-marca text-3xl font-semibold text-cafe">{venta.folio}</h2>
              <p className="text-tinta-suave">
                {formatearDia(hoySV(new Date(venta.fecha)))} ·{" "}
                {formatearHora(venta.fecha)}
              </p>
              {venta.estado === "anulada" && (
                <p className="mt-2 rounded-xl bg-peligro-claro px-3 py-2 font-semibold text-peligro">Venta anulada</p>
              )}
            </div>

            <ul className="flex flex-col divide-y divide-borde">
              {venta.items.map((i) => (
                <li key={i.producto_id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-lg">{i.nombre}</span>
                    <span className="text-sm text-tinta-suave">
                      {i.codigo} · {i.cantidad} × {formatearDolares(i.precio_unitario)}
                    </span>
                  </span>
                  <span className="text-lg font-semibold">{formatearDolares(Number(i.precio_unitario) * i.cantidad)}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-1 text-lg">
              {Number(venta.descuento_total) > 0 && (
                <p className="flex justify-between text-tinta-suave">
                  <span>Descuento</span> <span>−{formatearDolares(venta.descuento_total)}</span>
                </p>
              )}
              <p className="flex justify-between text-2xl font-semibold text-cafe">
                <span>Total</span> <span>{formatearDolares(venta.total)}</span>
              </p>
              {venta.pagos[0] && (
                <p className="flex justify-between text-tinta-suave">
                  <span>Pago</span> <span>{nombreMetodo(venta.pagos[0].metodo)}</span>
                </p>
              )}
              {venta.monto_recibido !== null && (
                <p className="flex justify-between text-tinta-suave">
                  <span>Recibido · cambio</span>
                  <span>
                    {formatearDolares(venta.monto_recibido)} · {formatearDolares(venta.cambio)}
                  </span>
                </p>
              )}
              {venta.nota && <p className="text-tinta-suave">Nota: {venta.nota}</p>}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                inputMode="tel"
                placeholder="Número (opcional)"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="min-h-14 flex-1 rounded-2xl border border-borde bg-white px-4 text-xl"
              />
              <a
                href={enlaceWhatsApp(textoRecibo(venta, tienda), telefonoValido(telefono) ? telefono : null)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#1f8f4e] px-6 text-xl font-semibold text-white"
              >
                <MessageCircle className="size-6" /> Recibo
              </a>
            </div>

            {puedeAnular && venta.estado === "completada" && !anulando && (
              <button
                type="button"
                onClick={() => setAnulando(true)}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-peligro text-lg font-semibold text-peligro active:bg-peligro-claro"
              >
                <Ban className="size-5" /> Anular venta
              </button>
            )}

            {anulando && (
              <div className="flex flex-col gap-3 rounded-2xl border border-peligro bg-peligro-claro p-4">
                <p className="text-lg font-semibold text-peligro">
                  ¿Anular {venta.folio}? Las piezas vuelven al stock y no cuenta en la caja.
                </p>
                <div className="flex flex-wrap gap-2">
                  {MOTIVOS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMotivo(m)}
                      className={`min-h-12 rounded-full border px-4 ${motivo === m ? "border-peligro bg-peligro text-white" : "border-borde bg-white"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <input
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Motivo"
                  maxLength={200}
                  className="min-h-14 rounded-2xl border border-borde bg-white px-4 text-lg"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={anular}
                    disabled={enviando || motivo.trim().length < 3}
                    className="flex min-h-14 flex-1 items-center justify-center rounded-2xl bg-peligro text-lg font-semibold text-white disabled:opacity-40"
                  >
                    {enviando ? "Anulando…" : "Sí, anular"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnulando(false)}
                    className="min-h-14 rounded-2xl border border-borde bg-white px-6 text-lg"
                  >
                    No
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
