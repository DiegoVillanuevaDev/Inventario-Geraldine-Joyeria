"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, Download, ImageOff, Plus, Printer, QrCode, Search, X } from "lucide-react";
import { useAlVolver } from "@/lib/al-volver";
import { esErrorDeRed, quedoEnDuda, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { HOJAS, LIMITES_TERMICA, contar, medidaTermica, planificar, type Formato, type ItemEtiqueta } from "@/lib/etiquetas/formatos";
import { formatearDolares, hoySV } from "@/lib/formato";
import type { ProductoFicha } from "@/lib/productos/formulario";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { useProductos, mensajeError } from "../productos/datos";
import { Contador } from "../productos/formulario-producto";
import { useMiniaturas } from "../vender/datos";
import { usePerfil } from "../sesion";

type Modo = "pendientes" | "todo" | "elegir";
type Fila = { producto: ProductoFicha; cantidad: string };

type Preferencias = { formato: Formato; anchoMm: number; altoMm: number; guias: boolean };
const CLAVE_PREFS = "gery:etiquetas:preferencias";
const PREFS_INICIALES: Preferencias = { formato: "carta30", anchoMm: 50, altoMm: 30, guias: false };

function leerPreferencias(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE_PREFS) ?? "null") as Preferencias | null;
    if (p && typeof p.formato === "string") return { ...PREFS_INICIALES, ...p };
  } catch {}
  return PREFS_INICIALES;
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function EtiquetasPagina() {
  const perfil = usePerfil();
  if (!perfil) return null;
  if (!perfil.esGestor) {
    return <p className="p-10 text-center text-xl text-tinta-suave">Solo la dueña o un admin imprime etiquetas.</p>;
  }
  return <Etiquetas />;
}

