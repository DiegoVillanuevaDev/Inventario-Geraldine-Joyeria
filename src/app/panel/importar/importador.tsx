"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type JSZip from "jszip";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, FolderArchive, XCircle } from "lucide-react";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import type { Json } from "@/lib/supabase/database.types";
import { formatearDolares } from "@/lib/formato";
import { hashArchivo, leerLibro } from "@/lib/importador/excel";
import { planificarFotos, type PlanFotos } from "@/lib/importador/fotos";
import { agruparProblemas, describirProblema } from "@/lib/importador/reporte";
import { subirFotos, type ResultadoFotos } from "@/lib/importador/subir-fotos";
import type { Problema, ResultadoValidacion } from "@/lib/importador/tipos";
import { cargaParaImportar, validarLibro } from "@/lib/importador/validar";
import { usePerfil } from "../sesion";

type Revision = {
  excel: File;
  hash: string;
  resultado: ResultadoValidacion;
  zip: JSZip | null;
  zipNombre: string | null;
  fotos: PlanFotos | null;
};

type ResumenImportacion = {
  productosCreados: number;
  piezas: number;
  modelosCreados: number;
  ventasCreadas: number;
  fotos: ResultadoFotos | null;
};

type Fase =
  | { fase: "elegir" }
  | { fase: "revisando"; mensaje: string }
  | { fase: "revision"; revision: Revision }
  | { fase: "importando"; revision: Revision; mensaje: string; hechas?: number; total?: number }
  | { fase: "listo"; resumen: ResumenImportacion }
  | { fase: "error"; mensaje: string };

const supabase = () => supabaseNavegador();

/** Trae todas las filas de una consulta, de 1000 en 1000. */
async function todas<T>(
  consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta(desde, desde + 999);
    if (error) throw new Error(error.message);
    filas.push(...(data ?? []));
    if (!data || data.length < 1000) return filas;
  }
}

function hoySV(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/El_Salvador" }).format(new Date());
}

function mensajeDeError(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : String(e);
  if (/ya se importó/i.test(m)) return "Este mismo archivo ya se importó antes. Si lo corregiste, guárdalo de nuevo y vuelve a intentar.";
  if (/No autorizado/i.test(m)) return "Solo la dueña o un admin pueden importar.";
  if (/fetch|network/i.test(m)) return "Sin conexión. Revisa el internet y vuelve a intentar.";
  return m;
}

