"use client";

import { useId, useState, type ReactNode } from "react";
import { avisos, validarFormulario, type DatosProducto, type Errores, type FormularioProducto } from "@/lib/productos/formulario";
import { useSugerencias } from "./datos";

/**
 * Formulario de producto (nuevo o editar). Lo esencial arriba (nombre,
 * precio, stock); el resto en "Más detalles" para no abrumar.
 */
export function FormularioProductoUI({
  inicial,
  nuevo,
  codigoBloqueado,
  guardando,
  errorServidor,
  alGuardar,
  alCancelar,
}: {
  inicial: FormularioProducto;
  nuevo: boolean;
  /** El código ya tiene movimientos: no se puede cambiar. */
  codigoBloqueado?: boolean;
  guardando: boolean;
  errorServidor: string | null;
  alGuardar: (datos: DatosProducto, stockInicial: number) => void;
  alCancelar: () => void;
}) {
  const [f, setF] = useState(inicial);
  const [stock, setStock] = useState(nuevo ? "1" : "");
  const [errores, setErrores] = useState<Errores>({});
  const [detalles, setDetalles] = useState(!nuevo);
  const { modelos, proveedores } = useSugerencias();
  const idModelos = useId();
  const idProveedores = useId();

  const poner = <K extends keyof FormularioProducto>(k: K, v: FormularioProducto[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrores((e) => ({ ...e, [k]: undefined }));
  };

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = validarFormulario(f, nuevo ? stock : undefined);
    if (!r.ok) {
      setErrores(r.errores);
      if (r.errores.codigo || r.errores.stock_minimo) setDetalles(true);
      return;
    }
    setErrores({});
    alGuardar(r.datos, r.stock);
  }

  // Aviso que no bloquea (costo mayor que precio).
  const aviso = costoMayor(f);
  const errorCosto = errores.costo_unitario && avisos(errores).length === 0 ? errores.costo_unitario : undefined;

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
      <Campo etiqueta="Nombre" error={errores.nombre}>
        <input
          value={f.nombre}
          onChange={(e) => poner("nombre", e.target.value)}
          placeholder="Ej.: Aretes de cisne"
          maxLength={120}
          autoFocus={nuevo}
          className={clasesInput(errores.nombre)}
        />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Precio de venta" error={errores.precio_venta}>
          <Dinero valor={f.precio_venta} alCambiar={(v) => poner("precio_venta", v)} error={errores.precio_venta} />
        </Campo>
        <Campo etiqueta="Costo (opcional)" error={errorCosto}>
          <Dinero valor={f.costo_unitario} alCambiar={(v) => poner("costo_unitario", v)} />
        </Campo>
      </div>
      {aviso && <p className="-mt-2 rounded-xl bg-alerta-claro px-3 py-2 text-alerta">{aviso}</p>}

      {nuevo && (
        <Campo etiqueta="Piezas que entran ahora" error={errores.stock_inicial} ayuda="Puedes dejarlo en 0 y registrar la entrada después.">
          <Contador valor={stock} alCambiar={setStock} error={errores.stock_inicial} />
        </Campo>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Etiqueta</legend>
        <div className="grid grid-cols-2 gap-2">
          <Opcion activa={!f.es_grupal} onClick={() => poner("es_grupal", false)} titulo="Por pieza" detalle="Una etiqueta en cada pieza" />
          <Opcion activa={f.es_grupal} onClick={() => poner("es_grupal", true)} titulo="Stand" detalle="Un QR para todo el código" />
        </div>
      </fieldset>

      {!detalles ? (
        <button
          type="button"
          onClick={() => setDetalles(true)}
          className="min-h-12 self-start rounded-xl px-2 text-lg text-oro-oscuro underline underline-offset-4"
        >
          Más detalles (modelo, color, material, descripción…)
        </button>
      ) : (
        <div className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4">
          <Campo
            etiqueta="Código"
            error={errores.codigo}
            ayuda={codigoBloqueado ? "Ya tiene ventas o entradas: el código no se puede cambiar." : undefined}
          >
            <input
              value={f.codigo}
              onChange={(e) => poner("codigo", e.target.value.toUpperCase())}
              disabled={codigoBloqueado}
              autoCapitalize="characters"
              className={`${clasesInput(errores.codigo)} font-mono disabled:bg-fondo disabled:text-tinta-suave`}
            />
          </Campo>

          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Modelo" ayuda="Agrupa colores o tallas de la misma pieza.">
              <input value={f.modelo} onChange={(e) => poner("modelo", e.target.value)} list={idModelos} className={clasesInput()} />
              <datalist id={idModelos}>
                {modelos.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Campo>
            <Campo etiqueta="Color">
              <input value={f.color} onChange={(e) => poner("color", e.target.value)} className={clasesInput()} />
            </Campo>
            <Campo etiqueta="Material">
              <input value={f.material} onChange={(e) => poner("material", e.target.value)} className={clasesInput()} />
            </Campo>
            <Campo etiqueta="Proveedor">
              <input value={f.proveedor} onChange={(e) => poner("proveedor", e.target.value)} list={idProveedores} className={clasesInput()} />
              <datalist id={idProveedores}>
                {proveedores.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </Campo>
          </div>

          <fieldset>
            <legend className="mb-2 text-lg font-semibold">Piedra</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["ninguna", "Sin piedra"],
                  ["circonia", "Circonia"],
                  ["natural", "Natural"],
                ] as const
              ).map(([v, n]) => (
                <Pastilla key={v} activa={f.tipo_piedra === v} onClick={() => poner("tipo_piedra", v)}>
                  {n}
                </Pastilla>
              ))}
            </div>
            {f.tipo_piedra !== "ninguna" && (
              <input
                value={f.piedra_nombre}
                onChange={(e) => poner("piedra_nombre", e.target.value)}
                placeholder={f.tipo_piedra === "natural" ? "Ej.: cuarzo rosa" : "Ej.: circonia blanca"}
                aria-label="Nombre de la piedra"
                className={`${clasesInput()} mt-2`}
              />
            )}
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-lg font-semibold">Origen</legend>
            <div className="flex flex-wrap gap-2">
              <Pastilla activa={f.origen === "comprada"} onClick={() => poner("origen", "comprada")}>
                Comprada
              </Pastilla>
              <Pastilla activa={f.origen === "hecha_a_mano"} onClick={() => poner("origen", "hecha_a_mano")}>
                Hecha a mano
              </Pastilla>
              <Pastilla activa={f.origen === ""} onClick={() => poner("origen", "")}>
                No sé
              </Pastilla>
            </div>
          </fieldset>

          <Campo etiqueta="Avisar stock bajo cuando queden menos de" error={errores.stock_minimo}>
            <Contador valor={f.stock_minimo} alCambiar={(v) => poner("stock_minimo", v)} error={errores.stock_minimo} />
          </Campo>

          <Campo etiqueta="Descripción (para la web)">
            <textarea
              value={f.descripcion}
              onChange={(e) => poner("descripcion", e.target.value)}
              rows={3}
              maxLength={1000}
              className={`${clasesInput()} py-3`}
            />
          </Campo>
          <Campo etiqueta="Notas internas">
            <input value={f.notas} onChange={(e) => poner("notas", e.target.value)} maxLength={300} className={clasesInput()} />
          </Campo>
        </div>
      )}

      {errorServidor && (
        <p role="alert" className="rounded-2xl bg-peligro-claro p-4 text-lg text-peligro">
          {errorServidor}
        </p>
      )}
      {Object.entries(errores).some(([k, v]) => v && !(k === "costo_unitario" && !errorCosto)) && (
        <p role="alert" className="text-peligro">
          Revisa los campos marcados.
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={guardando}
          className="flex min-h-16 flex-1 items-center justify-center rounded-2xl bg-oro-oscuro text-xl font-semibold text-white active:bg-cafe disabled:opacity-50"
        >
          {guardando ? "Guardando…" : nuevo ? "Crear producto" : "Guardar cambios"}
        </button>
        <button type="button" onClick={alCancelar} className="min-h-16 rounded-2xl border border-borde bg-white px-6 text-lg">
          Cancelar
        </button>
      </div>
    </form>
  );
}

function costoMayor(f: FormularioProducto): string | undefined {
  const p = Number(f.precio_venta);
  const c = Number(f.costo_unitario);
  if (f.precio_venta && f.costo_unitario && Number.isFinite(p) && Number.isFinite(c) && c > p) {
    return "El costo es mayor que el precio. ¿Está bien?";
  }
  return undefined;
}

const clasesInput = (error?: string) =>
  `min-h-14 w-full rounded-2xl border bg-white px-4 text-xl ${error ? "border-peligro" : "border-borde"}`;

function Campo({ etiqueta, error, ayuda, children }: { etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-lg font-semibold">{etiqueta}</span>
      {children}
      {error ? <span className="text-peligro">{error}</span> : ayuda ? <span className="text-sm text-tinta-suave">{ayuda}</span> : null}
    </label>
  );
}

function Dinero({ valor, alCambiar, error }: { valor: string; alCambiar: (v: string) => void; error?: string }) {
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-tinta-suave">
        $
      </span>
      <input
        inputMode="decimal"
        value={valor}
        onChange={(e) => alCambiar(e.target.value.replace(",", "."))}
        placeholder="0.00"
        className={`${clasesInput(error)} pl-9`}
      />
    </span>
  );
}

/** Número entero con botones − y + grandes. */
export function Contador({ valor, alCambiar, error, minimo = 0 }: { valor: string; alCambiar: (v: string) => void; error?: string; minimo?: number }) {
  const n = Number(valor) || 0;
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => alCambiar(String(Math.max(minimo, n - 1)))}
        aria-label="Uno menos"
        className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-borde bg-white text-2xl active:bg-oro-claro"
      >
        −
      </button>
      <input
        inputMode="numeric"
        value={valor}
        onChange={(e) => alCambiar(e.target.value.replace(/[^\d-]/g, ""))}
        className={`${clasesInput(error).replace("w-full", "w-20")} text-center`}
      />
      <button
        type="button"
        onClick={() => alCambiar(String(n + 1))}
        aria-label="Uno más"
        className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-borde bg-white text-2xl active:bg-oro-claro"
      >
        +
      </button>
    </span>
  );
}

function Opcion({ activa, onClick, titulo, detalle }: { activa: boolean; onClick: () => void; titulo: string; detalle: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`flex min-h-16 flex-col items-start justify-center rounded-2xl border-2 px-4 py-2 text-left ${
        activa ? "border-oro bg-oro-claro" : "border-borde bg-white"
      }`}
    >
      <span className="text-lg font-semibold">{titulo}</span>
      <span className="text-sm text-tinta-suave">{detalle}</span>
    </button>
  );
}

function Pastilla({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`min-h-12 rounded-full border px-4 ${activa ? "border-oro-oscuro bg-oro-oscuro text-white" : "border-borde bg-white"}`}
    >
      {children}
    </button>
  );
}
