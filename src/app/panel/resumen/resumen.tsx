"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Gem,
  ImageOff,
  Lightbulb,
  MessageCircle,
  PackageX,
  RefreshCw,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { formatearDolares } from "@/lib/formato";
import {
  DIAS_CORTOS,
  DIAS_SEMANA,
  consejos as armarConsejos,
  finMes,
  inicioMes,
  margen,
  mesCorto,
  nombreHora,
  nombreMes,
  proyeccion,
  sumarMeses,
  textoResumen,
  variacion,
  type Consejo,
  type ResumenNegocio,
} from "@/lib/resumen/analisis";
import { useAlVolver, useHoy } from "@/lib/al-volver";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { enlaceWhatsApp, nombreMetodo } from "@/lib/venta/recibo";
import { useMiniaturas, useTienda } from "../vender/datos";
import { usePerfil } from "../sesion";
import { Barras, Columnas, Medidor } from "./graficos";

const n = (v: number | string | null | undefined) => Number(v ?? 0);
const dinero = (v: number) => formatearDolares(v);
const conteo = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** ?mes=2026-11 → "2026-11-01" (nunca futuro). */
function mesDeUrl(valor: string | null, hoy: string): string {
  if (valor && /^\d{4}-\d{2}$/.test(valor)) {
    const dia = `${valor}-01`;
    if (dia <= hoy) return dia;
  }
  return inicioMes(hoy);
}

export function ResumenPagina() {
  const perfil = usePerfil();
  const parametros = useSearchParams();
  if (!perfil) return null;
  if (!perfil.esGestor) {
    return <p className="p-8 text-center text-xl text-tinta-suave">El resumen del negocio es solo para la dueña o un admin.</p>;
  }
  return <Resumen mesUrl={parametros.get("mes")} />;
}

function Resumen({ mesUrl }: { mesUrl: string | null }) {
  const hoy = useHoy();
  const mes = mesDeUrl(mesUrl, hoy);
  // key: cada mes empieza de cero; lo que llegue tarde de otro mes no se muestra.
  return <Mes key={mes} mes={mes} hoy={hoy} />;
}

