"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Archive, ArchiveRestore, CheckCircle2, ChevronLeft, PackagePlus, Pencil, SlidersHorizontal, Tag, Trash2 } from "lucide-react";
import { useAlVolver } from "@/lib/al-volver";
import { avisarCatalogo } from "@/lib/catalogo/avisar";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { borrarArchivos, type FotoProducto } from "@/lib/fotos/imagen";
import { formatearDia, formatearDolares, formatearHora, hoySV } from "@/lib/formato";
import {
  NOMBRE_MOVIMIENTO,
  cambios,
  conSaldo,
  formularioDesde,
  validarFormulario,
  type DatosProducto,
  type Movimiento,
  type ProductoFicha,
} from "@/lib/productos/formulario";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { usePerfil } from "../../sesion";
import { COLUMNAS_PRODUCTO, mensajeError } from "../datos";
import { FormularioProductoUI } from "../formulario-producto";
import { FotosProducto } from "./fotos";
import { revisarOperacion } from "./operacion";
import { HojaStock, type ModoStock } from "./stock";

type MovimientoConVenta = Movimiento & { venta_numero: number | null };
const MOVIMIENTOS_VISIBLES = 50;

export function FichaPagina() {
  const perfil = usePerfil();
  const parametros = useSearchParams();
  const codigo = parametros.get("codigo")?.trim().toUpperCase() ?? null;
  if (!perfil) return null;
  return <Ficha codigoInicial={codigo} esNuevo={parametros.has("nuevo")} esGestor={perfil.esGestor} />;
}

