"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { leerMonto, montoConSigno, NOMBRE_MOVIMIENTO, type MovimientoCaja } from "@/lib/caja/conteo";
import { esErrorDeRed, quedoEnDuda, reportarFalloDeRed } from "@/lib/conexion";
import { formatearHora } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { Campo, EntradaMonto } from "./caja";

const TIPOS = [
  { tipo: "gasto", ayuda: "Se pagó algo con dinero de la caja." },
  { tipo: "retiro", ayuda: "Se sacó dinero para guardarlo o llevarlo al banco." },
  { tipo: "ingreso", ayuda: "Se metió dinero que no es de una venta, como cambio." },
] as const;

/** Dinero que entra o sale de la gaveta sin ser una venta. */
export function Movimientos({
  dia,
  movimientos,
  puedeAnotar,
  puedeQuitar,
  alCambiar,
}: {
  dia: string;
  movimientos: MovimientoCaja[];
  puedeAnotar: boolean;
  puedeQuitar: boolean;
  alCambiar: () => Promise<void>;
}) {
  const [anotando, setAnotando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quitando, setQuitando] = useState<string | null>(null);

  async function quitar(m: MovimientoCaja) {
    if (!window.confirm(`¿Quitar "${m.motivo}" (${montoConSigno(m)})?`)) return;
    setQuitando(m.id);
    const { error } = await supabaseNavegador().rpc("anular_movimiento_caja", { p_id: m.id });
    if (error && esErrorDeRed(error)) reportarFalloDeRed();
    setError(error ? (quedoEnDuda(error) ? "Sin conexión. Vuelve a intentarlo." : error.message) : null);
    await alCambiar();
    setQuitando(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-lg font-semibold">Gastos, retiros e ingresos</span>
      {movimientos.length > 0 && (
        <ul className="flex flex-col divide-y divide-borde rounded-2xl border border-borde px-4">
          {movimientos.map((m) => (
            <li key={m.id} className="flex min-h-14 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-lg break-words">{m.motivo}</span>
                <span className="text-sm text-tinta-suave">
                  {NOMBRE_MOVIMIENTO[m.tipo]} · {formatearHora(m.creado_en)}
                </span>
              </span>
              <span className="text-lg font-semibold">{montoConSigno(m)}</span>
              {puedeQuitar && m.tipo !== "devolucion" && (
                <button
                  type="button"
                  onClick={() => void quitar(m)}
                  disabled={quitando !== null}
                  aria-label={`Quitar ${m.motivo}`}
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl text-tinta-suave active:bg-oro-claro disabled:opacity-30"
                >
                  <X className="size-6" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="rounded-2xl bg-peligro-claro p-3 text-peligro">{error}</p>}
      {anotando ? (
        <Anotar
          dia={dia}
          alTerminar={() => {
            setAnotando(false);
            void alCambiar();
          }}
        />
      ) : (
        puedeAnotar && (
          <button
            type="button"
            onClick={() => setAnotando(true)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde bg-white text-lg active:bg-oro-claro"
          >
            <Plus className="size-6" /> Anotar dinero que salió o entró
          </button>
        )
      )}
    </div>
  );
}

function Anotar({ dia, alTerminar }: { dia: string; alTerminar: () => void }) {
  // El mismo id en cada intento: si se cortó el internet no queda anotado dos veces.
  const [id] = useState(() => crypto.randomUUID());
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]["tipo"]>("gasto");
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [enDuda, setEnDuda] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leido = leerMonto(monto);
  const listo = typeof leido === "number" && leido > 0 && motivo.trim().length > 0;

  async function guardar() {
    if (!listo) return;
    setGuardando(true);
    setError(null);
    const { error } = await supabaseNavegador().rpc("registrar_movimiento_caja", {
      p_id: id,
      p_tipo: tipo,
      p_monto: leido,
      p_motivo: motivo.trim(),
      p_dia: dia,
    });
    setGuardando(false);
    if (!error) return alTerminar();
    if (esErrorDeRed(error)) reportarFalloDeRed();
    setEnDuda(quedoEnDuda(error));
    setError(quedoEnDuda(error) ? "Sin conexión. Toca Guardar otra vez cuando vuelva: no se anota dos veces." : error.message);
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-borde bg-fondo p-4">
      {/* Mientras no se sepa si llegó, los datos no se pueden cambiar. */}
      <fieldset disabled={guardando || enDuda} className="flex flex-col gap-3 disabled:opacity-60">
        <div className="grid grid-cols-3 gap-2">
          {TIPOS.map((t) => (
            <button
              key={t.tipo}
              type="button"
              aria-pressed={tipo === t.tipo}
              onClick={() => setTipo(t.tipo)}
              className={`min-h-14 rounded-xl border text-lg ${tipo === t.tipo ? "border-oro-oscuro bg-oro-oscuro font-semibold text-white" : "border-borde bg-white"}`}
            >
              {NOMBRE_MOVIMIENTO[t.tipo]}
            </button>
          ))}
        </div>
        <p className="text-tinta-suave">{TIPOS.find((t) => t.tipo === tipo)?.ayuda}</p>
        <Campo etiqueta="¿Cuánto?">
          <EntradaMonto valor={monto} alCambiar={setMonto} invalido={leido === "invalido"} />
        </Campo>
        <Campo etiqueta="¿Para qué?">
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={200}
            placeholder={tipo === "gasto" ? "Ej.: bolsas" : tipo === "retiro" ? "Ej.: al banco" : "Ej.: cambio en monedas"}
            className="min-h-14 w-full rounded-2xl border border-borde bg-white px-4 text-lg"
          />
        </Campo>
      </fieldset>
      {error && <p className="rounded-2xl bg-peligro-claro p-3 text-peligro">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={!listo || guardando}
          className="min-h-14 flex-1 rounded-2xl bg-oro-oscuro text-lg font-semibold text-white disabled:opacity-40"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={alTerminar} disabled={guardando} className="min-h-14 rounded-2xl border border-borde bg-white px-6 text-lg">
          {enDuda ? "Cerrar" : "Cancelar"}
        </button>
      </div>
    </div>
  );
}
