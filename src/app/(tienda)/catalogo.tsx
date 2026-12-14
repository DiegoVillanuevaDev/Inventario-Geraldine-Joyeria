"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Gem, Hand, Search, Sparkles, X } from "lucide-react";
import {
  FILTROS_VACIOS,
  RANGOS_PRECIO,
  filtrar,
  filtrosAUrl,
  filtrosDeUrl,
  urlFoto,
  type Filtros,
  type Orden,
  type Tarjeta,
} from "@/lib/catalogo/catalogo";
import { formatearDolares } from "@/lib/formato";

const BASE_FOTOS = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const POR_PAGINA = 24;

type Categoria = { prefijo: string; nombre: string };

/**
 * Lista con filtros. El HTML inicial trae todo el catálogo (bueno para
 * buscadores); los filtros se leen de la URL al montar y se escriben con
 * replaceState para que un enlace compartido abra con los mismos filtros.
 */
export function Catalogo({ tarjetas, categorias }: { tarjetas: Tarjeta[]; categorias: Categoria[] }) {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VACIOS);
  const [mostrar, setMostrar] = useState(POR_PAGINA);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filtros iniciales desde la URL
    setFiltros(filtrosDeUrl(new URLSearchParams(window.location.search)));
  }, []);

  function cambiar(cambio: Partial<Filtros>) {
    const nuevos = { ...filtros, ...cambio };
    setFiltros(nuevos);
    setMostrar(POR_PAGINA);
    window.history.replaceState(null, "", `${window.location.pathname}${filtrosAUrl(nuevos)}`);
  }

  const resultado = useMemo(() => filtrar(tarjetas, filtros), [tarjetas, filtros]);
  const conCategoria = categorias.filter((c) => tarjetas.some((t) => t.variantes.some((v) => v.categoria === c.prefijo)));
  const hayFiltros = filtrosAUrl({ ...filtros, orden: "nuevo" }) !== "";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <Chip activo={!filtros.categoria} onClick={() => cambiar({ categoria: null })}>
            Todo
          </Chip>
          {conCategoria.map((c) => (
            <Chip key={c.prefijo} activo={filtros.categoria === c.prefijo} onClick={() => cambiar({ categoria: filtros.categoria === c.prefijo ? null : c.prefijo })}>
              {c.nombre}
            </Chip>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-48 flex-1">
            <span className="sr-only">Buscar</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-tinta-suave" aria-hidden />
            <input
              type="search"
              value={filtros.q}
              onChange={(e) => cambiar({ q: e.target.value })}
              placeholder="Buscar: luna, ojo de tigre, ARE-012…"
              className="h-11 w-full rounded-full border border-borde bg-superficie pr-4 pl-11 text-base"
            />
          </label>
          <select
            value={filtros.precio ?? ""}
            onChange={(e) => cambiar({ precio: (e.target.value || null) as Filtros["precio"] })}
            className="h-11 rounded-full border border-borde bg-superficie px-4 text-base"
            aria-label="Precio"
          >
            <option value="">Cualquier precio</option>
            {RANGOS_PRECIO.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>
          <select
            value={filtros.orden}
            onChange={(e) => cambiar({ orden: e.target.value as Orden })}
            className="h-11 rounded-full border border-borde bg-superficie px-4 text-base"
            aria-label="Ordenar"
          >
            <option value="nuevo">Lo más nuevo</option>
            <option value="precio_asc">Menor precio</option>
            <option value="precio_desc">Mayor precio</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip activo={filtros.piedra === "natural"} onClick={() => cambiar({ piedra: filtros.piedra === "natural" ? null : "natural" })}>
            <Gem className="size-4" aria-hidden /> Piedra natural
          </Chip>
          <Chip activo={filtros.piedra === "circonia"} onClick={() => cambiar({ piedra: filtros.piedra === "circonia" ? null : "circonia" })}>
            <Sparkles className="size-4" aria-hidden /> Circonia
          </Chip>
          <Chip activo={filtros.hechaAMano} onClick={() => cambiar({ hechaAMano: !filtros.hechaAMano })}>
            <Hand className="size-4" aria-hidden /> Hecho a mano
          </Chip>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => cambiar({ ...FILTROS_VACIOS, orden: filtros.orden })}
              className="flex h-10 items-center gap-1 px-3 text-sm text-cafe underline underline-offset-4"
            >
              <X className="size-4" aria-hidden /> Quitar filtros
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-tinta-suave" aria-live="polite">
        {resultado.length === 1 ? "1 resultado" : `${resultado.length} resultados`}
      </p>

      {resultado.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-borde p-10 text-center text-tinta-suave">
          No encontramos piezas con esos filtros.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          {resultado.slice(0, mostrar).map((t, i) => (
            <li key={t.clave}>
              <TarjetaProducto tarjeta={t} prioridad={i < 4} />
            </li>
          ))}
        </ul>
      )}

      {resultado.length > mostrar && (
        <button
          type="button"
          onClick={() => setMostrar((m) => m + POR_PAGINA)}
          className="mx-auto h-12 rounded-full border border-oro px-8 font-medium text-cafe hover:bg-oro-claro"
        >
          Ver más ({resultado.length - mostrar})
        </button>
      )}
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
        activo ? "border-cafe bg-cafe text-white" : "border-borde bg-superficie text-tinta hover:border-oro"
      }`}
    >
      {children}
    </button>
  );
}

function TarjetaProducto({ tarjeta: t, prioridad }: { tarjeta: Tarjeta; prioridad: boolean }) {
  const precio = t.precioMin === t.precioMax ? formatearDolares(t.precioMin) : `Desde ${formatearDolares(t.precioMin)}`;
  return (
    <Link href={`/p/${t.codigo}`} className="group flex flex-col gap-2">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-oro-claro">
        <Image
          src={urlFoto(BASE_FOTOS, t.foto)}
          alt={t.nombre}
          fill
          sizes="(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw"
          quality={70}
          preload={prioridad}
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {t.nuevo && <span className="rounded-full bg-superficie/95 px-2.5 py-0.5 text-xs font-semibold text-oro-oscuro">Nuevo</span>}
          {t.pocas && <span className="rounded-full bg-superficie/95 px-2.5 py-0.5 text-xs font-semibold text-alerta">Últimas piezas</span>}
        </div>
      </div>
      <div className="px-1">
        <p className="line-clamp-2 leading-snug group-hover:text-cafe">{t.nombre}</p>
        <p className="mt-0.5 font-semibold text-cafe">{precio}</p>
        {t.variantes.length > 1 && <p className="text-sm text-tinta-suave">{t.variantes.length} opciones</p>}
      </div>
    </Link>
  );
}
