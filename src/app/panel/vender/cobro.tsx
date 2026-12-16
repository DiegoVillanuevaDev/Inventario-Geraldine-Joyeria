"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, CreditCard, Landmark, MessageCircle, X } from "lucide-react";
import { useCerrarConAtras } from "@/lib/capa";
import { formatearDolares } from "@/lib/formato";
import {
  billetesSugeridos,
  errorDescuento,
  sinStockSuficiente,
  totales,
  type Canal,
  type Carrito,
  type Descuento,
  type MetodoPago,
} from "@/lib/venta/carrito";
import { enlaceWhatsApp, telefonoValido, textoRecibo, type DatosTienda, type ResumenVenta } from "@/lib/venta/recibo";

export type DatosCobro = {
  /** El total que se vio en pantalla: si la base calcula otro, no se cobra. */
  total: number;
  metodo: MetodoPago;
  montoRecibido: number | null;
  descuento: Descuento;
  canal: Canal;
  nota: string;
};

export type ResultadoCobro =
  | { ok: true; venta: ResumenVenta }
  /** precioCambio: el carrito ya trae los precios nuevos; hay que ver el total y elegir otra vez cómo paga. */
  | { ok: false; mensaje: string; sinConexion: boolean; precioCambio?: boolean };

/** Código de error de cobrar_venta / cobrar_apartado cuando el total ya no es el que se vio. */
export const PRECIO_CAMBIO = "GC001";

const CANALES: { valor: Canal; texto: string }[] = [
  { valor: "local", texto: "En tienda" },
  { valor: "whatsapp", texto: "WhatsApp" },
  { valor: "instagram", texto: "Instagram" },
  { valor: "facebook", texto: "Facebook" },
  { valor: "tiktok", texto: "TikTok" },
  { valor: "otro", texto: "Otro" },
];

type Estado =
  | { fase: "elegir"; aviso?: string }
  | { fase: "procesando" }
  | { fase: "error"; mensaje: string; sinConexion: boolean; datos: DatosCobro }
  | { fase: "listo"; venta: ResumenVenta };

