"use client";

import { useId, useState } from "react";

/**
 * Gráficos simples en HTML (sin librerías): un solo color de serie (oro),
 * barras finas con punta redondeada y base recta, grilla tenue, etiquetas
 * selectivas. Tocar o enfocar una barra muestra su detalle en la línea de
 * lectura de arriba (en tablet no hay "hover").
 */

export type Punto = {
  clave: string;
  /** Texto bajo la columna (se muestran solo algunos si son muchos). */
  etiqueta: string;
  valor: number;
  /** Lo que se lee al tocar: "Sáb 7 dic · 3 ventas". */
  detalle: string;
};

export function Columnas({
  puntos,
  formato,
  formatoEje = formatoCompacto,
  alto = 180,
  referencia,
  resaltar,
  cadaEtiqueta = 1,
  titulo,
}: {
  puntos: Punto[];
  formato: (v: number) => string;
  /** Números del eje Y (por defecto dinero compacto: $1.2K). */
  formatoEje?: (v: number) => string;
  alto?: number;
  /** Línea punteada (p. ej. promedio) con su nombre y valor. */
  referencia?: { nombre: string; valor: number };
  /** Clave de la columna a destacar (p. ej. el mejor día). */
  resaltar?: string;
  /** Mostrar 1 de cada N etiquetas del eje X. */
  cadaEtiqueta?: number;
  titulo: string;
}) {
  const [activa, setActiva] = useState<string | null>(null);
  const idLectura = useId();
  const maximo = Math.max(...puntos.map((p) => p.valor), referencia?.valor ?? 0, 0);
  const escala = maximo > 0 ? niceMax(maximo) : 1;
  const ticks = [0, escala / 2, escala];
  const seleccion = puntos.find((p) => p.clave === activa) ?? puntos.find((p) => p.clave === resaltar) ?? null;

  return (
    <figure className="flex flex-col gap-2" aria-label={titulo}>
      <p id={idLectura} aria-live="polite" className="min-h-7 text-tinta-suave">
        {seleccion ? (
          <>
            <strong className="text-lg font-semibold text-tinta">{formato(seleccion.valor)}</strong> · {seleccion.detalle}
          </>
        ) : (
          "Toca una barra para ver el detalle"
        )}
      </p>
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative w-12 shrink-0 text-right text-xs tabular-nums text-tinta-suave" style={{ height: alto }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t / escala) * 100}%` }}>
              {formatoEje(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {/* Grilla */}
          <div className="pointer-events-none absolute inset-0" style={{ height: alto }}>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 border-t border-borde" style={{ top: `${(1 - t / escala) * 100}%` }} />
            ))}
            {referencia && referencia.valor > 0 && (
              <div
                className="absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-tinta-suave"
                style={{ top: `${(1 - referencia.valor / escala) * 100}%` }}
              >
                <span className="absolute -top-5 right-0 bg-superficie px-1 text-xs text-tinta-suave">
                  {referencia.nombre} {formato(referencia.valor)}
                </span>
              </div>
            )}
          </div>
          {/* Columnas */}
          <div className="relative flex items-end" style={{ height: alto }} role="list">
            {puntos.map((p) => {
              const altura = escala > 0 ? (p.valor / escala) * 100 : 0;
              const destacada = p.clave === resaltar || p.clave === activa;
              return (
                <button
                  key={p.clave}
                  type="button"
                  role="listitem"
                  aria-label={`${p.detalle}: ${formato(p.valor)}`}
                  aria-describedby={idLectura}
                  onClick={() => setActiva(p.clave === activa ? null : p.clave)}
                  onFocus={() => setActiva(p.clave)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setActiva(p.clave)}
                  className="group flex h-full min-w-0 flex-1 items-end justify-center px-px focus-visible:outline-2 focus-visible:outline-oro"
                >
                  <span
                    className={`block w-full max-w-6 rounded-t-[4px] transition-colors ${
                      destacada ? "bg-oro-oscuro" : "bg-oro group-hover:bg-oro-oscuro"
                    }`}
                    style={{ height: p.valor > 0 ? `max(${altura}%, 3px)` : 0 }}
                  />
                </button>
              );
            })}
          </div>
          {/* Eje X */}
          <div className="mt-1 flex text-xs text-tinta-suave" aria-hidden>
            {puntos.map((p, i) => (
              <span key={p.clave} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">
                {i % cadaEtiqueta === 0 ? p.etiqueta : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}

/** Barras horizontales ordenadas: nombre · barra · valor en la punta. */
export function Barras({
  filas,
  formato,
  titulo,
}: {
  filas: { clave: string; nombre: string; valor: number; nota?: string }[];
  formato: (v: number) => string;
  titulo: string;
}) {
  const maximo = Math.max(...filas.map((f) => f.valor), 0);
  return (
    <ul className="flex flex-col gap-3" aria-label={titulo}>
      {filas.map((f) => (
        <li key={f.clave} className="grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3">
          <span className="min-w-0">
            <span className="block truncate">{f.nombre}</span>
            {f.nota && <span className="block text-sm text-tinta-suave">{f.nota}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span
              className="h-5 rounded-r-[4px] bg-oro"
              style={{ width: maximo > 0 ? `max(${(f.valor / maximo) * 75}%, 3px)` : 0 }}
              aria-hidden
            />
            <span className="whitespace-nowrap font-semibold tabular-nums">{formato(f.valor)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Medidor de avance (meta del mes). */
export function Medidor({ valor, maximo, etiqueta }: { valor: number; maximo: number; etiqueta: string }) {
  const parte = maximo > 0 ? Math.min(1, valor / maximo) : 0;
  return (
    <div role="meter" aria-valuemin={0} aria-valuemax={maximo} aria-valuenow={valor} aria-label={etiqueta} className="h-3 w-full overflow-hidden rounded-full bg-oro-claro">
      <div className={`h-full rounded-full ${parte >= 1 ? "bg-exito" : "bg-oro"}`} style={{ width: `${parte * 100}%` }} />
    </div>
  );
}

/** Tope "redondo" para el eje: 37 → 40, 230 → 250, 1840 → 2000. */
export function niceMax(v: number): number {
  const potencia = 10 ** Math.floor(Math.log10(v));
  const n = v / potencia;
  const paso = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return paso * potencia;
}

export function formatoCompacto(v: number): string {
  if (v >= 10000) return `$${Math.round(v / 1000)}K`;
  if (v >= 1000) return `$${(v / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `$${Math.round(v)}`;
}
