"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Gem, Minus, Plus, Receipt, Search, Trash2, X, XCircle } from "lucide-react";
import { EscanerCamara } from "@/components/escaner-camara";
import { normalizarCodigo } from "@/lib/codigos";
import { esErrorDeRed, quedoEnDuda, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { formatearDolares } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { avisoEscaneo } from "@/lib/venta/aviso";
import {
  agregar,
  buscar,
  cambiarCantidad,
  itemsParaVenta,
  piezas,
  quitarVendido,
  totales,
  type Carrito,
  type ProductoVenta,
} from "@/lib/venta/carrito";
import { crearDetectorLector } from "@/lib/venta/lector-usb";
import type { ResumenVenta } from "@/lib/venta/recibo";
import { usePerfil } from "../sesion";
import { Cobro, PRECIO_CAMBIO, type DatosCobro, type ResultadoCobro } from "./cobro";
import { useCatalogo, useMiniaturas, useTienda } from "./datos";
import { VentaAnterior } from "./venta-anterior";

const CLAVE_GUARDADO = "gery:pos:v1";

/** Venta en curso que se mandó pero no se sabe si llegó (sin internet). */
type Pendiente = { id: string; firma: string };
type Guardado = { carrito: Carrito; pendiente: Pendiente | null };
type Aviso = { ok: boolean; mensaje: string; n: number };

function leerGuardado(): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_GUARDADO) ?? "null") as Guardado | null;
    if (g && Array.isArray(g.carrito)) return { carrito: g.carrito, pendiente: g.pendiente ?? null };
  } catch {}
  return { carrito: [], pendiente: null };
}

export function PuntoDeVenta() {
  const perfil = usePerfil();
  // Solo en el cliente y con sesión: aquí ya se puede leer localStorage.
  if (!perfil) return null;
  return <Pos />;
}

