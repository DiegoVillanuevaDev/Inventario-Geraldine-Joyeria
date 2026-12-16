"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, MessageCircle, Minus, Plus, Receipt, Wallet } from "lucide-react";
import {
  DENOMINACIONES,
  cambioTrasCierre,
  cuadre,
  efectivoEsperado,
  leerMonto,
  metodosConMonto,
  textoCierre,
  textoCuadre,
  totalConteo,
  type CierreCaja,
  type Conteo,
  type ResumenCaja,
} from "@/lib/caja/conteo";
import { useAlVolver, useHoy } from "@/lib/al-volver";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { guardarDiaEnUrl, useDiaDeUrl } from "@/lib/fecha-url";
import { formatearDia, formatearDolares, formatearHora, sumarDias } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { enlaceWhatsApp } from "@/lib/venta/recibo";
import { useTienda } from "../vender/datos";
import { usePerfil, type Perfil } from "../sesion";
import { Movimientos } from "./movimientos";

export function CajaPagina() {
  const perfil = usePerfil();
  const diaUrl = useDiaDeUrl();
  if (!perfil) return null;
  return <Caja perfil={perfil} diaInicial={diaUrl} />;
}

type Datos = { resumen: ResumenCaja; cierres: CierreCaja[] };

function Caja({ perfil, diaInicial }: { perfil: Perfil; diaInicial: string | null }) {
  const hoy = useHoy();
  // null = hoy: a medianoche la pantalla pasa sola al día nuevo.
  const [elegido, setElegido] = useState(diaInicial);
  const dia = elegido ?? hoy;
  return (
    // key: cada día empieza de cero; lo que llegue tarde de otro día no se muestra.
    <DiaDeCaja
      key={dia}
      perfil={perfil}
      dia={dia}
      hoy={hoy}
      irA={(d) => {
        setElegido(d === hoy ? null : d);
        guardarDiaEnUrl(d);
      }}
    />
  );
}