function Ficha({ codigoInicial, esNuevo, esGestor }: { codigoInicial: string | null; esNuevo: boolean; esGestor: boolean }) {
  const router = useRouter();
  const [codigo, setCodigo] = useState(codigoInicial);
  const [producto, setProducto] = useState<ProductoFicha | null | undefined>(undefined);
  const [fotos, setFotos] = useState<FotoProducto[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoConVenta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [hoja, setHoja] = useState<ModoStock | null>(null);
  const [aviso, setAviso] = useState<string | null>(esNuevo ? "Producto creado. Ahora tómale fotos." : null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [archivando, setArchivando] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  const cargar = useCallback(async ({ conservarError = false } = {}) => {
    if (!codigo) {
      setProducto(null);
      return;
    }
    const supabase = supabaseNavegador();
    const { data, error } = await supabase.from("v_productos").select(COLUMNAS_PRODUCTO).eq("codigo", codigo).maybeSingle();
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setError("No se pudo cargar el producto.");
      return;
    }
    reportarExito();
    if (!conservarError) setError(null);
    const p = data as ProductoFicha | null;
    setProducto(p);
    if (!p) return;
    const [f, m] = await Promise.all([
      supabase
        .from("producto_fotos")
        .select("id, producto_id, ruta, orden, publica, ruta_catalogo")
        .eq("producto_id", p.id)
        .order("orden")
        .order("creado_en"),
      supabase
        .from("v_movimientos")
        .select("id, tipo, cantidad, motivo, fecha, venta_id, costo_unitario, venta_numero")
        .eq("producto_id", p.id)
        .order("id", { ascending: false })
        .limit(MOVIMIENTOS_VISIBLES),
    ]);
    setFotos((f.data ?? []) as FotoProducto[]);
    setMovimientos((m.data ?? []) as unknown as MovimientoConVenta[]);
  }, [codigo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargar();
  }, [cargar]);
  // Editando no: lo escrito se compara con el producto como estaba al abrir.
  useAlVolver(() => {
    if (!editando && !hoja) void cargar({ conservarError: true });
  });

  /**
   * Si una entrada o ajuste quedó sin respuesta, pregunta a la base si se
   * guardó y lo avisa. Devuelve false si todavía no se puede registrar otro.
   */
  const aclararStock = useCallback(
    async (id: string, alAbrirHoja = false): Promise<boolean> => {
      const r = await revisarOperacion(id);
      if (r.estado === "nada") return true;
      if (r.estado === "sin-respuesta") {
        if (alAbrirHoja) setError("Sin conexión: primero hay que saber si se guardó lo último que registraste. Intenta cuando vuelva el internet.");
        return false;
      }
      if (r.estado === "guardada") {
        setError(null);
        setAviso(`Sí se guardó ${r.texto}. No hace falta repetirlo.`);
      } else {
        setAviso(null);
        setError(`No se guardó ${r.texto}. Regístralo otra vez.`);
      }
      await cargar({ conservarError: true });
      return false;
    },
    [cargar],
  );

  const productoId = producto?.id;
  useEffect(() => {
    if (!productoId) return;
    const aclarar = () => void aclararStock(productoId);
     
    aclarar();
    window.addEventListener("online", aclarar);
    return () => window.removeEventListener("online", aclarar);
  }, [productoId, aclararStock]);

  async function abrirHoja(modo: ModoStock) {
    if (!producto) return;
    setAviso(null);
    if (!(await aclararStock(producto.id, true))) return;
    setHoja(modo);
    void cargar(); // el stock pudo cambiar desde que se abrió la ficha
  }

  // "?nuevo=1" solo sirve para el aviso: se quita para que recargar no lo repita.
  useEffect(() => {
    if (esNuevo && codigo) router.replace(`/panel/productos/ficha?codigo=${encodeURIComponent(codigo)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir
  }, []);

  // Al entrar o salir de "Editar", arriba: ahí está el formulario o el aviso.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [editando]);

  async function guardar(datos: DatosProducto) {
    if (!producto) return;
    const antes = validarFormulario(formularioDesde(producto));
    const diff = antes.ok ? cambios(antes.datos, datos) : datos;
    if (Object.keys(diff).length === 0) {
      setEditando(false);
      return;
    }
    setGuardando(true);
    setErrorGuardar(null);
    const { error } = await supabaseNavegador().rpc("guardar_producto", { p_datos: diff, p_id: producto.id });
    setGuardando(false);
    if (error) {
      setErrorGuardar(mensajeError(error));
      return;
    }
    void avisarCatalogo();
    setEditando(false);
    setAviso("Cambios guardados.");
    if (datos.codigo !== producto.codigo) {
      // Cambió el código: la URL debe seguirlo para que recargar funcione.
      setCodigo(datos.codigo);
      router.replace(`/panel/productos/ficha?codigo=${encodeURIComponent(datos.codigo)}`);
    } else {
      await cargar();
    }
  }

  async function archivar(estado: "activo" | "archivado") {
    if (!producto) return;
    setGuardando(true);
    const { error } = await supabaseNavegador().rpc("guardar_producto", { p_datos: { estado }, p_id: producto.id });
    setGuardando(false);
    setArchivando(false);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    void avisarCatalogo();
    setAviso(estado === "archivado" ? "Producto archivado: ya no aparece al vender ni en la web." : "Producto activo otra vez.");
    await cargar();
  }

  async function eliminar() {
    if (!producto) return;
    setGuardando(true);
    setError(null);
    const supabase = supabaseNavegador();
    const { data, error } = await supabase.rpc("eliminar_producto", { p_id: producto.id });
    if (error) {
      setGuardando(false);
      setEliminando(false);
      setError(mensajeError(error));
      window.scrollTo({ top: 0 });
      return;
    }
    // El producto ya no existe: si un archivo no se borra, solo ocupa espacio.
    await borrarArchivos(supabase, data);
    void avisarCatalogo();
    router.replace("/panel/productos");
  }

  const volver = (
    <Link href="/panel/productos" aria-label="Volver a productos" className="flex size-12 shrink-0 items-center justify-center rounded-xl active:bg-oro-claro">
      <ChevronLeft className="size-7" />
    </Link>
  );

  if (error && !producto) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-8">
        {volver}
        <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>
      </div>
    );
  }
  if (producto === undefined) return <p className="p-10 text-center text-tinta-suave">Cargando…</p>;
  if (producto === null) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-4 p-4 sm:p-8">
        {volver}
        <p className="text-xl">No existe el producto {codigo ?? ""}.</p>
      </div>
    );
  }

  const archivado = producto.estado === "archivado";
  const tieneMovimientos = movimientos.length > 0;
  const tieneVentas = movimientos.some((m) => m.venta_id !== null);

  if (editando) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-8">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setEditando(false)} aria-label="Cancelar" className="flex size-12 items-center justify-center rounded-xl active:bg-oro-claro">
            <ChevronLeft className="size-7" />
          </button>
          <h1 className="font-marca text-3xl font-semibold text-cafe">Editar {producto.codigo}</h1>
        </div>
        <FormularioProductoUI
          inicial={formularioDesde(producto)}
          nuevo={false}
          codigoBloqueado={tieneMovimientos}
          guardando={guardando}
          errorServidor={errorGuardar}
          alGuardar={(d) => void guardar(d)}
          alCancelar={() => {
            setEditando(false);
            setErrorGuardar(null);
          }}
        />
      </div>
    );
  }

  const filas = conSaldo(movimientos, producto.stock_fisico);
  const agotado = producto.disponible <= 0;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-start gap-2">
        {volver}
        <div className="min-w-0 flex-1">
          <h1 className="font-marca text-3xl font-semibold text-cafe">{producto.nombre}</h1>
          <p className="text-lg text-tinta-suave">
            <span className="font-mono">{producto.codigo}</span> · {producto.categoria_nombre}
            {producto.es_grupal ? " · Stand" : ""}
          </p>
        </div>
      </div>

      {aviso && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-exito-claro p-4 text-lg text-exito">
          <CheckCircle2 className="size-6 shrink-0" /> {aviso}
        </p>
      )}
      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}
      {archivado && (
        <p className="rounded-2xl bg-alerta-claro p-4 text-lg text-alerta">Archivado: no aparece al vender ni en la web.</p>
      )}

      <div className="grid gap-6 landscape:md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] landscape:md:items-start md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <FotosProducto producto={producto} fotos={fotos} editable={esGestor} alCambiar={async () => { void avisarCatalogo(); await cargar(); }} />

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-borde bg-superficie p-4">
              <p className="text-tinta-suave">Precio</p>
              <p className="font-marca text-4xl font-semibold text-cafe">{formatearDolares(producto.precio_venta)}</p>
            </div>
            <div
              className={`rounded-2xl border p-4 ${agotado ? "border-peligro bg-peligro-claro" : producto.stock_bajo ? "border-alerta bg-alerta-claro" : "border-borde bg-superficie"}`}
            >
              <p className="text-tinta-suave">En stock</p>
              <p className={`font-marca text-4xl font-semibold ${agotado ? "text-peligro" : producto.stock_bajo ? "text-alerta" : "text-cafe"}`}>
                {producto.disponible}
              </p>
              {producto.stock_fisico !== producto.disponible && (
                <p className="text-sm text-tinta-suave">{producto.stock_fisico - producto.disponible} apartadas</p>
              )}
              {producto.stock_bajo && !agotado && <p className="text-sm text-alerta">Stock bajo</p>}
            </div>
          </div>

          {esGestor && !archivado && (
            <div className="grid grid-cols-3 gap-2">
              <BotonAccion onClick={() => void abrirHoja("entrada")} icono={<PackagePlus className="size-7" />} destacado>
                Entrada
              </BotonAccion>
              <BotonAccion onClick={() => void abrirHoja("ajuste")} icono={<SlidersHorizontal className="size-7" />}>
                Ajustar
              </BotonAccion>
              <BotonAccion onClick={() => { setAviso(null); setEditando(true); }} icono={<Pencil className="size-7" />}>
                Editar
              </BotonAccion>
            </div>
          )}

          {esGestor && !archivado && (
            <Link
              href={`/panel/etiquetas?codigo=${encodeURIComponent(producto.codigo)}`}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde bg-superficie text-lg active:bg-oro-claro"
            >
              <Tag aria-hidden className="size-6 text-oro" /> {producto.es_grupal ? "Imprimir etiqueta del stand" : "Imprimir etiquetas"}
            </Link>
          )}

          <dl className="divide-y divide-borde rounded-2xl border border-borde bg-superficie px-4">
            <Dato nombre="Modelo" valor={producto.modelo_nombre} />
            <Dato nombre="Color" valor={producto.color} />
            <Dato nombre="Material" valor={producto.material} />
            <Dato
              nombre="Piedra"
              valor={
                producto.tipo_piedra === "ninguna"
                  ? null
                  : `${producto.tipo_piedra === "natural" ? "Natural" : "Circonia"}${producto.piedra_nombre ? ` · ${producto.piedra_nombre}` : ""}`
              }
            />
            {esGestor && (
              <>
                <Dato
                  nombre="Costo"
                  valor={
                    producto.costo_unitario === null
                      ? null
                      : `${formatearDolares(producto.costo_unitario)}${producto.margen_pct !== null ? ` · margen ${Number(producto.margen_pct)}%` : ""}`
                  }
                />
                <Dato nombre="Proveedor" valor={producto.proveedor_nombre} />
                <Dato nombre="Origen" valor={producto.origen === "hecha_a_mano" ? "Hecha a mano" : producto.origen === "comprada" ? "Comprada" : null} />
              </>
            )}
            <Dato nombre="Aviso de stock bajo" valor={`menos de ${producto.stock_minimo}`} />
            <Dato nombre="En la web" valor={producto.visible_web ? "Sí" : producto.fotos_publicas === 0 ? "No (sin fotos para la web)" : "No (sin stock o archivado)"} />
            <Dato nombre="Ingresó" valor={producto.fecha_ingreso ? formatearDia(producto.fecha_ingreso) : null} />
            {producto.descripcion && <Dato nombre="Descripción" valor={producto.descripcion} largo />}
            {producto.notas && <Dato nombre="Notas" valor={producto.notas} largo />}
          </dl>

          <details className="rounded-2xl border border-borde bg-superficie">
            <summary className="flex min-h-14 cursor-pointer items-center px-4 text-lg font-semibold">Historial de stock</summary>
            {filas.length === 0 ? (
              <p className="px-4 pb-4 text-tinta-suave">Sin movimientos todavía.</p>
            ) : (
              <ul className="divide-y divide-borde border-t border-borde">
                {filas.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block">
                        {NOMBRE_MOVIMIENTO[m.tipo]}
                        {m.venta_numero ? ` V-${String(m.venta_numero).padStart(5, "0")}` : ""}
                      </span>
                      <span className="block text-sm text-tinta-suave">
                        {fechaCorta(m.fecha)}
                        {m.motivo ? ` · ${m.motivo}` : ""}
                      </span>
                    </span>
                    <span className={`w-12 text-right text-lg font-semibold ${m.cantidad > 0 ? "text-exito" : "text-peligro"}`}>
                      {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                    </span>
                    <span className="w-16 text-right text-tinta-suave">→ {m.saldo}</span>
                  </li>
                ))}
              </ul>
            )}
            {filas.length === MOVIMIENTOS_VISIBLES && <p className="px-4 pb-3 text-sm text-tinta-suave">Se muestran los últimos {MOVIMIENTOS_VISIBLES}.</p>}
          </details>

          {esGestor &&
            (eliminando ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-peligro bg-peligro-claro p-4">
                {tieneVentas ? (
                  <>
                    <p className="text-lg">
                      {producto.codigo} ya tiene ventas, y eliminarlo descuadraría el historial.
                      {archivado ? " Ya está archivado: no aparece al vender ni en la web." : " Mejor archívalo: deja de aparecer al vender y en la web."}
                    </p>
                    <div className="flex gap-2">
                      {!archivado && (
                        <button type="button" onClick={() => { setEliminando(false); void archivar("archivado"); }} disabled={guardando} className="min-h-14 flex-1 rounded-2xl bg-alerta text-lg font-semibold text-white disabled:opacity-50">
                          Archivar
                        </button>
                      )}
                      <button type="button" onClick={() => setEliminando(false)} className="min-h-14 rounded-2xl border border-borde bg-white px-6 text-lg">
                        Cerrar
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-lg">
                      ¿Eliminar {producto.codigo} · {producto.nombre}? Se borra con sus fotos
                      {producto.stock_fisico > 0 ? ` y ${producto.stock_fisico === 1 ? "su pieza" : `sus ${producto.stock_fisico} piezas`} en stock` : ""}.{" "}
                      <strong>No se puede deshacer.</strong>
                    </p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void eliminar()} disabled={guardando} className="min-h-14 flex-1 rounded-2xl bg-peligro text-lg font-semibold text-white disabled:opacity-50">
                        {guardando ? "Eliminando…" : "Sí, eliminar"}
                      </button>
                      <button type="button" onClick={() => setEliminando(false)} disabled={guardando} className="min-h-14 rounded-2xl border border-borde bg-white px-6 text-lg disabled:opacity-50">
                        No
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : archivando ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-alerta bg-alerta-claro p-4">
                <p className="text-lg">¿Archivar {producto.codigo}? Deja de aparecer al vender y en la web. Su historial se conserva y se puede reactivar.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void archivar("archivado")} disabled={guardando} className="min-h-14 flex-1 rounded-2xl bg-alerta text-lg font-semibold text-white disabled:opacity-50">
                    Sí, archivar
                  </button>
                  <button type="button" onClick={() => setArchivando(false)} className="min-h-14 rounded-2xl border border-borde bg-white px-6 text-lg">
                    No
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {archivado ? (
                  <button type="button" onClick={() => void archivar("activo")} disabled={guardando} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde bg-white text-lg active:bg-oro-claro">
                    <ArchiveRestore aria-hidden className="size-5" /> Reactivar
                  </button>
                ) : (
                  <button type="button" onClick={() => setArchivando(true)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde bg-white text-lg active:bg-oro-claro">
                    <Archive aria-hidden className="size-5" /> Archivar
                  </button>
                )}
                <button type="button" onClick={() => setEliminando(true)} disabled={guardando} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-peligro bg-white text-lg text-peligro active:bg-peligro-claro">
                  <Trash2 aria-hidden className="size-5" /> Eliminar
                </button>
              </div>
            ))}
        </div>
      </div>

      {hoja && (
        <HojaStock
          modo={hoja}
          producto={producto}
          alCerrar={() => {
            setHoja(null);
            void aclararStock(producto.id);
          }}
          alGuardar={(mensaje) => {
            setHoja(null);
            setAviso(mensaje);
            void avisarCatalogo();
            void cargar();
          }}
        />
      )}
    </div>
  );
}

function fechaCorta(iso: string) {
  const dia = hoySV(new Date(iso));
  return `${dia === hoySV() ? "Hoy" : formatearDia(dia)} · ${formatearHora(iso)}`;
}

function Dato({ nombre, valor, largo }: { nombre: string; valor: string | null; largo?: boolean }) {
  if (!valor) return null;
  return (
    <div className={`flex gap-3 py-3 ${largo ? "flex-col gap-1" : "items-baseline justify-between"}`}>
      <dt className="shrink-0 text-tinta-suave">{nombre}</dt>
      <dd className={largo ? "whitespace-pre-line" : "text-right"}>{valor}</dd>
    </div>
  );
}

function BotonAccion({ onClick, icono, destacado, children }: { onClick: () => void; icono: React.ReactNode; destacado?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border text-lg font-semibold ${
        destacado ? "border-oro-oscuro bg-oro-oscuro text-white active:bg-cafe" : "border-borde bg-superficie text-cafe active:bg-oro-claro"
      }`}
    >
      {icono}
      {children}
    </button>
  );
}