function Mes({ mes, hoy }: { mes: string; hoy: string }) {
  const router = useRouter();
  const tienda = useTienda();
  const esMesActual = mes === inicioMes(hoy);
  const [datos, setDatos] = useState<ResumenNegocio | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    const { data, error } = await supabaseNavegador().rpc("resumen_negocio", { p_desde: mes, p_hasta: finMes(mes) });
    setCargando(false);
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setError(esErrorDeRed(error) ? "Sin conexión." : "No se pudo cargar el resumen.");
      return;
    }
    reportarExito();
    setError(null);
    setDatos(data as unknown as ResumenNegocio);
  }, [mes]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el setState ocurre al llegar la consulta
    void cargar();
  }, [cargar]);
  useAlVolver(() => void cargar());

  const irA = (nuevo: string) => {
    const valor = nuevo.slice(0, 7);
    router.replace(nuevo === inicioMes(hoy) ? "/panel/resumen" : `/panel/resumen?mes=${valor}`, { scroll: false });
  };

  const rutas = datos
    ? [
        ...datos.top_productos,
        ...datos.top_ganancia,
        ...datos.reponer,
        ...datos.estancados.productos,
      ].map((p) => p.foto_principal)
    : [];
  const fotos = useMiniaturas(rutas);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-marca text-3xl font-semibold text-cafe">Resumen</h1>
        {datos && (
          <a
            href={enlaceWhatsApp(textoResumen(datos, nombreMes(mes).toLowerCase(), tienda.nombre), null)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 items-center gap-2 rounded-xl border border-[#1f8f4e] px-4 font-semibold text-[#1f8f4e] active:bg-exito-claro"
          >
            <MessageCircle className="size-5" /> Compartir
          </a>
        )}
      </div>

      {/* Mes */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-borde bg-superficie p-2">
        <button
          type="button"
          onClick={() => irA(sumarMeses(mes, -1))}
          aria-label="Mes anterior"
          className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro"
        >
          <ChevronLeft className="size-7" />
        </button>
        <div className="text-center">
          <p className="text-xl font-semibold">{nombreMes(mes)}</p>
          <p className="text-tinta-suave">
            {esMesActual && datos ? `Al ${Number(datos.periodo.corte.slice(8))} de ${nombreMes(mes, false).toLowerCase()}` : esMesActual ? "Este mes" : "Mes completo"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => irA(sumarMeses(mes, 1))}
          disabled={esMesActual}
          aria-label="Mes siguiente"
          className="flex size-14 items-center justify-center rounded-xl active:bg-oro-claro disabled:opacity-30"
        >
          <ChevronRight className="size-7" />
        </button>
      </div>

      {error && (
        <p className="flex items-center justify-between gap-3 rounded-2xl bg-peligro-claro p-4 text-peligro">
          {error}
          <button type="button" onClick={() => void cargar()} className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-4">
            <RefreshCw className="size-5" /> Reintentar
          </button>
        </p>
      )}
      {!datos && !error && <p className="py-16 text-center text-tinta-suave">Cargando…</p>}

      {datos && (
        <div className={`flex flex-col gap-6 transition-opacity ${cargando ? "opacity-50" : ""}`}>
          <Cifras r={datos} esMesActual={esMesActual} alCambiarMeta={cargar} />
          <Consejos lista={armarConsejos(datos)} />

          <Tarjeta titulo="Ventas por día" detalle={esMesActual ? "Lo que va del mes" : undefined}>
            <VentasPorDia r={datos} />
          </Tarjeta>

          <div className="grid gap-6 lg:grid-cols-2">
            <Tarjeta titulo="Lo más vendido" icono={<Trophy className="size-6 text-oro" />} detalle="Por piezas">
              <MasVendidos r={datos} fotos={fotos} />
            </Tarjeta>
            <div className="flex flex-col gap-6">
              <Tarjeta titulo="Por categoría">
                {datos.por_categoria.length === 0 ? (
                  <Vacio />
                ) : (
                  <Barras
                    titulo="Ventas por categoría"
                    formato={dinero}
                    filas={datos.por_categoria.map((c) => ({
                      clave: c.prefijo,
                      nombre: c.nombre,
                      valor: n(c.monto),
                      nota: `${c.piezas} ${c.piezas === 1 ? "pieza" : "piezas"} · ${porcentaje(n(c.monto), n(datos.totales.monto))}`,
                    }))}
                  />
                )}
              </Tarjeta>
              {datos.top_ganancia.length > 0 && (
                <Tarjeta titulo="Lo que más ganancia deja" icono={<Sparkles className="size-6 text-oro" />}>
                  <ul className="flex flex-col divide-y divide-borde">
                    {datos.top_ganancia.map((p) => (
                      <li key={p.id}>
                        <FilaProducto producto={p} foto={fotos} derecha={<strong className="tabular-nums">{formatearDolares(p.ganancia)}</strong>} sub={`${p.piezas} ${p.piezas === 1 ? "pieza" : "piezas"}`} />
                      </li>
                    ))}
                  </ul>
                </Tarjeta>
              )}
            </div>
          </div>

          <Tarjeta
            titulo="Toca reponer"
            icono={<AlertTriangle className="size-6 text-alerta" />}
            detalle={`Se venden y quedan pocas (ritmo de los últimos ${datos.periodo.ventana_dias} días). Hoy.`}
          >
            <Reponer r={datos} fotos={fotos} />
          </Tarjeta>

          <Tarjeta
            titulo="Estancados"
            icono={<PackageX className="size-6 text-tinta-suave" />}
            detalle={`Con stock y sin ventas hace más de ${datos.periodo.dias_dormido} días. Hoy.`}
          >
            <Estancados r={datos} fotos={fotos} />
          </Tarjeta>

          <div className="grid gap-6 lg:grid-cols-2">
            <Tarjeta titulo="Qué días se vende más">
              <Columnas
                titulo="Ventas por día de la semana"
                formato={dinero}
                alto={150}
                resaltar={mejorClave(datos.por_dia_semana.map((d) => ({ clave: String(d.dia), valor: n(d.monto) })))}
                puntos={datos.por_dia_semana.map((d) => ({
                  clave: String(d.dia),
                  etiqueta: DIAS_CORTOS[d.dia - 1],
                  valor: n(d.monto),
                  detalle: `${DIAS_SEMANA[d.dia - 1]} · ${d.ventas} ${d.ventas === 1 ? "venta" : "ventas"}`,
                }))}
              />
            </Tarjeta>
            <Tarjeta titulo="A qué hora se vende" detalle="Número de ventas (solo las del punto de venta)">
              <PorHora r={datos} />
            </Tarjeta>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Tarjeta titulo="Últimos 6 meses">
              <Columnas
                titulo="Ventas de los últimos 6 meses"
                formato={dinero}
                alto={150}
                resaltar={mes}
                puntos={datos.meses.map((m) => ({
                  clave: m.mes,
                  etiqueta: mesCorto(m.mes),
                  valor: n(m.monto),
                  detalle: `${nombreMes(m.mes)} · ${m.ventas} ${m.ventas === 1 ? "venta" : "ventas"}`,
                }))}
              />
            </Tarjeta>
            <Tarjeta titulo="Cómo pagan">
              {datos.por_metodo.length === 0 ? (
                <Vacio />
              ) : (
                <Barras
                  titulo="Ventas por método de pago"
                  formato={dinero}
                  filas={datos.por_metodo.map((m) => ({
                    clave: m.metodo,
                    nombre: nombreMetodo(m.metodo),
                    valor: n(m.monto),
                    nota: `${m.ventas} ${m.ventas === 1 ? "venta" : "ventas"} · ${porcentaje(n(m.monto), n(datos.totales.monto))}`,
                  }))}
                />
              )}
            </Tarjeta>
          </div>

          <Inventario r={datos} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ cifras

function Cifras({ r, esMesActual, alCambiarMeta }: { r: ResumenNegocio; esMesActual: boolean; alCambiarMeta: () => Promise<void> }) {
  const t = r.totales;
  const cambio = variacion(t.monto, r.anterior.monto);
  const proy = esMesActual ? proyeccion(r) : null;
  const m = margen(t);
  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-3 rounded-3xl border border-borde bg-superficie p-5">
        <p className="text-lg text-tinta-suave">Vendido</p>
        <p className="text-5xl font-semibold tracking-tight text-cafe sm:text-6xl">{formatearDolares(t.monto)}</p>
        {cambio !== null ? (
          <p className={`flex items-center gap-1 text-lg ${cambio >= 0 ? "text-exito" : "text-peligro"}`}>
            {cambio >= 0 ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
            {cambio >= 0 ? "+" : ""}
            {cambio}% <span className="text-tinta-suave">vs {esMesActual ? "los mismos días del mes pasado" : "el mes anterior"} ({formatearDolares(r.anterior.monto)})</span>
          </p>
        ) : (
          <p className="text-tinta-suave">Sin ventas el mes anterior para comparar.</p>
        )}
        {proy !== null && (
          <p className="rounded-xl bg-oro-claro px-3 py-2">
            A este ritmo cierras el mes en <strong className="font-semibold">{formatearDolares(proy)}</strong>
          </p>
        )}
        {esMesActual && <Meta r={r} alCambiar={alCambiarMeta} />}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Cifra etiqueta="Ganancia estimada" valor={formatearDolares(t.ganancia)} nota={m !== null ? `Margen ${m}%` : "Falta el costo"} />
        <Cifra etiqueta="Ventas" valor={String(t.ventas)} nota={t.anuladas ? `${t.anuladas} ${t.anuladas === 1 ? "anulada" : "anuladas"}` : undefined} previo={r.anterior.ventas} actual={t.ventas} />
        <Cifra etiqueta="Piezas vendidas" valor={String(t.piezas)} previo={r.anterior.piezas} actual={t.piezas} />
        <Cifra etiqueta="Ticket promedio" valor={formatearDolares(t.ticket_promedio)} previo={n(r.anterior.ticket_promedio)} actual={n(t.ticket_promedio)} />
      </div>
    </section>
  );
}

function Cifra({ etiqueta, valor, nota, previo, actual }: { etiqueta: string; valor: string; nota?: string; previo?: number; actual?: number }) {
  const cambio = previo !== undefined && actual !== undefined ? variacion(actual, previo) : null;
  return (
    <div className="flex flex-col justify-between gap-1 rounded-2xl border border-borde bg-superficie p-4">
      <p className="text-tinta-suave">{etiqueta}</p>
      <p className="text-3xl font-semibold text-cafe">{valor}</p>
      <p className="text-sm text-tinta-suave">
        {cambio !== null && (
          <span className={cambio >= 0 ? "text-exito" : "text-peligro"}>
            {cambio >= 0 ? "▲ +" : "▼ "}
            {cambio}%{" "}
          </span>
        )}
        {nota}
      </p>
    </div>
  );
}

function Meta({ r, alCambiar }: { r: ResumenNegocio; alCambiar: () => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(r.meta ? String(r.meta) : "");
  const [error, setError] = useState<string | null>(null);
  const monto = n(r.totales.monto);

  async function guardar() {
    const valor = texto.trim() === "" ? null : Number(texto.replace(",", "."));
    if (valor !== null && (!Number.isFinite(valor) || valor <= 0)) {
      setError("Escribe un monto como 3000.");
      return;
    }
    const { error } = await supabaseNavegador().rpc("guardar_meta_mensual", { p_monto: valor as number });
    if (error) {
      setError(esErrorDeRed(error) ? "Sin conexión." : error.message);
      return;
    }
    setEditando(false);
    setError(null);
    await alCambiar();
  }

  if (editando) {
    return (
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2">
          <span className="text-lg font-semibold">Meta del mes</span>
          <span className="relative flex-1">
            <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tinta-suave">$</span>
            <input
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="3000"
              autoFocus
              className="min-h-12 w-full rounded-xl border border-borde bg-white pl-7 pr-3 text-lg"
            />
          </span>
        </label>
        {error && <p className="text-peligro">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => void guardar()} className="min-h-12 flex-1 rounded-xl bg-oro-oscuro font-semibold text-white">
            Guardar
          </button>
          <button type="button" onClick={() => setEditando(false)} className="min-h-12 rounded-xl border border-borde bg-white px-4">
            Cancelar
          </button>
        </div>
        <p className="text-sm text-tinta-suave">Déjala vacía para quitar la meta.</p>
      </div>
    );
  }

  if (!r.meta) {
    return (
      <button type="button" onClick={() => setEditando(true)} className="flex min-h-12 items-center gap-2 self-start rounded-xl px-2 text-oro-oscuro underline underline-offset-4">
        <Target className="size-5" /> Ponerle una meta al mes
      </button>
    );
  }
  return (
    <button type="button" onClick={() => setEditando(true)} className="flex flex-col gap-2 rounded-xl text-left" aria-label="Cambiar la meta del mes">
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="flex items-center gap-1 text-tinta-suave">
          <Target className="size-5" /> Meta {formatearDolares(r.meta)}
        </span>
        <span className="font-semibold">{Math.round((monto / r.meta) * 100)}%</span>
      </span>
      <Medidor valor={monto} maximo={r.meta} etiqueta="Avance de la meta del mes" />
    </button>
  );
}

// ---------------------------------------------------------------- consejos

const ESTILO_CONSEJO = {
  atencion: { icono: AlertTriangle, clases: "border-alerta bg-alerta-claro", color: "text-alerta", etiqueta: "Atención" },
  bien: { icono: TrendingUp, clases: "border-exito/40 bg-exito-claro", color: "text-exito", etiqueta: "Va bien" },
  idea: { icono: Lightbulb, clases: "border-borde bg-superficie", color: "text-oro-oscuro", etiqueta: "Idea" },
} as const;

function Consejos({ lista }: { lista: Consejo[] }) {
  if (lista.length === 0) return null;
  return (
    <section aria-labelledby="titulo-consejos" className="flex flex-col gap-3">
      <h2 id="titulo-consejos" className="font-marca text-2xl font-semibold text-cafe">
        Qué hacer ahora
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {lista.map((c) => {
          const e = ESTILO_CONSEJO[c.tipo];
          const Icono = e.icono;
          return (
            <li key={c.id} className={`flex gap-3 rounded-2xl border p-4 ${e.clases}`}>
              <Icono aria-hidden className={`mt-0.5 size-6 shrink-0 ${e.color}`} />
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wide ${e.color}`}>{e.etiqueta}</p>
                <p className="text-lg font-semibold">{c.titulo}</p>
                <p className="text-tinta-suave">{c.detalle}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------- listas

type Fotos = Map<string, string>;
type ConFoto = { codigo: string; nombre: string; foto_principal: string | null };

function Miniatura({ ruta, fotos, tamano = "size-16" }: { ruta: string | null; fotos: Fotos; tamano?: string }) {
  const url = ruta ? fotos.get(ruta) : undefined;
  return (
    <span className={`flex ${tamano} shrink-0 items-center justify-center overflow-hidden rounded-xl bg-oro-claro`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Supabase
        <img src={url} alt="" className="size-full object-cover" />
      ) : ruta ? (
        <Gem aria-hidden className="size-6 text-oro" />
      ) : (
        <ImageOff aria-hidden className="size-6 text-tinta-suave" />
      )}
    </span>
  );
}

function FilaProducto({ producto: p, foto, derecha, sub }: { producto: ConFoto; foto: Fotos; derecha: ReactNode; sub?: string }) {
  return (
    <Link href={`/panel/productos/ficha?codigo=${encodeURIComponent(p.codigo)}`} className="flex min-h-18 items-center gap-3 py-2 active:bg-oro-claro">
      <Miniatura ruta={p.foto_principal} fotos={foto} tamano="size-14" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{p.nombre}</span>
        <span className="block text-sm text-tinta-suave">
          {p.codigo}
          {sub ? ` · ${sub}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-right">{derecha}</span>
    </Link>
  );
}

function MasVendidos({ r, fotos }: { r: ResumenNegocio; fotos: Fotos }) {
  if (r.top_productos.length === 0) return <Vacio />;
  const [primero, ...resto] = r.top_productos;
  return (
    <div className="flex flex-col gap-3">
      {/* El #1 en grande, con su foto */}
      <Link
        href={`/panel/productos/ficha?codigo=${encodeURIComponent(primero.codigo)}`}
        className="flex items-center gap-4 rounded-2xl bg-oro-claro p-3 active:brightness-95"
      >
        <Miniatura ruta={primero.foto_principal} fotos={fotos} tamano="size-28" />
        <span className="min-w-0 flex-1">
          <span className="text-sm font-semibold uppercase tracking-wide text-oro-oscuro">#1 del mes</span>
          <span className="block text-xl font-semibold">{primero.nombre}</span>
          <span className="block text-tinta-suave">
            {primero.codigo} · {primero.piezas} piezas · {formatearDolares(primero.monto)}
          </span>
          <StockRestante disponible={primero.disponible} />
        </span>
      </Link>
      <ol className="flex flex-col divide-y divide-borde" start={2}>
        {resto.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-center font-semibold text-tinta-suave">{i + 2}</span>
            <div className="min-w-0 flex-1">
              <FilaProducto
                producto={p}
                foto={fotos}
                sub={formatearDolares(p.monto)}
                derecha={
                  <>
                    <strong className="block text-lg tabular-nums">{p.piezas}</strong>
                    <StockRestante disponible={p.disponible} corto />
                  </>
                }
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StockRestante({ disponible, corto }: { disponible: number; corto?: boolean }) {
  if (disponible <= 0) return <span className="block text-sm font-semibold text-peligro">Agotado</span>;
  if (disponible <= 2) return <span className="block text-sm font-semibold text-alerta">{corto ? `quedan ${disponible}` : `Quedan solo ${disponible}`}</span>;
  return <span className="block text-sm text-tinta-suave">{corto ? `quedan ${disponible}` : `Quedan ${disponible}`}</span>;
}

function Reponer({ r, fotos }: { r: ResumenNegocio; fotos: Fotos }) {
  if (r.reponer.length === 0) {
    return <p className="text-tinta-suave">Nada urgente: lo que se vende tiene stock para más de un mes.</p>;
  }
  const inversion = r.reponer.reduce((s, p) => s + p.sugerido * n(p.costo_unitario), 0);
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]">
        {r.reponer.map((p) => (
          <li key={p.id}>
            <Link
              href={`/panel/productos/ficha?codigo=${encodeURIComponent(p.codigo)}`}
              className="flex h-full flex-col gap-3 rounded-2xl border border-borde bg-white p-3 active:bg-oro-claro"
            >
              <span className="flex items-center gap-3">
                <Miniatura ruta={p.foto_principal} fotos={fotos} />
                <span className="min-w-0">
                  <span className="line-clamp-2">{p.nombre}</span>
                  <span className="text-sm text-tinta-suave">{p.codigo}</span>
                </span>
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className="text-sm">
                  <span className={`block font-semibold ${p.disponible <= 0 ? "text-peligro" : "text-alerta"}`}>
                    {p.disponible <= 0 ? "Agotado" : `Quedan ${p.disponible} · ~${p.cobertura_dias} ${p.cobertura_dias === 1 ? "día" : "días"}`}
                  </span>
                  <span className="text-tinta-suave">
                    Vendió {p.piezas_ventana} en {r.periodo.ventana_dias} días
                  </span>
                </span>
                <span className="rounded-xl bg-oro-oscuro px-3 py-1 text-center text-white">
                  <span className="block text-xs">Pedir</span>
                  <span className="block text-xl font-semibold leading-tight">{p.sugerido}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {inversion > 0 && (
        <p className="text-tinta-suave">
          Reponer todo cuesta unos <strong className="text-tinta">{formatearDolares(inversion)}</strong> (al último costo). Lo sugerido alcanza para ~45 días.
        </p>
      )}
    </div>
  );
}

function Estancados({ r, fotos }: { r: ResumenNegocio; fotos: Fotos }) {
  const e = r.estancados;
  if (e.total === 0) {
    return <p className="text-tinta-suave">¡Nada estancado! Todo lo que tiene stock se ha vendido en los últimos {r.periodo.dias_dormido} días.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg">
        <strong className="font-semibold">{e.total}</strong> {e.total === 1 ? "producto" : "productos"} · {e.piezas} piezas ·{" "}
        <strong className="font-semibold">{formatearDolares(e.valor_costo)}</strong> invertidos (se venden en {formatearDolares(e.valor_venta)})
      </p>
      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(10rem,1fr))]">
        {e.productos.map((p) => (
          <li key={p.id}>
            <Link
              href={`/panel/productos/ficha?codigo=${encodeURIComponent(p.codigo)}`}
              className="flex h-full flex-col gap-2 rounded-2xl border border-borde bg-white p-2 active:bg-oro-claro"
            >
              <Miniatura ruta={p.foto_principal} fotos={fotos} tamano="aspect-square w-full" />
              <span className="line-clamp-2 text-sm">{p.nombre}</span>
              <span className="mt-auto text-sm text-tinta-suave">
                {p.codigo} · {p.stock_fisico} en stock
              </span>
              <span className="text-sm font-semibold text-alerta">
                {p.ultima_venta ? `${p.dias_sin_venta} días sin vender` : `Sin ventas (${p.dias_sin_venta} días)`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {e.total > e.productos.length && <p className="text-sm text-tinta-suave">Se muestran los {e.productos.length} con más dinero invertido.</p>}
    </div>
  );
}

function VentasPorDia({ r }: { r: ResumenNegocio }) {
  const puntos = r.por_dia.map((d) => {
    const fecha = new Date(`${d.dia}T12:00:00Z`);
    const dow = (fecha.getUTCDay() + 6) % 7;
    return {
      clave: d.dia,
      etiqueta: String(Number(d.dia.slice(8))),
      valor: n(d.monto),
      detalle: `${DIAS_CORTOS[dow]} ${Number(d.dia.slice(8))} ${mesCorto(d.dia)} · ${d.ventas} ${d.ventas === 1 ? "venta" : "ventas"}`,
    };
  });
  if (puntos.every((p) => p.valor === 0)) return <Vacio />;
  const promedio = puntos.reduce((s, p) => s + p.valor, 0) / puntos.length;
  return (
    <Columnas
      titulo="Ventas por día del mes"
      puntos={puntos}
      formato={dinero}
      alto={200}
      cadaEtiqueta={puntos.length > 16 ? 3 : 1}
      resaltar={mejorClave(puntos)}
      referencia={{ nombre: "Promedio", valor: promedio }}
    />
  );
}

function PorHora({ r }: { r: ResumenNegocio }) {
  if (r.por_hora.length === 0) return <Vacio />;
  const desde = Math.min(...r.por_hora.map((h) => h.hora), 9);
  const hasta = Math.max(...r.por_hora.map((h) => h.hora), 18);
  const puntos = Array.from({ length: hasta - desde + 1 }, (_, i) => {
    const hora = desde + i;
    const h = r.por_hora.find((x) => x.hora === hora);
    return {
      clave: String(hora),
      etiqueta: String(hora % 12 === 0 ? 12 : hora % 12),
      valor: h?.ventas ?? 0,
      detalle: `${nombreHora(hora)} a ${nombreHora(hora + 1)} · ${formatearDolares(h?.monto ?? 0)}`,
    };
  });
  return (
    <Columnas
      titulo="Ventas por hora"
      puntos={puntos}
      formato={(v) => `${v} ${v === 1 ? "venta" : "ventas"}`}
      formatoEje={conteo}
      alto={150}
      resaltar={mejorClave(puntos)}
    />
  );
}

function Inventario({ r }: { r: ResumenNegocio }) {
  const i = r.inventario;
  const items = [
    { etiqueta: "Piezas en tienda", valor: i.piezas.toLocaleString("es-SV") },
    { etiqueta: "Invertido (costo)", valor: formatearDolares(i.valor_costo) },
    { etiqueta: "Valor a precio de venta", valor: formatearDolares(i.valor_venta) },
    { etiqueta: "Agotados", valor: String(i.agotados), alerta: i.agotados > 0 },
    { etiqueta: "Sin foto", valor: String(i.sin_foto), alerta: i.sin_foto > 0 },
    { etiqueta: "Visibles en la web", valor: `${i.en_web} de ${i.productos}` },
  ];
  return (
    <Tarjeta titulo="Inventario hoy">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((x) => (
          <div key={x.etiqueta} className="rounded-2xl bg-fondo p-3">
            <dt className="text-sm text-tinta-suave">{x.etiqueta}</dt>
            <dd className={`text-2xl font-semibold ${x.alerta ? "text-alerta" : "text-cafe"}`}>{x.valor}</dd>
          </div>
        ))}
      </dl>
      <Link href="/panel/productos" className="mt-3 inline-flex min-h-12 items-center text-oro-oscuro underline underline-offset-4">
        Ir a Productos
      </Link>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- comunes

function Tarjeta({ titulo, detalle, icono, children }: { titulo: string; detalle?: string; icono?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-borde bg-superficie p-5">
      <div>
        <h2 className="flex items-center gap-2 font-marca text-2xl font-semibold text-cafe">
          {icono}
          {titulo}
        </h2>
        {detalle && <p className="text-tinta-suave">{detalle}</p>}
      </div>
      {children}
    </section>
  );
}

function Vacio() {
  return <p className="py-6 text-center text-tinta-suave">Sin ventas en este período.</p>;
}

function mejorClave(puntos: { clave: string; valor: number }[]): string | undefined {
  const mejor = puntos.reduce<{ clave: string; valor: number } | null>((m, p) => (!m || p.valor > m.valor ? p : m), null);
  return mejor && mejor.valor > 0 ? mejor.clave : undefined;
}

function porcentaje(parte: number, total: number): string {
  return total > 0 ? `${Math.round((parte / total) * 100)}%` : "0%";
}