function DiaDeCaja({ perfil, dia, hoy, irA }: { perfil: Perfil; dia: string; hoy: string; irA: (dia: string) => void }) {
  const tienda = useTienda();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Formulario del cuadre
  const [fondo, setFondo] = useState("");
  const [modo, setModo] = useState<"total" | "billetes">("total");
  const [contadoTexto, setContadoTexto] = useState("");
  const [conteo, setConteo] = useState<Conteo>({});
  const [nota, setNota] = useState("");
  const [cerrando, setCerrando] = useState(false);
  const [recienCerrado, setRecienCerrado] = useState(false);
  const fondoPuesto = useRef(false);
  const ultimaCarga = useRef(0);

  const cargar = useCallback(async () => {
    const carga = ++ultimaCarga.current;
    const supabase = supabaseNavegador();
    const [r, c] = await Promise.all([
      supabase.rpc("resumen_caja", { p_dia: dia }),
      supabase.from("cierres_caja").select("*").eq("dia", dia).order("cerrado_en", { ascending: false }),
    ]);
    if (carga !== ultimaCarga.current) return; // ya se pidió otra más nueva
    const fallo = r.error ?? c.error;
    if (fallo) {
      if (esErrorDeRed(fallo)) reportarFalloDeRed();
      setError(esErrorDeRed(fallo) ? "Sin conexión a internet." : "No se pudo cargar la caja.");
      return;
    }
    reportarExito();
    setError(null);
    const resumen = r.data as unknown as ResumenCaja;
    setDatos({ resumen, cierres: c.data as unknown as CierreCaja[] });
    // El fondo viene del cierre anterior del día, solo la primera vez: después
    // manda lo que esté escrito en la pantalla.
    if (!fondoPuesto.current && resumen.cierre?.fondo_inicial != null) setFondo(String(Number(resumen.cierre.fondo_inicial)));
    fondoPuesto.current = true;
  }, [dia]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargar();
  }, [cargar]);
  useAlVolver(() => void cargar());

  const r = datos?.resumen;
  const fondoLeido = leerMonto(fondo);
  const contadoLeido = modo === "billetes" ? (Object.values(conteo).some((n) => n > 0) ? totalConteo(conteo) : null) : leerMonto(contadoTexto);
  const fondoValor = typeof fondoLeido === "number" ? fondoLeido : 0;
  const esperado = r ? efectivoEsperado(r, fondoValor) : 0;
  const invalido = fondoLeido === "invalido" || contadoLeido === "invalido";
  const resultado = typeof contadoLeido === "number" ? cuadre(esperado, contadoLeido) : null;

  async function cerrar() {
    if (!r || invalido) return;
    setCerrando(true);
    const { error } = await supabaseNavegador().rpc("cerrar_caja", {
      p_dia: dia,
      // Siempre lo que se ve: en blanco es 0, no el fondo de un cierre anterior.
      p_fondo_inicial: fondoValor,
      p_efectivo_contado: typeof contadoLeido === "number" ? contadoLeido : undefined,
      p_nota: nota.trim() || undefined,
      p_esperado: esperado,
    });
    setCerrando(false);
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      // Primero los números nuevos (si hubo otra venta) y luego el aviso.
      else await cargar();
      setError(esErrorDeRed(error) ? "Sin conexión. Cuando vuelva, revisa abajo si quedó cerrada y, si no, vuelve a cerrar." : error.message);
      return;
    }
    setRecienCerrado(true);
    setNota("");
    setContadoTexto("");
    setConteo({});
    await cargar();
  }

  const vigente = datos?.cierres[0] ?? null;
  const cambio = r ? cambioTrasCierre(r) : null;
  const nombreDia = dia === hoy ? "Hoy" : formatearDia(dia);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-marca text-3xl font-semibold text-cafe">Caja</h1>
        <Link
          href={dia === hoy ? "/panel/ventas" : `/panel/ventas?dia=${dia}`}
          className="flex min-h-12 items-center gap-2 rounded-xl border border-borde bg-superficie px-4 text-lg text-cafe active:bg-oro-claro"
        >
          <Receipt className="size-5" /> Ver ventas
        </Link>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-2xl border border-borde bg-superficie p-2">
        <button type="button" onClick={() => irA(sumarDias(dia, -1))} aria-label="Día anterior" className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro">
          <ChevronLeft className="size-7" />
        </button>
        <div className="text-center">
          <p className="text-xl font-semibold">{nombreDia}</p>
          <p className="text-tinta-suave">
            {!datos ? "…" : vigente ? `Cerrada a las ${formatearHora(vigente.cerrado_en)}` : "Sin cerrar"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => irA(sumarDias(dia, 1))}
          disabled={dia >= hoy}
          aria-label="Día siguiente"
          className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro disabled:opacity-30"
        >
          <ChevronRight className="size-7" />
        </button>
      </div>

      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-lg text-peligro">{error}</p>}

      {!r && !error && <p className="py-10 text-center text-xl text-tinta-suave">Cargando…</p>}

      {r && (
        <div className="grid gap-5 landscape:md:grid-cols-2 landscape:md:items-start">
          {/* Ventas del día */}
          <section className="flex flex-col gap-4 rounded-3xl border border-borde bg-superficie p-5">
            <div>
              <p className="text-lg text-tinta-suave">Vendido {dia === hoy ? "hoy" : "este día"}</p>
              <p className="font-marca text-5xl font-semibold text-cafe">{formatearDolares(r.total_ventas)}</p>
              <p className="text-lg text-tinta-suave">
                {r.num_ventas} {r.num_ventas === 1 ? "venta" : "ventas"}
                {r.num_ventas > 0 && ` · promedio ${formatearDolares(r.ticket_promedio)}`}
                {r.num_anuladas > 0 && ` · ${r.num_anuladas} anulada${r.num_anuladas === 1 ? "" : "s"}`}
              </p>
            </div>
            <ul className="flex flex-col divide-y divide-borde">
              {metodosConMonto(r).map((m) => (
                <li key={m.clave} className="flex items-center justify-between py-3 text-xl">
                  <span>{m.nombre}</span>
                  <span className="font-semibold">{formatearDolares(m.monto)}</span>
                </li>
              ))}
            </ul>
            <a
              href={enlaceWhatsApp(textoCierre(r, vigente, tienda.nombre, formatearDia(dia)))}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-[#1f8f4e] text-lg font-semibold text-[#1f8f4e] active:bg-exito-claro"
            >
              <MessageCircle className="size-6" /> Enviar resumen por WhatsApp
            </a>
          </section>

          {/* Cuadre de efectivo */}
          <section className="flex flex-col gap-4 rounded-3xl border border-borde bg-superficie p-5">
            <h2 className="flex items-center gap-2 text-2xl font-semibold text-cafe">
              <Wallet className="size-7" /> Efectivo en caja
            </h2>

            {recienCerrado && vigente && (
              <p className="flex items-center gap-2 rounded-2xl bg-exito-claro p-3 text-lg font-semibold text-exito">
                <CheckCircle2 className="size-6" /> Caja cerrada.
              </p>
            )}
            {cambio && (dia === hoy || cambio === "efectivo") && (
              <p className="flex gap-2 rounded-2xl bg-alerta-claro p-3 text-alerta">
                <AlertTriangle className="size-6 shrink-0" />
                Hubo movimientos después del último cierre. Vuelve a cerrar para que quede al día.
              </p>
            )}
            {cambio === "ventas" && dia !== hoy && (
              <p className="rounded-2xl bg-oro-claro p-3 text-cafe">
                Después del cierre cambió una venta de este día, pero el efectivo es el mismo: el cierre sigue bien.
              </p>
            )}

            <Campo etiqueta="Fondo inicial (opcional)" ayuda="Lo que había en la caja al abrir.">
              <EntradaMonto valor={fondo} alCambiar={setFondo} invalido={fondoLeido === "invalido"} />
            </Campo>

            <div className="flex flex-col gap-1 rounded-2xl bg-oro-claro p-4 text-lg">
              <p className="flex justify-between">
                <span>Ventas en efectivo</span> <span>{formatearDolares(r.efectivo_ventas)}</span>
              </p>
              {Number(r.devuelto_otro_dia) > 0 && (
                <p className="text-sm text-tinta-suave">Incluye {formatearDolares(r.devuelto_otro_dia)} que se devolvieron otro día.</p>
              )}
              {Number(r.efectivo_entradas) > 0 && (
                <p className="flex justify-between">
                  <span>Ingresos</span> <span>+{formatearDolares(r.efectivo_entradas)}</span>
                </p>
              )}
              {Number(r.efectivo_salidas) > 0 && (
                <p className="flex justify-between">
                  <span>Gastos, retiros y devoluciones</span> <span>−{formatearDolares(r.efectivo_salidas)}</span>
                </p>
              )}
              <p className="flex justify-between text-xl font-semibold text-cafe">
                <span>Debe haber</span> <span>{formatearDolares(esperado)}</span>
              </p>
            </div>

            <Movimientos
              dia={dia}
              movimientos={r.movimientos}
              puedeAnotar={dia === hoy || perfil.esGestor}
              puedeQuitar={perfil.esGestor}
              alCambiar={cargar}
            />

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-semibold">Contado (opcional)</span>
                <div className="flex overflow-hidden rounded-xl border border-borde">
                  {(["total", "billetes"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModo(m)}
                      className={`min-h-12 px-4 ${modo === m ? "bg-oro-oscuro text-white" : "bg-white"}`}
                    >
                      {m === "total" ? "Total" : "Por billete"}
                    </button>
                  ))}
                </div>
              </div>
              {modo === "total" ? (
                <EntradaMonto valor={contadoTexto} alCambiar={setContadoTexto} invalido={contadoLeido === "invalido"} />
              ) : (
                <ContarBilletes conteo={conteo} alCambiar={setConteo} />
              )}
            </div>

            {resultado && (
              <p
                className={[
                  "rounded-2xl p-4 text-center text-2xl font-semibold",
                  resultado.estado === "cuadra" ? "bg-exito-claro text-exito" : "bg-alerta-claro text-alerta",
                ].join(" ")}
                aria-live="polite"
              >
                {textoCuadre(resultado)}
              </p>
            )}

            <Campo etiqueta="Nota (opcional)">
              <input
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={300}
                placeholder="Ej.: faltó cambio de un billete"
                className="min-h-14 w-full rounded-2xl border border-borde bg-white px-4 text-lg"
              />
            </Campo>

            {perfil.esGestor ? (
              <button
                type="button"
                onClick={cerrar}
                disabled={cerrando || invalido}
                className="flex min-h-18 items-center justify-center rounded-2xl bg-oro-oscuro text-2xl font-semibold text-white active:bg-cafe disabled:opacity-40"
              >
                {cerrando ? "Cerrando…" : vigente ? "Volver a cerrar" : "Cerrar caja"}
              </button>
            ) : (
              <p className="text-center text-tinta-suave">Solo la dueña o un admin cierran la caja.</p>
            )}
          </section>
        </div>
      )}

      {datos && datos.cierres.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold text-cafe">Cierres de {dia === hoy ? "hoy" : "este día"}</h2>
          <ul className="flex flex-col gap-2">
            {datos.cierres.map((c, i) => {
              const contado = c.efectivo_contado != null ? Number(c.efectivo_contado) : null;
              const cq = contado != null ? cuadre(Number(c.efectivo_esperado), contado) : null;
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-borde bg-superficie p-4">
                  <span className="font-semibold">{formatearHora(c.cerrado_en)}</span>
                  {i === 0 && <span className="rounded-full bg-oro-claro px-3 py-0.5 text-sm font-semibold text-cafe">Vigente</span>}
                  <span className="text-tinta-suave">
                    {c.num_ventas} {c.num_ventas === 1 ? "venta" : "ventas"} · {formatearDolares(c.total_ventas)}
                  </span>
                  <span className="ml-auto">
                    {contado == null ? (
                      <span className="text-tinta-suave">Sin contar</span>
                    ) : (
                      <span className={cq?.estado === "cuadra" ? "text-exito" : "text-alerta"}>
                        Contado {formatearDolares(contado)} · {textoCuadre(cq!)}
                      </span>
                    )}
                  </span>
                  {c.nota && <span className="w-full text-tinta-suave">{c.nota}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-lg font-semibold">{etiqueta}</span>
      {children}
      {ayuda && <span className="text-sm text-tinta-suave">{ayuda}</span>}
    </label>
  );
}

export function EntradaMonto({ valor, alCambiar, invalido }: { valor: string; alCambiar: (v: string) => void; invalido: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-4 text-xl text-tinta-suave">$</span>
        <input
          inputMode="decimal"
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          placeholder="0.00"
          aria-invalid={invalido}
          className={`min-h-14 w-full rounded-2xl border bg-white pl-9 pr-4 text-2xl ${invalido ? "border-peligro" : "border-borde"}`}
        />
      </div>
      {invalido && <span className="text-peligro">Escribe un monto como 25 o 25.50</span>}
    </div>
  );
}

function ContarBilletes({ conteo, alCambiar }: { conteo: Conteo; alCambiar: (c: Conteo) => void }) {
  const fijar = (clave: string, n: number) => alCambiar({ ...conteo, [clave]: Math.max(0, n) });
  return (
    <div className="flex flex-col gap-1">
      {(["billete", "moneda"] as const).map((tipo) => (
        <div key={tipo} className="flex flex-col">
          <span className="pt-2 text-sm font-semibold uppercase tracking-wide text-tinta-suave">{tipo === "billete" ? "Billetes" : "Monedas"}</span>
          {DENOMINACIONES.filter((d) => d.tipo === tipo).map((d) => {
            const n = conteo[d.clave] ?? 0;
            return (
              <div key={d.clave} className="flex items-center gap-2 py-1">
                <span className="w-14 text-xl font-semibold">{d.etiqueta}</span>
                <button
                  type="button"
                  onClick={() => fijar(d.clave, n - 1)}
                  disabled={n === 0}
                  aria-label={`Uno menos de ${d.etiqueta}`}
                  className="flex size-12 items-center justify-center rounded-xl border border-borde bg-white disabled:opacity-30"
                >
                  <Minus className="size-5" />
                </button>
                <input
                  inputMode="numeric"
                  value={n === 0 ? "" : String(n)}
                  onChange={(e) => fijar(d.clave, Number(e.target.value.replace(/\D/g, "")) || 0)}
                  placeholder="0"
                  aria-label={`Cantidad de ${d.tipo === "billete" ? "billetes" : "monedas"} de ${d.etiqueta}`}
                  className="h-12 w-16 rounded-xl border border-borde bg-white text-center text-xl"
                />
                <button
                  type="button"
                  onClick={() => fijar(d.clave, n + 1)}
                  aria-label={`Uno más de ${d.etiqueta}`}
                  className="flex size-12 items-center justify-center rounded-xl border border-borde bg-white"
                >
                  <Plus className="size-5" />
                </button>
                <span className="ml-auto text-lg text-tinta-suave">{n > 0 ? formatearDolares((n * d.centavos) / 100) : ""}</span>
              </div>
            );
          })}
        </div>
      ))}
      <p className="flex justify-between border-t border-borde pt-2 text-xl font-semibold">
        <span>Total contado</span> <span>{formatearDolares(totalConteo(conteo))}</span>
      </p>
    </div>
  );
}
