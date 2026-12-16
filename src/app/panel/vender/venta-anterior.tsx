"use client";

import { CheckCircle2 } from "lucide-react";
import { formatearDolares, formatearHora } from "@/lib/formato";
import type { Carrito } from "@/lib/venta/carrito";
import { nombreMetodo, type ResumenVenta } from "@/lib/venta/recibo";

/**
 * Un cobro se quedó sin respuesta (sin internet) y después se supo que sí se
 * guardó. Se avisa aparte y la persona decide qué hacer con el carrito: puede
 * ser el mismo (ya cobrado) o el de otra clienta.
 */
export function VentaAnterior({
  venta,
  carrito,
  alTerminar,
}: {
  venta: ResumenVenta;
  carrito: Carrito;
  /** quitar = sacar del carrito las piezas de esta venta. */
  alTerminar: (quitar: boolean) => void;
}) {
  const vendidos = new Set(venta.items.map((i) => i.producto_id));
  const repetidas = carrito.filter((l) => vendidos.has(l.producto.id));
  const cambio = Number(venta.cambio ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="venta-anterior-titulo"
    >
      <div className="flex max-h-[95dvh] w-full max-w-xl flex-col gap-5 overflow-y-auto rounded-t-3xl bg-fondo p-5 shadow-2xl sm:rounded-3xl sm:p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <CheckCircle2 aria-hidden className="size-14 text-exito" strokeWidth={1.5} />
          <h2 id="venta-anterior-titulo" className="font-marca text-3xl font-semibold text-cafe">
            La venta anterior sí se guardó
          </h2>
          <p className="text-lg text-tinta-suave">
            {venta.folio} · {formatearHora(venta.fecha)} · {formatearDolares(venta.total)}
            {venta.pagos[0] && ` · ${nombreMetodo(venta.pagos[0].metodo)}`}
            {cambio > 0 && ` · cambio ${formatearDolares(cambio)}`}
          </p>
        </div>

        <ul className="divide-y divide-borde rounded-2xl border border-borde bg-superficie px-4">
          {venta.items.map((i) => (
            <li key={i.producto_id} className="flex justify-between gap-3 py-2 text-lg">
              <span>
                {i.cantidad} × {i.nombre}
              </span>
              <span className="text-tinta-suave">{i.codigo}</span>
            </li>
          ))}
        </ul>

        {repetidas.length > 0 ? (
          <>
            <p className="text-xl">
              En el carrito {repetidas.length === 1 ? "sigue" : "siguen"}{" "}
              <strong className="font-semibold">{repetidas.map((l) => l.producto.nombre).join(", ")}</strong>. ¿Es lo mismo que ya cobraste?
            </p>
            <button
              type="button"
              onClick={() => alTerminar(true)}
              className="min-h-16 rounded-2xl bg-oro-oscuro px-4 text-xl font-semibold text-white active:bg-cafe"
            >
              Sí, quitarlo del carrito
            </button>
            <button
              type="button"
              onClick={() => alTerminar(false)}
              className="min-h-16 rounded-2xl border border-borde bg-superficie px-4 text-xl font-semibold text-cafe active:bg-oro-claro"
            >
              No, es otra venta
            </button>
          </>
        ) : (
          <>
            {carrito.length > 0 && <p className="text-center text-xl">El carrito actual no se tocó: puedes seguir cobrando.</p>}
            <button
              type="button"
              onClick={() => alTerminar(false)}
              autoFocus
              className="min-h-16 rounded-2xl bg-oro-oscuro px-4 text-xl font-semibold text-white active:bg-cafe"
            >
              Entendido
            </button>
          </>
        )}
      </div>
    </div>
  );
}
