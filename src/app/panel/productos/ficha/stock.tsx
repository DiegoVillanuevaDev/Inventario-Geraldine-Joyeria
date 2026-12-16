"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { esErrorDeRed, quedoEnDuda, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { useCerrarConAtras } from "@/lib/capa";
import { leerMonto } from "@/lib/caja/conteo";
import { formatearDolares } from "@/lib/formato";
import { MOTIVOS_AJUSTE, type ProductoFicha } from "@/lib/productos/formulario";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { mensajeError } from "../datos";
import { Contador } from "../formulario-producto";
import { anotarOperacion, olvidarOperacion, terminarEnvio } from "./operacion";

export type ModoStock = "entrada" | "ajuste";
type TipoAjuste = "restar" | "sumar" | "contar";

/** Hoja para registrar mercadería que llega (entrada) o corregir el stock (ajuste). */
export function HojaStock({
  modo,
  producto,
  alCerrar,
  alGuardar,
}: {
  modo: ModoStock;
  producto: ProductoFicha;
  alCerrar: () => void;
  alGuardar: (mensaje: string) => void;
}) {
  const [cantidad, setCantidad] = useState("1");
  const [costo, setCosto] = useState(producto.costo_unitario === null ? "" : String(Number(producto.costo_unitario)));
  const [nota, setNota] = useState("");
  const [tipo, setTipo] = useState<TipoAjuste>("restar");
  // null = aún no lo toca: muestra el stock al día aunque cambie mientras tanto.
  const [contadoEscrito, setContado] = useState<string | null>(null);
  const contado = contadoEscrito ?? String(Math.max(0, producto.stock_fisico));
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Un id por hoja: al reintentar, la base reconoce la misma operación. */
  const [operacionId] = useState(() => crypto.randomUUID());
  /** Se envió y no hubo respuesta: solo se puede reintentar lo mismo. */
  const [enDuda, setEnDuda] = useState(false);

  useCerrarConAtras(() => {
    if (!enviando) alCerrar();
  });

  const n = Number(cantidad);
  const cantidadValida = Number.isInteger(n) && n > 0;
  const delta = modo === "entrada" ? n : tipo === "contar" ? Number(contado) - producto.stock_fisico : tipo === "restar" ? -n : n;
  const quedara = producto.stock_fisico + (Number.isFinite(delta) ? delta : 0);
  const costoLeido = leerMonto(costo);
  const motivoFinal = tipo === "contar" && !motivo.trim() ? "Conteo físico" : motivo.trim();

  const valido =
    modo === "entrada"
      ? cantidadValida && costoLeido !== "invalido"
      : tipo === "contar"
        ? Number.isInteger(Number(contado)) && Number(contado) >= 0 && delta !== 0
        : cantidadValida && motivoFinal.length >= 3;

  async function guardar() {
    setEnviando(true);
    setError(null);
    const supabase = supabaseNavegador();
    const piezas = (c: number) => `${c} ${c === 1 ? "pieza" : "piezas"}`;
    setContado(contado); // fijo: reintentar manda exactamente lo mismo
    anotarOperacion({
      id: operacionId,
      productoId: producto.id,
      texto:
        modo === "entrada"
          ? `la entrada de ${piezas(n)}`
          : tipo === "contar"
            ? `el conteo de ${piezas(Number(contado))}`
            : `el ajuste de ${delta > 0 ? "+" : "−"}${piezas(Math.abs(delta))}`,
    });
    const { error } =
      modo === "entrada"
        ? await supabase.rpc("registrar_entrada", {
            p_items: [{ producto_id: producto.id, cantidad: n, costo_unitario: typeof costoLeido === "number" ? costoLeido : null }],
            p_nota: nota.trim() || undefined,
            p_operacion_id: operacionId,
          })
        : tipo === "contar"
          ? await supabase.rpc("contar_stock", { p_producto_id: producto.id, p_contado: Number(contado), p_motivo: motivoFinal, p_operacion_id: operacionId })
          : await supabase.rpc("ajustar_stock", { p_producto_id: producto.id, p_delta: delta, p_motivo: motivoFinal, p_operacion_id: operacionId });
    terminarEnvio(operacionId);
    setEnviando(false);
    if (error && quedoEnDuda(error)) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setEnDuda(true);
      setError("Sin conexión: no se sabe si se guardó. Toca Reintentar cuando vuelva el internet; no se duplica.");
      return;
    }
    olvidarOperacion(producto.id);
    setEnDuda(false);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    reportarExito();
    alGuardar(
      modo === "entrada"
        ? `Entraron ${n} ${n === 1 ? "pieza" : "piezas"}.${producto.es_grupal ? "" : " Quedan pendientes sus etiquetas."}`
        : tipo === "contar"
          ? `Conteo guardado: hay ${contado}.`
          : "Stock corregido.",
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label={modo === "entrada" ? "Entrada de mercadería" : "Ajustar stock"}>
      <div className="relative flex max-h-[95dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-3xl bg-fondo p-5 shadow-2xl sm:rounded-3xl sm:p-8">
        <button type="button" onClick={alCerrar} aria-label="Cerrar" className="absolute right-3 top-3 flex size-14 items-center justify-center rounded-full text-tinta-suave active:bg-oro-claro">
          <X className="size-7" />
        </button>
        <div className="pr-12">
          <h2 className="font-marca text-3xl font-semibold text-cafe">{modo === "entrada" ? "Llegó mercadería" : "Ajustar stock"}</h2>
          <p className="text-tinta-suave">
            {producto.codigo} · {producto.nombre} · hay {producto.stock_fisico}
          </p>
        </div>

        <fieldset disabled={enDuda || enviando} className="contents">
        {modo === "ajuste" && (
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tipo de ajuste">
            {(
              [
                ["restar", "Quitar"],
                ["sumar", "Agregar"],
                ["contar", "Contar"],
              ] as const
            ).map(([t, nombre]) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTipo(t);
                  setMotivo("");
                }}
                aria-pressed={tipo === t}
                className={`min-h-14 rounded-2xl border-2 text-lg font-semibold ${tipo === t ? "border-oro bg-oro-claro" : "border-borde bg-white"}`}
              >
                {nombre}
              </button>
            ))}
          </div>
        )}

        {modo === "ajuste" && tipo === "contar" ? (
          <label className="flex flex-col gap-1">
            <span className="text-lg font-semibold">¿Cuántas piezas hay en total?</span>
            <Contador valor={contado} alCambiar={setContado} />
          </label>
        ) : (
          <label className="flex flex-col gap-1">
            <span className="text-lg font-semibold">
              {modo === "entrada" ? "¿Cuántas piezas llegaron?" : tipo === "restar" ? "¿Cuántas quitar?" : "¿Cuántas agregar?"}
            </span>
            <Contador valor={cantidad} alCambiar={setCantidad} minimo={1} />
          </label>
        )}

        {modo === "entrada" ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-lg font-semibold">Costo por pieza (opcional)</span>
              <span className="relative block">
                <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-tinta-suave">$</span>
                <input
                  inputMode="decimal"
                  value={costo}
                  onChange={(e) => setCosto(e.target.value.replace(",", "."))}
                  placeholder="0.00"
                  className={`min-h-14 w-full rounded-2xl border bg-white pl-9 pr-4 text-xl ${costoLeido === "invalido" ? "border-peligro" : "border-borde"}`}
                />
              </span>
              <span className="text-sm text-tinta-suave">Queda como el costo del producto.</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-lg font-semibold">Nota (opcional)</span>
              <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: pedido de Shein" className="min-h-14 rounded-2xl border border-borde bg-white px-4 text-lg" />
            </label>
          </>
        ) : (
          tipo !== "contar" && (
            <div className="flex flex-col gap-2">
              <span className="text-lg font-semibold">Motivo</span>
              <div className="flex flex-wrap gap-2">
                {MOTIVOS_AJUSTE[tipo].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMotivo(m)}
                    className={`min-h-12 rounded-full border px-4 ${motivo === m ? "border-oro-oscuro bg-oro-oscuro text-white" : "border-borde bg-white"}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Otro motivo" aria-label="Motivo" className="min-h-14 rounded-2xl border border-borde bg-white px-4 text-lg" />
            </div>
          )
        )}

        </fieldset>

        <p className="rounded-2xl bg-oro-claro p-4 text-xl">
          Quedará en <strong className="font-semibold">{quedara}</strong> {quedara === 1 ? "pieza" : "piezas"}
          {modo === "entrada" && typeof costoLeido === "number" && cantidadValida && (
            <span className="block text-base text-tinta-suave">Inversión: {formatearDolares(costoLeido * n)}</span>
          )}
          {modo === "ajuste" && tipo === "contar" && delta !== 0 && Number.isFinite(delta) && (
            <span className="block text-base text-tinta-suave">{delta > 0 ? `Se suman ${delta}` : `Se quitan ${-delta}`}</span>
          )}
        </p>
        {modo === "ajuste" && tipo === "contar" && delta === 0 && <p className="text-tinta-suave">El conteo coincide: no hay nada que ajustar.</p>}

        {error && <p role="alert" className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}

        <button
          type="button"
          onClick={guardar}
          disabled={enviando || (!valido && !enDuda)}
          className="flex min-h-16 items-center justify-center rounded-2xl bg-oro-oscuro text-xl font-semibold text-white active:bg-cafe disabled:opacity-40"
        >
          {enviando ? "Guardando…" : enDuda ? "Reintentar" : modo === "entrada" ? "Registrar entrada" : "Guardar ajuste"}
        </button>
      </div>
    </div>
  );
}