export function Importador() {
  const perfil = usePerfil();
  const [excel, setExcel] = useState<File | null>(null);
  const [zip, setZip] = useState<File | null>(null);
  const [estado, setEstado] = useState<Fase>({ fase: "elegir" });

  // Avisar antes de cerrar la pestaña a media importación.
  const ocupado = estado.fase === "importando" || estado.fase === "revisando";
  useEffect(() => {
    if (!ocupado) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [ocupado]);

  if (!perfil) return null;
  if (!perfil.esGestor) {
    return (
      <Contenedor>
        <p className="text-xl text-tinta-suave">Solo la dueña o un admin pueden importar el inventario.</p>
      </Contenedor>
    );
  }

  async function revisar() {
    if (!excel) return;
    try {
      setEstado({ fase: "revisando", mensaje: "Leyendo el Excel…" });
      const datos = await excel.arrayBuffer();
      const [hash, libro] = [await hashArchivo(datos), leerLibro(datos)];

      setEstado({ fase: "revisando", mensaje: "Comparando con lo que ya está en el sistema…" });
      const existentes = await todas<{ codigo: string }>((d, h) =>
        supabase().from("productos").select("codigo").order("codigo").range(d, h),
      );
      const resultado = validarLibro(libro, {
        codigosExistentes: new Set(existentes.map((p) => p.codigo)),
        hoy: hoySV(),
      });

      let zipLeido: JSZip | null = null;
      let fotos: PlanFotos | null = null;
      if (zip) {
        setEstado({ fase: "revisando", mensaje: "Abriendo el .zip de fotos…" });
        const { default: JSZipClase } = await import("jszip");
        zipLeido = await JSZipClase.loadAsync(zip);
        const entradas = Object.values(zipLeido.files).filter((f) => !f.dir).map((f) => f.name);
        const subidas = await todas<{ ruta: string }>((d, h) =>
          supabase().from("producto_fotos").select("ruta").order("ruta").range(d, h),
        );
        fotos = planificarFotos(resultado.productos, entradas, new Set(subidas.map((f) => f.ruta)));
      }

      setEstado({
        fase: "revision",
        revision: { excel, hash, resultado, zip: zipLeido, zipNombre: zip?.name ?? null, fotos },
      });
    } catch (e) {
      setEstado({ fase: "error", mensaje: mensajeDeError(e) });
    }
  }

  async function importar(revision: Revision) {
    const { resultado, fotos } = revision;
    const nuevos = resultado.resumen.productosNuevos;
    const porSubir = fotos?.tareas.length ?? 0;
    const confirmacion = [
      nuevos > 0 && `${nuevos} productos (${resultado.resumen.piezas} piezas)`,
      porSubir > 0 && `${porSubir} fotos`,
    ]
      .filter(Boolean)
      .join(" y ");
    if (!window.confirm(`¿Importar ${confirmacion}?`)) return;

    const resumen: ResumenImportacion = { productosCreados: 0, piezas: 0, modelosCreados: 0, ventasCreadas: 0, fotos: null };
    try {
      if (nuevos > 0) {
        setEstado({ fase: "importando", revision, mensaje: "Guardando productos y stock…" });
        const carga = cargaParaImportar(resultado);
        const { data, error } = await supabase().rpc("importar_inventario", {
          p_archivo_nombre: revision.excel.name,
          p_archivo_hash: revision.hash,
          p_productos: carga.productos as unknown as Json,
          p_ventas: carga.ventas as unknown as Json,
          p_reporte: resultado.problemas as unknown as Json,
        });
        if (error) throw error;
        const r = data as { productos_creados: number; piezas: number; modelos_creados: number; ventas_creadas: number };
        Object.assign(resumen, {
          productosCreados: r.productos_creados,
          piezas: r.piezas,
          modelosCreados: r.modelos_creados,
          ventasCreadas: r.ventas_creadas,
        });
      }

      if (fotos && revision.zip && porSubir > 0) {
        setEstado({ fase: "importando", revision, mensaje: "Preparando fotos…" });
        const codigos = [...new Set(fotos.tareas.map((t) => t.codigo))];
        const ids = new Map<string, string>();
        for (let i = 0; i < codigos.length; i += 150) {
          const { data, error } = await supabase()
            .from("productos")
            .select("id, codigo")
            .in("codigo", codigos.slice(i, i + 150));
          if (error) throw error;
          for (const p of data) ids.set(p.codigo, p.id);
        }
        resumen.fotos = await subirFotos(supabase(), revision.zip, fotos.tareas, ids, (hechas, total) =>
          setEstado({ fase: "importando", revision, mensaje: "Comprimiendo y subiendo fotos…", hechas, total }),
        );
      }

      setEstado({ fase: "listo", resumen });
    } catch (e) {
      setEstado({ fase: "error", mensaje: mensajeDeError(e) });
    }
  }

  function reiniciar() {
    setExcel(null);
    setZip(null);
    setEstado({ fase: "elegir" });
  }

  return (
    <Contenedor>
      {estado.fase === "elegir" && (
        <>
          <p className="text-lg text-tinta-suave">
            Sube el Excel del inventario y, si quieres, el .zip con las fotos (nombradas por código: ARE-001-1.jpg).
            Primero se revisa todo; nada se guarda hasta que confirmes.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <ElegirArchivo
              icono={<FileSpreadsheet className="size-10" strokeWidth={1.5} />}
              titulo="Excel del inventario"
              acepta=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              archivo={excel}
              alElegir={setExcel}
            />
            <ElegirArchivo
              icono={<FolderArchive className="size-10" strokeWidth={1.5} />}
              titulo="Fotos en .zip (opcional)"
              acepta=".zip,application/zip"
              archivo={zip}
              alElegir={setZip}
            />
          </div>
          <BotonGrande onClick={revisar} disabled={!excel}>
            Revisar
          </BotonGrande>
        </>
      )}

      {estado.fase === "revisando" && <Progreso mensaje={estado.mensaje} />}

      {estado.fase === "revision" && (
        <VistaRevision revision={estado.revision} alImportar={() => importar(estado.revision)} alCancelar={reiniciar} />
      )}

      {estado.fase === "importando" && (
        <Progreso mensaje={estado.mensaje} hechas={estado.hechas} total={estado.total} aviso="No cierres esta pestaña." />
      )}

      {estado.fase === "listo" && <VistaListo resumen={estado.resumen} alOtra={reiniciar} />}

      {estado.fase === "error" && (
        <div className="flex flex-col gap-4 rounded-3xl border border-peligro bg-peligro-claro p-6">
          <p className="flex items-center gap-3 text-xl font-semibold text-peligro">
            <XCircle className="size-7 shrink-0" /> No se pudo completar
          </p>
          <p className="text-lg">{estado.mensaje}</p>
          <p className="text-tinta-suave">Puedes volver a intentarlo: los productos se guardan todos o ninguno, y lo que ya se subió no se duplica.</p>
          <BotonGrande onClick={reiniciar}>Empezar de nuevo</BotonGrande>
        </div>
      )}
    </Contenedor>
  );
}

function Contenedor({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <h1 className="font-marca text-4xl font-semibold text-cafe">Importar inventario</h1>
      {children}
    </div>
  );
}

function ElegirArchivo({
  icono,
  titulo,
  acepta,
  archivo,
  alElegir,
}: {
  icono: ReactNode;
  titulo: string;
  acepta: string;
  archivo: File | null;
  alElegir: (f: File | null) => void;
}) {
  return (
    <label
      className={[
        "flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed p-6 text-center transition-colors",
        archivo ? "border-oro bg-oro-claro text-cafe" : "border-borde bg-superficie text-tinta-suave hover:border-oro",
      ].join(" ")}
    >
      {icono}
      <span className="text-xl font-semibold text-cafe">{titulo}</span>
      <span className="break-all">{archivo ? archivo.name : "Toca para elegir"}</span>
      <input
        type="file"
        accept={acepta}
        className="sr-only"
        onChange={(e) => alElegir(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function BotonGrande({
  children,
  onClick,
  disabled,
  secundario = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  secundario?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        "flex min-h-16 items-center justify-center rounded-2xl px-10 text-xl font-semibold transition-transform active:scale-[0.98] disabled:opacity-40",
        secundario ? "border border-borde bg-superficie text-cafe active:bg-oro-claro" : "bg-oro text-white active:bg-oro-oscuro",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function Progreso({ mensaje, hechas, total, aviso }: { mensaje: string; hechas?: number; total?: number; aviso?: string }) {
  const pct = total ? Math.round(((hechas ?? 0) / total) * 100) : null;
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl border border-borde bg-superficie p-10 text-center" aria-live="polite">
      <p className="text-xl">{mensaje}</p>
      {pct !== null ? (
        <>
          <div className="h-4 w-full overflow-hidden rounded-full bg-oro-claro">
            <div className="h-full bg-oro transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-lg text-tinta-suave">
            {hechas} de {total} ({pct}%)
          </p>
        </>
      ) : (
        <div className="size-10 animate-spin rounded-full border-4 border-oro-claro border-t-oro" />
      )}
      {aviso && <p className="font-semibold text-alerta">{aviso}</p>}
    </div>
  );
}

function Dato({ valor, etiqueta }: { valor: ReactNode; etiqueta: string }) {
  return (
    <div className="rounded-2xl border border-borde bg-superficie p-4">
      <p className="text-3xl font-semibold text-cafe">{valor}</p>
      <p className="text-tinta-suave">{etiqueta}</p>
    </div>
  );
}

function VistaRevision({
  revision,
  alImportar,
  alCancelar,
}: {
  revision: Revision;
  alImportar: () => void;
  alCancelar: () => void;
}) {
  const { resultado, fotos } = revision;
  const r = resultado.resumen;
  const problemas: Problema[] = [...resultado.problemas, ...(fotos?.problemas ?? [])];
  const errores = problemas.filter((p) => p.severidad === "error");
  const advertencias = problemas.filter((p) => p.severidad === "advertencia");
  const porSubir = fotos?.tareas.length ?? 0;
  const hayAlgo = r.productosNuevos > 0 || porSubir > 0;

  return (
    <>
      <p className="text-lg text-tinta-suave">
        {revision.excel.name}
        {revision.zipNombre && ` · ${revision.zipNombre}`}
      </p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Dato valor={r.productosNuevos} etiqueta="productos nuevos" />
        <Dato valor={r.piezas.toLocaleString("es-SV")} etiqueta="piezas" />
        <Dato valor={formatearDolares(r.valorCosto)} etiqueta="valor a costo" />
        <Dato valor={formatearDolares(r.valorVenta)} etiqueta="valor a precio de venta" />
        <Dato valor={r.individuales} etiqueta="individuales" />
        <Dato valor={r.stands} etiqueta="en stand" />
        {fotos && <Dato valor={porSubir} etiqueta={`fotos por subir (${fotos.tareas.filter((t) => t.publica).length} públicas)`} />}
        {r.ventasValidas > 0 && <Dato valor={r.ventasValidas} etiqueta="ventas anteriores" />}
      </div>

      {r.productosExistentes > 0 && (
        <p className="rounded-2xl bg-oro-claro p-4 text-lg">
          {r.productosExistentes} códigos ya están en el sistema: se dejan como están.
          {fotos && fotos.yaSubidas > 0 && ` ${fotos.yaSubidas} fotos ya estaban subidas.`}
        </p>
      )}

      {errores.length > 0 && (
        <section className="flex flex-col gap-2 rounded-3xl border border-peligro bg-peligro-claro p-5">
          <h2 className="flex items-center gap-2 text-xl font-semibold text-peligro">
            <XCircle className="size-6" /> {errores.length} {errores.length === 1 ? "error" : "errores"}: esas filas no se importan
          </h2>
          <ListaProblemas problemas={errores} />
        </section>
      )}

      {advertencias.length > 0 && (
        <section className="flex flex-col gap-2 rounded-3xl border border-alerta bg-alerta-claro p-5">
          <h2 className="flex items-center gap-2 text-xl font-semibold text-alerta">
            <AlertTriangle className="size-6" /> {advertencias.length} {advertencias.length === 1 ? "aviso" : "avisos"}: se importan igual
          </h2>
          <ListaProblemas problemas={advertencias} />
        </section>
      )}

      {errores.length === 0 && advertencias.length === 0 && (
        <p className="flex items-center gap-2 text-xl text-exito">
          <CheckCircle2 className="size-7" /> Todo en orden.
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <BotonGrande onClick={alImportar} disabled={!hayAlgo}>
          {hayAlgo ? "Importar" : "No hay nada nuevo que importar"}
        </BotonGrande>
        <BotonGrande onClick={alCancelar} secundario>
          Cancelar
        </BotonGrande>
      </div>
    </>
  );
}

function ListaProblemas({ problemas }: { problemas: Problema[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {agruparProblemas(problemas).map(({ tipo, problemas: grupo }) =>
        grupo.length <= 3 ? (
          grupo.map((p, i) => (
            <li key={`${tipo}-${i}`} className="text-base">
              {describirProblema(p)}
            </li>
          ))
        ) : (
          <li key={tipo}>
            <details>
              <summary className="cursor-pointer text-base">
                {describirProblema(grupo[0])} <strong>(y {grupo.length - 1} más iguales)</strong>
              </summary>
              <ul className="mt-1 max-h-64 overflow-y-auto pl-4 text-sm">
                {grupo.slice(1).map((p, i) => (
                  <li key={i}>{describirProblema(p)}</li>
                ))}
              </ul>
            </details>
          </li>
        ),
      )}
    </ul>
  );
}

function VistaListo({ resumen, alOtra }: { resumen: ResumenImportacion; alOtra: () => void }) {
  const f = resumen.fotos;
  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-center gap-3 text-2xl font-semibold text-exito">
        <CheckCircle2 className="size-8" /> Importación terminada
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Dato valor={resumen.productosCreados} etiqueta="productos creados" />
        <Dato valor={resumen.piezas.toLocaleString("es-SV")} etiqueta="piezas en stock" />
        <Dato valor={resumen.modelosCreados} etiqueta="modelos creados" />
        {f && <Dato valor={f.subidas} etiqueta={`fotos subidas (${f.publicadas} públicas)`} />}
        {resumen.ventasCreadas > 0 && <Dato valor={resumen.ventasCreadas} etiqueta="ventas anteriores" />}
      </div>
      {f && f.fallidas.length > 0 && (
        <section className="flex flex-col gap-2 rounded-3xl border border-alerta bg-alerta-claro p-5">
          <h2 className="text-xl font-semibold text-alerta">{f.fallidas.length} fotos no se pudieron subir</h2>
          <p>Vuelve a importar el mismo .zip: solo se suben las que faltan.</p>
          <ul className="max-h-64 overflow-y-auto text-sm">
            {f.fallidas.map((x, i) => (
              <li key={i}>
                {x.codigo} · {x.archivo}: {x.motivo}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/panel"
          className="flex min-h-16 items-center justify-center rounded-2xl bg-oro px-10 text-xl font-semibold text-white active:bg-oro-oscuro"
        >
          Ir al inicio
        </Link>
        <BotonGrande onClick={alOtra} secundario>
          Importar otro archivo
        </BotonGrande>
      </div>
    </div>
  );
}