export function Cobro({
  carrito,
  tienda,
  cobrar,
  alCerrar,
  alNuevaVenta,
  canalFijo,
  textoTerminar = "Nueva venta",
}: {
  textoTerminar?: string;
  /** Si viene (p. ej. cobrar un apartado de la web), no se pregunta el canal. */
  canalFijo?: string;
  carrito: Carrito;
  tienda: DatosTienda;
  cobrar: (datos: DatosCobro) => Promise<ResultadoCobro>;
  alCerrar: () => void;
  alNuevaVenta: () => void;
}) {
  const [estado, setEstado] = useState<Estado>({ fase: "elegir" });
  const [opciones, setOpciones] = useState(false);
  const [tipoDescuento, setTipoDescuento] = useState<"monto" | "porcentaje">("monto");
  const [valorDescuento, setValorDescuento] = useState("");
  const [canal, setCanal] = useState<Canal>("local");
  const [nota, setNota] = useState("");
  const [otroMonto, setOtroMonto] = useState("");

  const descuento: Descuento = valorDescuento.trim() ? { tipo: tipoDescuento, valor: Number(valorDescuento) } : null;
  const t = totales(carrito, descuento);
  const problemaDescuento = errorDescuento(descuento, t.subtotal);
  const faltantes = sinStockSuficiente(carrito);
  const recibidoOtro = Number(otroMonto);
  const otroValido = otroMonto.trim() !== "" && Number.isFinite(recibidoOtro) && recibidoOtro >= t.total;

  async function pagar(metodo: MetodoPago, montoRecibido: number | null = null) {
    if (problemaDescuento) return;
    await enviar({ total: t.total, metodo, montoRecibido, descuento, canal, nota });
  }

  async function enviar(datos: DatosCobro) {
    setEstado({ fase: "procesando" });
    const r = await cobrar(datos);
    if (r.ok) setEstado({ fase: "listo", venta: r.venta });
    else if (r.precioCambio) {
      setOtroMonto("");
      setEstado({ fase: "elegir", aviso: r.mensaje });
    } else setEstado({ fase: "error", mensaje: r.mensaje, sinConexion: r.sinConexion, datos });
  }

  useCerrarConAtras(() => {
    if (estado.fase === "listo") alNuevaVenta();
    else if (estado.fase !== "procesando") alCerrar();
  });

  if (estado.fase === "listo") {
    return (
      <Hoja>
        <VentaLista venta={estado.venta} tienda={tienda} alNuevaVenta={alNuevaVenta} textoTerminar={textoTerminar} />
      </Hoja>
    );
  }

  const ocupado = estado.fase === "procesando";

  return (
    <Hoja alCerrar={ocupado ? undefined : alCerrar}>
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="text-xl text-tinta-suave">Total a cobrar</p>
        <p className="font-marca text-6xl font-semibold text-cafe">{formatearDolares(t.total)}</p>
        {t.descuento > 0 && (
          <p className="text-lg text-tinta-suave">
            {formatearDolares(t.subtotal)} − {formatearDolares(t.descuento)} de descuento
          </p>
        )}
      </div>

      {estado.fase === "elegir" && estado.aviso && (
        <p role="alert" className="flex gap-2 rounded-2xl bg-alerta-claro p-4 text-lg font-semibold text-alerta">
          <AlertTriangle className="size-6 shrink-0" /> {estado.aviso}
        </p>
      )}

      {faltantes.length > 0 && (
        <p className="flex gap-2 rounded-2xl bg-alerta-claro p-3 text-alerta">
          <AlertTriangle className="size-6 shrink-0" />
          <span>
            {faltantes
              .map(
                (l) =>
                  `${l.producto.codigo}: hay ${Math.max(l.producto.disponible, 0)}${l.producto.reservado ? ` (+${l.producto.reservado} apartada${l.producto.reservado > 1 ? "s" : ""} en la web)` : ""}, vendes ${l.cantidad}`,
              )
              .join(" · ")}
            .
            Se puede vender igual; revisa el inventario después.
          </span>
        </p>
      )}

      {estado.fase === "error" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-peligro bg-peligro-claro p-4">
          <p className="text-lg font-semibold text-peligro">{estado.mensaje}</p>
          {estado.sinConexion && (
            <p>La venta no se pierde ni se duplica: toca Reintentar cuando vuelva el internet.</p>
          )}
          <Boton onClick={() => void enviar(estado.datos)}>Reintentar</Boton>
        </div>
      )}

      {estado.fase !== "error" && (
        <>
          <section className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold text-cafe">Efectivo</h3>
            <div className="grid grid-cols-3 gap-2">
              {billetesSugeridos(t.total).map((monto, i) => (
                <Boton key={monto} onClick={() => pagar("efectivo", monto)} disabled={ocupado || !!problemaDescuento} grande>
                  {i === 0 ? (
                    <span className="flex flex-col leading-tight">
                      <span className="text-base font-normal">Exacto</span>
                      {formatearDolares(monto)}
                    </span>
                  ) : (
                    formatearDolares(monto)
                  )}
                </Boton>
              ))}
              {t.total === 0 && (
                <Boton onClick={() => pagar("efectivo")} disabled={ocupado || !!problemaDescuento} grande>
                  Registrar ($0)
                </Boton>
              )}
            </div>
            <div className="flex gap-2">
              <input
                inputMode="decimal"
                placeholder="Otro monto recibido"
                value={otroMonto}
                onChange={(e) => setOtroMonto(e.target.value.replace(",", "."))}
                className="min-h-14 flex-1 rounded-2xl border border-borde bg-white px-4 text-xl"
              />
              <Boton onClick={() => pagar("efectivo", recibidoOtro)} disabled={ocupado || !otroValido || !!problemaDescuento}>
                {otroValido ? `Cambio ${formatearDolares(recibidoOtro - t.total)}` : "Cobrar"}
              </Boton>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-2">
            <Boton onClick={() => pagar("transferencia")} disabled={ocupado || !!problemaDescuento} grande>
              <Landmark className="size-7" /> Transferencia
            </Boton>
            <Boton onClick={() => pagar("tarjeta")} disabled={ocupado || !!problemaDescuento} grande>
              <CreditCard className="size-7" /> Tarjeta
            </Boton>
          </section>

          <section className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => setOpciones((o) => !o)}
              className="flex items-center gap-2 self-start py-2 text-lg text-tinta-suave"
              aria-expanded={opciones}
            >
              <ChevronDown className={`size-5 transition-transform ${opciones ? "rotate-180" : ""}`} />
              {canalFijo ? "Descuento y nota" : "Descuento, canal y nota"}
              {(descuento || canal !== "local" || nota) && <span className="size-2 rounded-full bg-oro" />}
            </button>
            {opciones && (
              <div className="flex flex-col gap-4 rounded-2xl border border-borde p-4">
                <div className="flex flex-col gap-2">
                  <span className="font-semibold">Descuento</span>
                  <div className="flex gap-2">
                    <div className="flex overflow-hidden rounded-2xl border border-borde">
                      {(["monto", "porcentaje"] as const).map((tipo) => (
                        <button
                          key={tipo}
                          type="button"
                          onClick={() => setTipoDescuento(tipo)}
                          className={`min-h-14 px-5 text-xl ${tipoDescuento === tipo ? "bg-oro-oscuro text-white" : "bg-white"}`}
                        >
                          {tipo === "monto" ? "$" : "%"}
                        </button>
                      ))}
                    </div>
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      value={valorDescuento}
                      onChange={(e) => setValorDescuento(e.target.value.replace(",", "."))}
                      className="min-h-14 w-32 rounded-2xl border border-borde bg-white px-4 text-xl"
                    />
                  </div>
                  {problemaDescuento && <span className="text-peligro">{problemaDescuento}</span>}
                </div>
                {!canalFijo && (
                <div className="flex flex-col gap-2">
                  <span className="font-semibold">¿Dónde se vendió?</span>
                  <div className="flex flex-wrap gap-2">
                    {CANALES.map((c) => (
                      <button
                        key={c.valor}
                        type="button"
                        onClick={() => setCanal(c.valor)}
                        className={`min-h-12 rounded-full border px-4 text-lg ${
                          canal === c.valor ? "border-oro bg-oro-oscuro text-white" : "border-borde bg-white"
                        }`}
                      >
                        {c.texto}
                      </button>
                    ))}
                  </div>
                </div>
                )}
                <label className="flex flex-col gap-2">
                  <span className="font-semibold">Nota</span>
                  <input
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    maxLength={200}
                    placeholder="Opcional"
                    className="min-h-14 rounded-2xl border border-borde bg-white px-4 text-lg"
                  />
                </label>
              </div>
            )}
          </section>
        </>
      )}

      {ocupado && (
        <p className="flex items-center justify-center gap-3 text-xl" aria-live="polite">
          <span className="size-6 animate-spin rounded-full border-4 border-oro-claro border-t-oro" /> Registrando la venta…
        </p>
      )}
    </Hoja>
  );
}