function Pos() {
  const { productos, error, recargar, porCodigo, porId } = useCatalogo();
  const tienda = useTienda();
  const [inicial] = useState(leerGuardado);
  const [carrito, setCarrito] = useState<Carrito>(inicial.carrito);
  const pendiente = useRef<Pendiente | null>(inicial.pendiente);
  const [consulta, setConsulta] = useState("");
  const [camara, setCamara] = useState(false);
  const [cobrando, setCobrando] = useState(false);
  /** La hoja de cobro ya muestra "Venta registrada": escanear empieza la siguiente. */
  const [vendida, setVendida] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const contador = useRef(0);
  /** Venta que quedó en duda y la base confirma que sí se guardó. */
  const [anterior, setAnterior] = useState<ResumenVenta | null>(null);
  const [revisando, setRevisando] = useState(false);
  /** Id del cobro abierto: "Reintentar" ahí mismo reusa el id y no duplica. */
  const intento = useRef<string | null>(null);
  const enviando = useRef(false);
  const carritoActual = useRef(inicial.carrito);

  const guardar = useCallback(() => {
    try {
      localStorage.setItem(CLAVE_GUARDADO, JSON.stringify({ carrito: carritoActual.current, pendiente: pendiente.current }));
    } catch {}
  }, []);

  useEffect(() => {
    carritoActual.current = carrito;
    guardar();
  }, [carrito, guardar]);

  const cambiarPendiente = useCallback(
    (p: Pendiente | null) => {
      pendiente.current = p;
      intento.current = p?.id ?? null;
      guardar();
    },
    [guardar],
  );

  /**
   * Si un cobro anterior quedó en duda, pregunta a la base si se guardó. Es un
   * paso aparte: nunca toca el carrito, que puede ser ya el de otra clienta.
   */
  const revisarPendiente = useCallback(async (): Promise<"nada" | "registrada" | "sin-respuesta"> => {
    const previo = pendiente.current;
    if (!previo || enviando.current) return "nada";
    const { data, error } = await supabaseNavegador().rpc("venta_resumen", { p_venta_id: previo.id });
    if (pendiente.current?.id !== previo.id || enviando.current) return "nada";
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      return "sin-respuesta";
    }
    reportarExito();
    const venta = data as unknown as ResumenVenta | null;
    if (!venta || venta.estado === "anulada") {
      cambiarPendiente(null);
      return "nada";
    }
    setCobrando(false);
    setAnterior(venta);
    return "registrada";
  }, [cambiarPendiente]);

  useEffect(() => {
    void revisarPendiente();
  }, [revisarPendiente]);

  // Con el catálogo recién cargado, refrescar precio y stock de lo que ya está en el carrito.
  const carritoVigente = useMemo(
    () => carrito.map((l) => ({ ...l, producto: porId.get(l.producto.id) ?? l.producto })),
    [carrito, porId],
  );

  const mostrar = useCallback((ok: boolean, mensaje: string) => {
    avisoEscaneo(ok);
    setAviso({ ok, mensaje, n: ++contador.current });
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso((a) => (a?.n === aviso.n ? null : a)), 2500);
    return () => clearTimeout(t);
  }, [aviso]);

  const agregarProducto = useCallback(
    (p: ProductoVenta) => {
      setCarrito((c) => agregar(c, p));
      mostrar(true, `${p.codigo} · ${p.nombre}`);
    },
    [mostrar],
  );

  /** Lo que llega del escáner (cámara o USB) o del buscador. */
  const agregarCodigo = useCallback(
    (texto: string): { ok: boolean; mensaje: string } => {
      const codigo = normalizarCodigo(texto);
      if (!codigo) {
        mostrar(false, `"${texto.slice(0, 30)}" no es un código de producto`);
        return { ok: false, mensaje: "No es un código de producto" };
      }
      const p = porCodigo.get(codigo);
      if (!p) {
        void recargar(); // quizá se creó después de abrir esta pantalla
        mostrar(false, `${codigo} no está registrado`);
        return { ok: false, mensaje: `${codigo} no está registrado` };
      }
      agregarProducto(p);
      return { ok: true, mensaje: `${p.codigo} · ${p.nombre}` };
    },
    [porCodigo, recargar, agregarProducto, mostrar],
  );

  // Lector USB/Bluetooth: escribe muy rápido y termina con Enter.
  const ocupado = (cobrando && !vendida) || camara || anterior !== null;
  useEffect(() => {
    if (ocupado) return;
    const detector = crearDetectorLector();
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target;
      if (destino instanceof Element && destino.closest("input, textarea, select, [contenteditable=true]")) return;
      const leido = detector.tecla(e.key, e.timeStamp);
      if (leido || detector.enCurso()) e.preventDefault();
      if (leido && agregarCodigo(leido).ok) setCobrando(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [ocupado, agregarCodigo]);

  const resultados = useMemo(() => (productos ? buscar(productos, consulta, 24) : []), [productos, consulta]);
  const miniaturas = useMiniaturas([...resultados, ...carritoVigente.map((l) => l.producto)].map((p) => p.foto_principal));
  const t = totales(carritoVigente);

  function alEnter() {
    const codigo = normalizarCodigo(consulta);
    if (codigo && porCodigo.has(codigo)) agregarProducto(porCodigo.get(codigo)!);
    else if (resultados.length === 1) agregarProducto(resultados[0]);
    else if (codigo) agregarCodigo(consulta);
    else return;
    setConsulta("");
  }

  const cobrar = useCallback(
    async (datos: DatosCobro): Promise<ResultadoCobro> => {
      const supabase = supabaseNavegador();
      const items = itemsParaVenta(carritoVigente);
      const firma = JSON.stringify({ items, datos });
      const sinRespuesta: ResultadoCobro = { ok: false, mensaje: "Sin conexión: no se sabe si la venta se guardó.", sinConexion: true };

      const previo = pendiente.current;
      if (previo && !(intento.current === previo.id && previo.firma === firma)) {
        // Quedó en duda un cobro de antes: primero se aclara ese.
        const r = await revisarPendiente();
        if (r === "registrada") return { ok: false, mensaje: "La venta anterior sí se guardó.", sinConexion: false };
        if (r === "sin-respuesta") return sinRespuesta;
      }
      const id = pendiente.current?.id ?? crypto.randomUUID();
      cambiarPendiente({ id, firma });

      enviando.current = true;
      const { data, error } = await supabase.rpc("cobrar_venta", {
        p_venta_id: id,
        p_total_esperado: datos.total,
        p_items: items,
        p_metodo_pago: datos.metodo,
        p_canal: datos.canal,
        p_descuento_tipo: datos.descuento?.tipo,
        p_descuento_valor: datos.descuento?.valor ?? 0,
        p_nota: datos.nota.trim() || undefined,
        p_monto_recibido: datos.montoRecibido ?? undefined,
      });
      enviando.current = false;

      if (error) {
        if (esErrorDeRed(error)) reportarFalloDeRed();
        // 23505: otro envío de esta misma venta se guardó mientras tanto.
        if (quedoEnDuda(error) || error.code === "23505") return sinRespuesta;
        cambiarPendiente(null); // la base la rechazó: no quedó nada
        if (error.code === PRECIO_CAMBIO) {
          await recargar(); // el total en pantalla pasa a ser el nuevo
          return { ok: false, mensaje: error.message, sinConexion: false, precioCambio: true };
        }
        return { ok: false, mensaje: error.message || "No se pudo registrar la venta.", sinConexion: false };
      }
      reportarExito();
      cambiarPendiente(null);
      const venta = data as unknown as ResumenVenta;
      if (venta.estado === "anulada") {
        return { ok: false, mensaje: `La venta ${venta.folio} ya se había anulado. Toca Reintentar para registrarla de nuevo.`, sinConexion: false };
      }
      setCarrito([]);
      setVendida(true);
      void recargar();
      return { ok: true, venta };
    },
    [carritoVigente, cambiarPendiente, revisarPendiente, recargar],
  );

  async function abrirCobro() {
    if (pendiente.current) {
      setRevisando(true);
      const r = await revisarPendiente();
      setRevisando(false);
      if (r === "registrada") return;
    }
    intento.current = null; // cobro nuevo: no es un reintento del anterior
    setVendida(false);
    setCobrando(true);
  }

  function cerrarCobro() {
    setCobrando(false);
    void revisarPendiente();
  }

  function vaciar() {
    if (carrito.length > 0 && window.confirm("¿Quitar todo del carrito?")) setCarrito([]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col landscape:md:flex-row">
      {/* Buscar / escanear */}
      <section
        className={`flex flex-col gap-4 p-4 sm:p-6 landscape:md:flex-1 ${carrito.length === 0 || consulta.trim() ? "flex-1" : ""}`}
      >
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-marca text-3xl font-semibold text-cafe">Vender</h1>
          <Link
            href="/panel/ventas"
            className="flex min-h-12 items-center gap-2 rounded-xl border border-borde bg-superficie px-4 text-lg text-cafe active:bg-oro-claro"
          >
            <Receipt className="size-5" /> Ventas de hoy
          </Link>
        </div>

        <div className="flex gap-3">
          <label className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-4 size-6 text-tinta-suave" aria-hidden />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), alEnter())}
              placeholder="Código o nombre"
              aria-label="Buscar producto por código o nombre"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-h-16 w-full rounded-2xl border border-borde bg-white pl-13 pr-12 text-xl outline-none focus:border-oro"
            />
            {consulta && (
              <button
                type="button"
                onClick={() => setConsulta("")}
                aria-label="Borrar búsqueda"
                className="absolute right-2 flex size-12 items-center justify-center text-tinta-suave"
              >
                <X className="size-6" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setCamara(true)}
            className="flex min-h-16 items-center gap-2 rounded-2xl bg-oro-oscuro px-5 text-xl font-semibold text-white active:bg-cafe"
          >
            <Camera className="size-7" /> <span className="hidden sm:inline">Escanear</span>
          </button>
        </div>

        {error && (
          <p className="flex items-center justify-between gap-3 rounded-2xl bg-peligro-claro p-4 text-peligro">
            {error}
            <button type="button" onClick={() => void recargar()} className="min-h-12 rounded-xl bg-white px-4 font-semibold">
              Reintentar
            </button>
          </p>
        )}

        {consulta.trim() ? (
          resultados.length > 0 ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
              {resultados.map((p) => (
                <li key={p.id}>
                  <TarjetaProducto
                    producto={p}
                    foto={p.foto_principal ? miniaturas.get(p.foto_principal) : undefined}
                    alTocar={() => {
                      agregarProducto(p);
                      setConsulta("");
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-xl text-tinta-suave">
              {productos ? `Nada coincide con "${consulta}".` : "Cargando productos…"}
            </p>
          )
        ) : (
          <button
            type="button"
            onClick={() => setCamara(true)}
            className={[
              "flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-borde text-center text-tinta-suave active:bg-oro-claro landscape:md:flex-1",
              // Con productos en el carrito (tablet vertical) se achica para dejar ver el carrito.
              carrito.length === 0 ? "flex-1 p-8" : "p-5",
            ].join(" ")}
          >
            <Camera className={carrito.length === 0 ? "size-16 text-oro" : "size-10 text-oro"} strokeWidth={1.5} />
            <span className="text-2xl font-semibold text-cafe">Escanea la etiqueta</span>
            <span className="text-lg">o busca arriba por código o nombre. El lector USB también funciona.</span>
          </button>
        )}
      </section>

      {/* Carrito */}
      <aside
        aria-label="Venta actual"
        className={`flex flex-col border-t border-borde bg-superficie landscape:md:w-[26rem] landscape:md:flex-none landscape:md:border-l landscape:md:border-t-0 ${
          carrito.length > 0 && !consulta.trim() ? "flex-1" : ""
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-xl font-semibold text-cafe">
            Venta actual {carrito.length > 0 && <span className="font-normal text-tinta-suave">· {piezas(carritoVigente)} pzs</span>}
          </h2>
          {carrito.length > 0 && (
            <button type="button" onClick={vaciar} className="min-h-12 px-3 text-tinta-suave">
              Vaciar
            </button>
          )}
        </div>

        {carrito.length === 0 ? (
          <p className="px-4 py-8 text-center text-lg text-tinta-suave">Aún no hay productos.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-borde overflow-y-auto px-4 landscape:md:flex-1">
            {carritoVigente.map((l) => (
              <LineaVenta
                key={l.producto.id}
                producto={l.producto}
                cantidad={l.cantidad}
                foto={l.producto.foto_principal ? miniaturas.get(l.producto.foto_principal) : undefined}
                alCambiar={(n) => setCarrito((c) => cambiarCantidad(c, l.producto.id, n))}
              />
            ))}
          </ul>
        )}

        <div className="sticky bottom-0 mt-auto border-t border-borde bg-superficie p-4">
          <button
            type="button"
            disabled={carrito.length === 0 || revisando}
            onClick={() => void abrirCobro()}
            className="flex min-h-20 w-full items-center justify-between rounded-2xl bg-oro-oscuro px-6 text-2xl font-semibold text-white active:bg-cafe disabled:opacity-40"
          >
            <span>{revisando ? "Un momento…" : "Cobrar"}</span>
            <span>{formatearDolares(t.total)}</span>
          </button>
        </div>
      </aside>

      {aviso && !camara && (
        <p
          key={aviso.n}
          aria-live="assertive"
          className={[
            "fixed inset-x-4 top-20 z-50 mx-auto flex max-w-xl items-center gap-3 rounded-2xl px-5 py-4 text-xl font-semibold text-white shadow-lg",
            aviso.ok ? "bg-exito" : "bg-peligro",
          ].join(" ")}
        >
          {aviso.ok ? <CheckCircle2 className="size-7 shrink-0" /> : <XCircle className="size-7 shrink-0" />}
          <span className="truncate">{aviso.mensaje}</span>
        </p>
      )}

      {camara && <EscanerCamara alLeer={agregarCodigo} alCerrar={() => setCamara(false)} />}

      {cobrando && (
        <Cobro
          carrito={carritoVigente}
          tienda={tienda}
          cobrar={cobrar}
          alCerrar={cerrarCobro}
          alNuevaVenta={() => setCobrando(false)}
        />
      )}

      {anterior && (
        <VentaAnterior
          venta={anterior}
          carrito={carritoVigente}
          alTerminar={(quitar) => {
            if (quitar) setCarrito((c) => quitarVendido(c, anterior.items));
            cambiarPendiente(null);
            setAnterior(null);
            void recargar();
          }}
        />
      )}
    </div>
  );
}

function Miniatura({ url, className }: { url?: string; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Supabase, ya comprimida
    <img src={url} alt="" loading="lazy" className={`${className} rounded-xl bg-oro-claro object-cover`} />
  ) : (
    <span className={`${className} flex items-center justify-center rounded-xl bg-oro-claro text-oro`}>
      <Gem className="size-1/2" strokeWidth={1.5} />
    </span>
  );
}

function EtiquetaStock({ p }: { p: ProductoVenta }) {
  const [texto, clase] =
    p.estado === "archivado"
      ? ["Archivado", "bg-borde text-tinta-suave"]
      : p.disponible <= 0
        ? (p.reservado ?? 0) > 0
          ? ["Apartada", "bg-alerta-claro text-alerta"]
          : ["Sin stock", "bg-alerta-claro text-alerta"]
        : p.es_grupal
          ? [`Stand · ${p.disponible}`, "bg-oro-claro text-cafe"]
          : p.disponible === 1
            ? ["Última pieza", "bg-oro-claro text-cafe"]
            : [`Quedan ${p.disponible}`, "bg-oro-claro text-cafe"];
  return <span className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${clase}`}>{texto}</span>;
}

function TarjetaProducto({ producto: p, foto, alTocar }: { producto: ProductoVenta; foto?: string; alTocar: () => void }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      className="flex w-full items-center gap-3 rounded-2xl border border-borde bg-superficie p-3 text-left transition-transform active:scale-[0.98] active:bg-oro-claro"
    >
      <Miniatura url={foto} className="size-20 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-semibold tracking-wide text-tinta-suave">{p.codigo}</span>
        <span className="line-clamp-2 text-lg leading-tight">{p.nombre}</span>
        <span className="flex items-center justify-between gap-2">
          <span className="text-xl font-semibold text-cafe">{formatearDolares(p.precio_venta)}</span>
          <EtiquetaStock p={p} />
        </span>
      </span>
    </button>
  );
}

function LineaVenta({
  producto: p,
  cantidad,
  foto,
  alCambiar,
}: {
  producto: ProductoVenta;
  cantidad: number;
  foto?: string;
  alCambiar: (n: number) => void;
}) {
  const falta = cantidad > p.disponible;
  return (
    <li className="flex items-center gap-3 py-3">
      <Miniatura url={foto} className="size-14 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-lg leading-tight">{p.nombre}</span>
        <span className="text-sm text-tinta-suave">
          {p.codigo} · {formatearDolares(p.precio_venta)}
          {p.es_grupal && " · stand"}
        </span>
        {falta && (
          <span className="flex items-center gap-1 text-sm text-alerta">
            <AlertTriangle className="size-4" /> Stock: {Math.max(p.disponible, 0)}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => alCambiar(cantidad - 1)}
          aria-label={cantidad === 1 ? `Quitar ${p.codigo}` : `Una menos de ${p.codigo}`}
          className="flex size-12 items-center justify-center rounded-xl border border-borde bg-white active:bg-oro-claro"
        >
          {cantidad === 1 ? <Trash2 className="size-5 text-peligro" /> : <Minus className="size-5" />}
        </button>
        <span className="w-8 text-center text-xl font-semibold" aria-label={`Cantidad ${cantidad}`}>
          {cantidad}
        </span>
        <button
          type="button"
          onClick={() => alCambiar(cantidad + 1)}
          aria-label={`Una más de ${p.codigo}`}
          className="flex size-12 items-center justify-center rounded-xl border border-borde bg-white active:bg-oro-claro"
        >
          <Plus className="size-5" />
        </button>
      </div>
    </li>
  );
}
