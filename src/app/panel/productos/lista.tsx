"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Gem, ImageOff, Plus, Search, X } from "lucide-react";
import { CATEGORIAS, type Prefijo } from "@/lib/categorias";
import { formatearDolares } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import type { ProductoFicha } from "@/lib/productos/formulario";
import { useMiniaturas } from "../vender/datos";
import { usePerfil } from "../sesion";
import { useProductos } from "./datos";

type Filtro = "activos" | "stock_bajo" | "sin_foto" | "archivados";
const FILTROS: { id: Filtro; nombre: string }[] = [
  { id: "activos", nombre: "Activos" },
  { id: "stock_bajo", nombre: "Stock bajo" },
  { id: "sin_foto", nombre: "Sin foto" },
  { id: "archivados", nombre: "Archivados" },
];

const CLAVE = "gery:productos:filtros";
const POR_PAGINA = 60;

type Estado = { q: string; categoria: Prefijo | null; filtro: Filtro };

function leerEstado(): Estado {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null") as Estado | null;
    if (guardado && typeof guardado.q === "string") return guardado;
  } catch {}
  return { q: "", categoria: null, filtro: "activos" };
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ListaProductos() {
  const perfil = usePerfil();
  if (!perfil) return null;
  return <Lista esGestor={perfil.esGestor} />;
}

function Lista({ esGestor }: { esGestor: boolean }) {
  const { productos, error } = useProductos();
  // Los filtros sobreviven a ir a una ficha y volver (sessionStorage).
  const [estado, setEstado] = useState<Estado>(leerEstado);
  const [limite, setLimite] = useState(POR_PAGINA);
  const { q, categoria, filtro } = estado;

  useEffect(() => {
    sessionStorage.setItem(CLAVE, JSON.stringify(estado));
  }, [estado]);

  const cambiar = (parcial: Partial<Estado>) => {
    setLimite(POR_PAGINA);
    setEstado((e) => ({ ...e, ...parcial }));
  };

  const filtrados = useMemo(() => {
    if (!productos) return [];
    const palabras = sinAcentos(q.trim()).split(/\s+/).filter(Boolean);
    return productos.filter((p) => {
      if (categoria && !p.codigo.startsWith(`${categoria}-`)) return false;
      if (filtro === "archivados" ? p.estado !== "archivado" : p.estado !== "activo") return false;
      if (filtro === "stock_bajo" && !p.stock_bajo) return false;
      if (filtro === "sin_foto" && p.fotos_total > 0) return false;
      if (palabras.length) {
        const texto = sinAcentos(`${p.codigo} ${p.nombre} ${p.modelo_nombre ?? ""} ${p.color ?? ""}`);
        if (!palabras.every((w) => texto.includes(w))) return false;
      }
      return true;
    });
  }, [productos, q, categoria, filtro]);

  const visibles = filtrados.slice(0, limite);
  const miniaturas = useMiniaturas(visibles.map((p) => p.foto_principal));

  const conteos = useMemo(() => {
    const activos = (productos ?? []).filter((p) => p.estado === "activo");
    return {
      stock_bajo: activos.filter((p) => p.stock_bajo).length,
      sin_foto: activos.filter((p) => p.fotos_total === 0).length,
    };
  }, [productos]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-marca text-3xl font-semibold text-cafe">Productos</h1>
        {esGestor && (
          <Link
            href="/panel/productos/nuevo"
            className="flex min-h-12 items-center gap-2 rounded-xl bg-oro-oscuro px-4 text-lg font-semibold text-white active:bg-cafe"
          >
            <Plus className="size-5" /> Nuevo
          </Link>
        )}
      </div>

      {esGestor && <ResumenInventario />}

      <label className="relative block">
        <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-tinta-suave" />
        <input
          type="text"
          inputMode="search"
          value={q}
          onChange={(e) => cambiar({ q: e.target.value })}
          placeholder="Buscar por código, nombre o modelo"
          aria-label="Buscar productos"
          className="min-h-14 w-full rounded-2xl border border-borde bg-white pl-13 pr-14 text-xl"
        />
        {q && (
          <button
            type="button"
            onClick={() => cambiar({ q: "" })}
            aria-label="Borrar búsqueda"
            className="absolute right-1 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-xl text-tinta-suave active:bg-oro-claro"
          >
            <X className="size-6" />
          </button>
        )}
      </label>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Categoría">
        <Chip activo={categoria === null} onClick={() => cambiar({ categoria: null })}>
          Todas
        </Chip>
        {(Object.keys(CATEGORIAS) as Prefijo[]).map((c) => (
          <Chip key={c} activo={categoria === c} onClick={() => cambiar({ categoria: categoria === c ? null : c })}>
            {CATEGORIAS[c].nombre}
          </Chip>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => cambiar({ filtro: f.id })}
            aria-pressed={filtro === f.id}
            className={`min-h-11 rounded-xl border px-4 ${
              filtro === f.id ? "border-cafe bg-cafe text-white" : "border-borde bg-superficie text-tinta"
            }`}
          >
            {f.nombre}
            {f.id === "stock_bajo" && conteos.stock_bajo > 0 && <span className="ml-1 opacity-80">({conteos.stock_bajo})</span>}
            {f.id === "sin_foto" && conteos.sin_foto > 0 && <span className="ml-1 opacity-80">({conteos.sin_foto})</span>}
          </button>
        ))}
      </div>

      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}
      {!productos && !error && <p className="py-10 text-center text-tinta-suave">Cargando…</p>}

      {productos && (
        <p className="text-tinta-suave" aria-live="polite">
          {filtrados.length} {filtrados.length === 1 ? "producto" : "productos"}
        </p>
      )}

      {productos && filtrados.length === 0 && (
        <p className="py-10 text-center text-xl text-tinta-suave">No hay productos con estos filtros.</p>
      )}

      <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(20rem,1fr))]">
        {visibles.map((p) => (
          <li key={p.id}>
            <Fila producto={p} miniatura={p.foto_principal ? miniaturas.get(p.foto_principal) : undefined} />
          </li>
        ))}
      </ul>

      {filtrados.length > limite && (
        <button
          type="button"
          onClick={() => setLimite((l) => l + POR_PAGINA)}
          className="min-h-14 rounded-2xl border border-borde bg-superficie text-lg active:bg-oro-claro"
        >
          Ver más ({filtrados.length - limite})
        </button>
      )}
    </div>
  );
}