function VentaLista({
  venta,
  tienda,
  alNuevaVenta,
  textoTerminar,
}: {
  venta: ResumenVenta;
  tienda: DatosTienda;
  alNuevaVenta: () => void;
  textoTerminar: string;
}) {
  const [telefono, setTelefono] = useState("");
  const cambio = Number(venta.cambio ?? 0);
  const avisos = venta.advertencias ?? [];
  const metodo = venta.pagos[0]?.metodo;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-2 text-center">
        <CheckCircle2 className="size-16 text-exito" strokeWidth={1.5} />
        <p className="text-2xl font-semibold text-exito">Venta registrada · {venta.folio}</p>
        <p className="text-xl">
          {formatearDolares(venta.total)}
          {metodo && metodo !== "efectivo" && ` · ${metodo === "transferencia" ? "Transferencia" : metodo === "tarjeta" ? "Tarjeta" : "Otro"}`}
        </p>
        {venta.monto_recibido !== null && (
          <p className="mt-2 rounded-3xl bg-oro-claro px-8 py-4">
            <span className="block text-lg text-tinta-suave">Cambio</span>
            <span className="font-marca text-6xl font-semibold text-cafe">{formatearDolares(cambio)}</span>
          </p>
        )}
        {venta.repetida && <p className="text-tinta-suave">Esta venta ya se había registrado: no se duplicó.</p>}
      </div>

      {avisos.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-2xl bg-alerta-claro p-3 text-alerta">
          {avisos.map((a, i) => (
            <li key={i} className="flex gap-2">
              <AlertTriangle className="size-5 shrink-0" />
              {a.tipo === "stock_insuficiente"
                ? `${a.codigo}: se vendió sin stock suficiente (había ${a.stock}). Revisa el inventario.`
                : `${a.codigo} estaba archivado.`}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={alNuevaVenta}
        autoFocus
        className="flex min-h-20 items-center justify-center rounded-2xl bg-oro-oscuro text-2xl font-semibold text-white active:bg-cafe"
      >
        {textoTerminar}
      </button>

      <div className="flex flex-col gap-2 rounded-2xl border border-borde p-4">
        <span className="font-semibold">Recibo por WhatsApp</span>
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
            <MessageCircle className="size-6" /> Enviar
          </a>
        </div>
        <span className="text-sm text-tinta-suave">Sin número, WhatsApp te deja elegir el contacto.</span>
      </div>
    </div>
  );
}

function Hoja({ children, alCerrar }: { children: ReactNode; alCerrar?: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="Cobrar">
      <div className="relative flex max-h-[95dvh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-t-3xl bg-fondo p-5 shadow-2xl sm:rounded-3xl sm:p-8">
        {alCerrar && (
          <button
            type="button"
            onClick={alCerrar}
            aria-label="Volver al carrito"
            className="absolute right-3 top-3 flex size-14 items-center justify-center rounded-full text-tinta-suave active:bg-oro-claro"
          >
            <X className="size-7" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function Boton({
  children,
  onClick,
  disabled,
  grande = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  grande?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        "flex items-center justify-center gap-2 rounded-2xl border border-oro-oscuro bg-superficie px-4 font-semibold text-cafe transition-transform active:scale-[0.97] active:bg-oro-claro disabled:opacity-40",
        grande ? "min-h-20 text-2xl" : "min-h-14 text-xl",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