function Etiquetas() {
  const codigoUrl = useSearchParams().get("codigo");
  const { productos, error: errorProductos } = useProductos();
  const [pendientes, setPendientes] = useState<Map<string, number> | null>(null);
  const [modo, setModo] = useState<Modo>(codigoUrl ? "elegir" : "pendientes");
  const [filas, setFilas] = useState<Fila[]>([]);
  const [prefs, setPrefs] = useState<Preferencias>(PREFS_INICIALES);
  const [saltar, setSaltar] = useState("0");
  const [saltarStands, setSaltarStands] = useState("0");
  const [busqueda, setBusqueda] = useState("");
  const [creando, setCreando] = useState(false);
  const [pdf, setPdf] = useState<{ url: string; nombre: string; pegadas: { producto_id: string; cantidad: number }[] } | null>(null);
  const [marcando, setMarcando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preparado = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el navegador
    setPrefs(leerPreferencias());
  }, []);
  const cambiarPrefs = (p: Partial<Preferencias>) => {
    setPrefs((previas) => {
      const nuevas = { ...previas, ...p };
      localStorage.setItem(CLAVE_PREFS, JSON.stringify(nuevas));
      return nuevas;
    });
  };

  async function cargarPendientes() {
    const { data, error } = await supabaseNavegador().from("v_etiquetas_pendientes").select("producto_id, piezas_pendientes");
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setError("No se pudieron cargar las etiquetas pendientes.");
      return null;
    }
    reportarExito();
    const mapa = new Map((data ?? []).map((f) => [f.producto_id!, f.piezas_pendientes ?? 0]));
    setPendientes(mapa);
    return mapa;
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargarPendientes();
  }, []);
  // El contador de pendientes; la lista que ya se está armando no se toca.
  useAlVolver(() => void cargarPendientes());

  const porId = useMemo(() => new Map((productos ?? []).map((p) => [p.id, p])), [productos]);

  function filasDe(m: Modo, mapa: Map<string, number> | null = pendientes): Fila[] {
    const activos = (productos ?? []).filter((p) => p.estado === "activo");
    if (m === "pendientes") {
      return [...(mapa ?? new Map<string, number>()).entries()]
        .map(([id, piezas]) => ({ producto: porId.get(id), cantidad: String(piezas) }))
        .filter((f): f is Fila => !!f.producto)
        .sort((a, b) => a.producto.codigo.localeCompare(b.producto.codigo));
    }
    if (m === "todo") {
      return activos
        .filter((p) => p.stock_fisico > 0)
        .map((p) => ({ producto: p, cantidad: String(p.es_grupal ? 1 : p.stock_fisico) }));
    }
    return [];
  }

  // Primera carga: arma la lista del modo inicial (o el producto de la URL).
  useEffect(() => {
    if (preparado.current || !productos || !pendientes) return;
    preparado.current = true;
    if (codigoUrl) {
      const p = productos.find((x) => x.codigo === codigoUrl);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se arma una vez, cuando llegan los datos
      if (p) setFilas([{ producto: p, cantidad: String(p.es_grupal ? 1 : Math.max(1, p.stock_fisico)) }]);
      return;
    }
    setFilas(filasDe("pendientes"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo la primera vez
  }, [productos, pendientes, codigoUrl]);

  function cambiarModo(m: Modo) {
    setModo(m);
    setFilas(filasDe(m));
    setBusqueda("");
    setPdf(null);
    setAviso(null);
  }

  function cambiarCantidad(id: string, cantidad: string) {
    setFilas((fs) => fs.map((f) => (f.producto.id === id ? { ...f, cantidad } : f)));
  }

  function agregar(p: ProductoFicha) {
    setFilas((fs) => (fs.some((f) => f.producto.id === p.id) ? fs : [{ producto: p, cantidad: String(p.es_grupal ? 1 : Math.max(1, p.stock_fisico)) }, ...fs]));
    setBusqueda("");
  }

  const resultados = useMemo(() => {
    const palabras = sinAcentos(busqueda.trim()).split(/\s+/).filter(Boolean);
    if (!palabras.length || !productos) return [];
    return productos
      .filter((p) => p.estado === "activo")
      .filter((p) => palabras.every((w) => sinAcentos(`${p.codigo} ${p.nombre}`).includes(w)))
      .slice(0, 8);
  }, [busqueda, productos]);

  const items: ItemEtiqueta[] = filas
    .map((f) => ({
      codigo: f.producto.codigo,
      nombre: f.producto.nombre,
      precio: Number(f.producto.precio_venta),
      es_grupal: f.producto.es_grupal,
      cantidad: Math.max(0, Math.min(500, Number(f.cantidad) || 0)),
    }))
    .filter((i) => i.cantidad > 0);
  const paginas = useMemo(
    () =>
      planificar(items, {
        formato: prefs.formato,
        saltar: Number(saltar) || 0,
        saltarStands: Number(saltarStands) || 0,
        termica: { anchoMm: prefs.anchoMm, altoMm: prefs.altoMm },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- items se recalcula de filas
    [filas, prefs, saltar, saltarStands],
  );
  const total = contar(paginas);

  const miniaturas = useMiniaturas([...filas.slice(0, 80).map((f) => f.producto.foto_principal), ...resultados.map((p) => p.foto_principal)]);

  useEffect(() => () => {
    if (pdf) URL.revokeObjectURL(pdf.url);
  }, [pdf]);

  async function crearPdf() {
    if (total.etiquetas === 0) return;
    setCreando(true);
    setError(null);
    setAviso(null);
    try {
      // pdf-lib pesa: se carga solo al crear el PDF.
      const { generarPdf } = await import("@/lib/etiquetas/pdf");
      const bytes = await generarPdf(paginas, { guias: prefs.guias });
      const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
      const nombre = `etiquetas-${hoySV()}.pdf`;
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      enlace.click();
      // Se marcan las que se imprimieron, sin pasar de las que estaban pendientes.
      const impresas = new Map(items.map((i) => [i.codigo, i.cantidad]));
      const pegadas = filas
        .map((f) => ({ producto_id: f.producto.id, cantidad: Math.min(impresas.get(f.producto.codigo) ?? 0, pendientes?.get(f.producto.id) ?? 0) }))
        .filter((p) => p.cantidad > 0);
      setPdf({ url, nombre, pegadas });
    } catch {
      setError("No se pudo crear el PDF.");
    } finally {
      setCreando(false);
    }
  }

  async function marcarImpresas() {
    if (!pdf) return;
    setMarcando(true);
    const { data, error } = await supabaseNavegador().rpc("marcar_etiquetas_pegadas", { p_items: pdf.pegadas });
    setMarcando(false);
    if (error) {
      if (!quedoEnDuda(error)) return setError(mensajeError(error));
      // Repetirlo marcaría otras tantas: mejor ver cómo quedó la lista.
      reportarFalloDeRed();
      setPdf(null);
      setFilas([]);
      setError("Se cortó el internet y no se sabe si se marcaron. Cuando vuelva, toca Pendientes y revisa cuántas quedan.");
      return;
    }
    setPdf(null);
    setAviso(`Listo: ${data} ${data === 1 ? "pieza marcada" : "piezas marcadas"} como etiquetadas.`);
    const mapa = await cargarPendientes();
    if (modo === "pendientes") setFilas(filasDe("pendientes", mapa));
  }

  const piezasPendientes = [...(pendientes?.values() ?? [])].reduce((s, n) => s + n, 0);
  const piezasImpresas = (pdf?.pegadas ?? []).reduce((s, p) => s + p.cantidad, 0);
  const cargando = !productos || !pendientes;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-center gap-2">
        <Link href="/panel" aria-label="Volver al inicio" className="flex size-12 shrink-0 items-center justify-center rounded-xl active:bg-oro-claro">
          <ChevronLeft className="size-7" />
        </Link>
        <h1 className="font-marca text-3xl font-semibold text-cafe">Etiquetas</h1>
      </div>

      {(error || errorProductos) && <p className="rounded-2xl bg-peligro-claro p-4 text-lg text-peligro">{error ?? errorProductos}</p>}
      {aviso && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-exito-claro p-4 text-lg text-exito">
          <CheckCircle2 className="size-6 shrink-0" /> {aviso}
        </p>
      )}

      <div role="tablist" aria-label="Qué etiquetas" className="grid grid-cols-3 gap-2">
        <Pestana activa={modo === "pendientes"} onClick={() => cambiarModo("pendientes")} titulo="Pendientes" detalle={cargando ? "…" : `${piezasPendientes} ${piezasPendientes === 1 ? "pieza" : "piezas"}`} />
        <Pestana activa={modo === "todo"} onClick={() => cambiarModo("todo")} titulo="Todo el stock" detalle="Etiquetar todo" />
        <Pestana activa={modo === "elegir"} onClick={() => cambiarModo("elegir")} titulo="Elegir" detalle="Uno por uno" />
      </div>

      <p className="text-lg text-tinta-suave">
        {modo === "pendientes" && "Piezas que entraron y todavía no tienen etiqueta. Los stands no salen aquí: usa Elegir."}
        {modo === "todo" && "Una por pieza de todo lo que hay en tienda, y una grande por cada stand. Para la primera vez."}
        {modo === "elegir" && "Busca los productos y pon cuántas etiquetas quieres de cada uno."}
      </p>

      {modo === "elegir" && (
        <div className="relative">
          <label className="flex items-center gap-3 rounded-2xl border border-borde bg-white px-4">
            <Search aria-hidden className="size-6 text-tinta-suave" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Código o nombre"
              aria-label="Buscar producto"
              className="min-h-14 flex-1 bg-transparent text-xl outline-none"
            />
            {busqueda && (
              <button type="button" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda" className="p-2">
                <X className="size-6" />
              </button>
            )}
          </label>
          {resultados.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-2 divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-white shadow-lg">
              {resultados.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => agregar(p)} className="flex w-full items-center gap-3 p-3 text-left active:bg-oro-claro">
                    <Miniatura url={p.foto_principal ? miniaturas.get(p.foto_principal) : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg">{p.nombre}</span>
                      <span className="text-tinta-suave">
                        <span className="font-mono">{p.codigo}</span> · {p.es_grupal ? "Stand" : `${p.stock_fisico} en stock`}
                      </span>
                    </span>
                    <Plus aria-hidden className="size-7 text-oro" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {cargando ? (
        <p className="p-6 text-center text-lg text-tinta-suave">Cargando…</p>
      ) : filas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-borde p-8 text-center text-xl text-tinta-suave">
          {modo === "pendientes" ? "No hay etiquetas pendientes. ¡Todo etiquetado!" : modo === "elegir" ? "Busca un producto para agregarlo." : "No hay productos con stock."}
        </p>
      ) : (
        <ul className="divide-y divide-borde rounded-2xl border border-borde bg-superficie">
          {filas.slice(0, 300).map((f) => (
            <li key={f.producto.id} className={`flex flex-wrap items-center gap-3 p-3 ${Number(f.cantidad) > 0 ? "" : "opacity-50"}`}>
              <Miniatura url={f.producto.foto_principal ? miniaturas.get(f.producto.foto_principal) : undefined} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg">{f.producto.nombre}</span>
                <span className="text-tinta-suave">
                  <span className="font-mono">{f.producto.codigo}</span> · {formatearDolares(f.producto.precio_venta)}
                  {f.producto.es_grupal ? " · Stand (etiqueta grande)" : ""}
                </span>
              </span>
              <Contador valor={f.cantidad} alCambiar={(v) => cambiarCantidad(f.producto.id, v)} />
              {modo === "elegir" && (
                <button
                  type="button"
                  onClick={() => setFilas((fs) => fs.filter((x) => x.producto.id !== f.producto.id))}
                  aria-label={`Quitar ${f.producto.codigo}`}
                  className="flex size-12 items-center justify-center rounded-xl text-tinta-suave active:bg-oro-claro"
                >
                  <X className="size-6" />
                </button>
              )}
            </li>
          ))}
          {filas.length > 300 && <li className="p-3 text-center text-tinta-suave">… y {filas.length - 300} productos más (todos van en el PDF).</li>}
        </ul>
      )}

      <section aria-labelledby="titulo-formato" className="flex flex-col gap-3 rounded-3xl border border-borde bg-superficie p-4 sm:p-6">
        <h2 id="titulo-formato" className="font-marca text-2xl font-semibold text-cafe">
          Dónde imprimir
        </h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <Opcion activa={prefs.formato === "carta30"} onClick={() => cambiarPrefs({ formato: "carta30" })} titulo="Hoja de 30" detalle={HOJAS.carta30.detalle} />
          <Opcion activa={prefs.formato === "carta80"} onClick={() => cambiarPrefs({ formato: "carta80" })} titulo="Hoja de 80 (mini)" detalle={HOJAS.carta80.detalle} />
          <Opcion activa={prefs.formato === "termica"} onClick={() => cambiarPrefs({ formato: "termica" })} titulo="Impresora térmica" detalle="Rollo de etiquetas, una por una." />
        </div>

        {prefs.formato === "termica" ? (
          <div className="flex flex-wrap items-center gap-4 text-lg">
            <label className="flex items-center gap-2">
              Ancho
              <input
                inputMode="numeric"
                // key: al corregir una medida fuera de rango se muestra la que quedó.
                key={`ancho-${prefs.anchoMm}`}
                defaultValue={prefs.anchoMm}
                onBlur={(e) => {
                  const anchoMm = medidaTermica(e.target.value, LIMITES_TERMICA.ancho, prefs.anchoMm);
                  e.target.value = String(anchoMm);
                  cambiarPrefs({ anchoMm });
                }}
                className="min-h-12 w-20 rounded-xl border border-borde bg-white px-3 text-center"
              />
              mm
            </label>
            <label className="flex items-center gap-2">
              Alto
              <input
                inputMode="numeric"
                key={`alto-${prefs.altoMm}`}
                defaultValue={prefs.altoMm}
                onBlur={(e) => {
                  const altoMm = medidaTermica(e.target.value, LIMITES_TERMICA.alto, prefs.altoMm);
                  e.target.value = String(altoMm);
                  cambiarPrefs({ altoMm });
                }}
                className="min-h-12 w-20 rounded-xl border border-borde bg-white px-3 text-center"
              />
              mm
            </label>
            <span className="text-tinta-suave">Míralo en la caja del rollo (por ejemplo 50 × 30).</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-lg">
            <span>¿La hoja ya está usada? Saltar</span>
            <Contador valor={saltar} alCambiar={setSaltar} />
            <span className="text-tinta-suave">etiquetas del inicio.</span>
            {total.stands > 0 && (
              <>
                <span>Y en la hoja de stands, saltar</span>
                <Contador valor={saltarStands} alCambiar={setSaltarStands} />
              </>
            )}
          </div>
        )}

        <label className="flex min-h-12 items-center gap-3 text-lg">
          <input type="checkbox" checked={prefs.guias} onChange={(e) => cambiarPrefs({ guias: e.target.checked })} className="size-6 accent-oro" />
          Con bordes (para probar primero en una hoja normal)
        </label>
        <p className="rounded-2xl bg-oro-claro p-3 text-tinta-suave">
          Al imprimir elige <strong>tamaño real / 100 %</strong> (no &quot;ajustar a la página&quot;) para que caiga justo en cada sticker.
        </p>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => void crearPdf()}
          disabled={creando || total.etiquetas === 0}
          className="flex min-h-16 flex-1 items-center justify-center gap-3 rounded-2xl bg-oro-oscuro px-6 text-xl font-semibold text-white active:bg-cafe disabled:opacity-50"
        >
          <Printer aria-hidden className="size-7" />
          {creando ? "Creando…" : total.etiquetas === 0 ? "Nada que imprimir" : `Crear PDF · ${total.etiquetas} ${total.etiquetas === 1 ? "etiqueta" : "etiquetas"}`}
        </button>
        {total.etiquetas > 0 && (
          <p className="text-lg text-tinta-suave sm:max-w-xs">
            {total.hojas} {prefs.formato === "termica" ? (total.hojas === 1 ? "etiqueta en el rollo" : "etiquetas en el rollo") : total.hojas === 1 ? "hoja" : "hojas"}
            {total.stands > 0 && prefs.formato !== "termica" ? ` (${total.stands} de stand en hoja de 10)` : ""}
          </p>
        )}
      </div>

      {pdf && (
        <section className="flex flex-col gap-3 rounded-3xl border-2 border-oro bg-oro-claro p-4 sm:p-6">
          <p className="text-xl">
            Se descargó <strong>{pdf.nombre}</strong>. Ábrelo e imprímelo.
          </p>
          <a href={pdf.url} target="_blank" rel="noopener" className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde bg-white text-lg font-semibold active:bg-oro-claro">
            <Download aria-hidden className="size-6" /> Abrir el PDF otra vez
          </a>
          {piezasImpresas > 0 && (
            <>
              <p className="text-lg">¿Salieron bien? Marca {piezasImpresas === 1 ? "la pieza que ya tiene" : `las ${piezasImpresas} piezas que ya tienen`} etiqueta para que no aparezcan como pendientes.</p>
              <button
                type="button"
                onClick={() => void marcarImpresas()}
                disabled={marcando}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-exito text-lg font-semibold text-white disabled:opacity-50"
              >
                <CheckCircle2 aria-hidden className="size-6" /> {marcando ? "Marcando…" : "Sí, ya están pegadas"}
              </button>
            </>
          )}
        </section>
      )}

      <CartelVitrina />
    </div>
  );
}

/** Cartel con QR al catálogo web, para la vitrina y el mostrador. */
function CartelVitrina() {
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function descargar() {
    setCreando(true);
    setError(null);
    try {
      const { data } = await supabaseNavegador().from("configuracion").select("clave, valor").in("clave", ["tienda_nombre", "tienda_lema", "horas_apartado"]);
      const v = Object.fromEntries((data ?? []).map((c) => [c.clave, c.valor]));
      const { pdfVitrina } = await import("@/lib/etiquetas/vitrina");
      const bytes = await pdfVitrina({
        url: process.env.NEXT_PUBLIC_SITE_URL || window.location.origin,
        tienda: typeof v.tienda_nombre === "string" ? v.tienda_nombre : "Geraldine Joyería y Accesorios",
        lema: typeof v.tienda_lema === "string" ? v.tienda_lema : "Elegancia en cada Detalle",
        horas: Number(v.horas_apartado) || 24,
      });
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
      enlace.download = "qr-catalogo.pdf";
      enlace.click();
    } catch {
      setError("No se pudo crear el PDF.");
    } finally {
      setCreando(false);
    }
  }

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-3xl border border-borde bg-superficie p-5">
      <QrCode aria-hidden className="size-12 shrink-0 text-oro" strokeWidth={1.5} />
      <div className="min-w-48 flex-1">
        <h2 className="font-marca text-2xl font-semibold text-cafe">QR del catálogo para la vitrina</h2>
        <p className="text-tinta-suave">Una hoja carta para la vitrina y otra con 4 tarjetas para el mostrador. Lleva a la tienda en línea.</p>
        {error && <p className="text-peligro">{error}</p>}
      </div>
      <button
        type="button"
        onClick={() => void descargar()}
        disabled={creando}
        className="flex min-h-14 items-center gap-2 rounded-2xl border border-oro px-5 text-lg font-semibold text-cafe active:bg-oro-claro disabled:opacity-50"
      >
        <Download aria-hidden className="size-6" /> {creando ? "Creando…" : "Descargar PDF"}
      </button>
    </section>
  );
}

function Pestana({ activa, onClick, titulo, detalle }: { activa: boolean; onClick: () => void; titulo: string; detalle: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={onClick}
      className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border-2 px-2 text-center ${
        activa ? "border-oro bg-oro-claro text-cafe" : "border-borde bg-superficie text-tinta-suave"
      }`}
    >
      <span className="text-xl font-semibold">{titulo}</span>
      <span>{detalle}</span>
    </button>
  );
}

function Opcion({ activa, onClick, titulo, detalle }: { activa: boolean; onClick: () => void; titulo: string; detalle: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`flex min-h-20 flex-col items-start justify-center rounded-2xl border-2 px-4 py-2 text-left ${activa ? "border-oro bg-oro-claro" : "border-borde bg-white"}`}
    >
      <span className="text-lg font-semibold">{titulo}</span>
      <span className="text-tinta-suave">{detalle}</span>
    </button>
  );
}

function Miniatura({ url }: { url: string | undefined }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Storage
    <img src={url} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
  ) : (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-oro-claro text-tinta-suave">
      <ImageOff aria-hidden className="size-6" />
    </span>
  );
}