function Fila({ producto: p, miniatura }: { producto: ProductoFicha; miniatura?: string }) {
  const agotado = p.disponible <= 0;
  return (
    <Link
      href={`/panel/productos/ficha?codigo=${encodeURIComponent(p.codigo)}`}
      className="flex min-h-20 items-center gap-3 rounded-2xl border border-borde bg-superficie p-2 pr-4 active:bg-oro-claro"
    >
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-oro-claro">
        {miniatura ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Supabase
          <img src={miniatura} alt="" className="size-full object-cover" />
        ) : p.fotos_total === 0 ? (
          <ImageOff aria-hidden className="size-6 text-tinta-suave" />
        ) : (
          <Gem aria-hidden className="size-6 text-oro" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg">{p.nombre}</span>
        <span className="flex items-center gap-2 text-sm text-tinta-suave">
          <span>{p.codigo}</span>
          {p.es_grupal && <span className="whitespace-nowrap rounded bg-oro-claro px-1.5 text-xs text-cafe">Stand</span>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-lg font-semibold text-cafe">{formatearDolares(p.precio_venta)}</span>
        <span
          className={`whitespace-nowrap text-sm ${agotado ? "font-semibold text-peligro" : p.stock_bajo ? "font-semibold text-alerta" : "text-tinta-suave"}`}
        >
          {agotado ? "Agotado" : `${p.disponible} en stock`}
        </span>
      </span>
    </Link>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 ${
        activo ? "border-oro-oscuro bg-oro-oscuro text-white" : "border-borde bg-superficie"
      }`}
    >
      {children}
    </button>
  );
}

type Valor = { productos_con_stock: number; piezas: number; valor_costo: string | number; valor_venta: string | number };

function ResumenInventario() {
  const [valor, setValor] = useState<Valor | null>(null);
  useEffect(() => {
    void supabaseNavegador()
      .from("v_valor_inventario")
      .select("productos_con_stock, piezas, valor_costo, valor_venta")
      .maybeSingle()
      .then(({ data }) => setValor(data as Valor | null));
  }, []);
  if (!valor) return null;
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-oro-claro p-4 text-center">
      <div>
        <dt className="text-sm text-tinta-suave">Piezas</dt>
        <dd className="text-xl font-semibold">{valor.piezas.toLocaleString("es-SV")}</dd>
      </div>
      <div>
        <dt className="text-sm text-tinta-suave">Valor a costo</dt>
        <dd className="text-xl font-semibold">{formatearDolares(valor.valor_costo)}</dd>
      </div>
      <div>
        <dt className="text-sm text-tinta-suave">Valor a precio</dt>
        <dd className="text-xl font-semibold">{formatearDolares(valor.valor_venta)}</dd>
      </div>
    </dl>
  );
}
