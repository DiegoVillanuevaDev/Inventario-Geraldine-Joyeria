"use client";

import { useRef, useState } from "react";
import { Camera, Globe, ImageOff, Images, Star, Trash2 } from "lucide-react";
import { agregarFoto, borrarFoto, cambiarPublica, guardarOrden, type FotoProducto } from "@/lib/fotos/imagen";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { useMiniaturas } from "../../vender/datos";
import { mensajeError } from "../datos";

/**
 * Galería del producto. La gestora agrega fotos (cámara o galería), elige la
 * principal, decide cuáles van a la web y borra.
 */
export function FotosProducto({
  producto,
  fotos,
  editable,
  alCambiar,
}: {
  producto: { id: string; codigo: string };
  fotos: FotoProducto[];
  editable: boolean;
  alCambiar: () => Promise<void>;
}) {
  const urls = useMiniaturas(fotos.map((f) => f.ruta));
  const [elegida, setElegida] = useState(0);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Las fotos nuevas van a la web si el producto ya tiene fotos en la web.
  // Se calcula en cada render porque las fotos llegan después que el producto.
  const [eleccion, setEleccion] = useState<boolean | null>(null);
  const publicar = eleccion ?? fotos.some((f) => f.publica);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const actual = fotos[Math.min(elegida, fotos.length - 1)];

  async function subir(archivos: FileList | null) {
    if (!archivos || archivos.length === 0) return;
    setError(null);
    const lista = Array.from(archivos);
    let fallidas = 0;
    for (let i = 0; i < lista.length; i++) {
      setProgreso(lista.length > 1 ? `Subiendo ${i + 1} de ${lista.length}…` : "Subiendo foto…");
      try {
        await agregarFoto(supabaseNavegador(), lista[i], producto, { orden: fotos.length + i, publica: publicar });
      } catch {
        fallidas++;
      }
    }
    setProgreso(null);
    for (const entrada of [camara.current, galeria.current]) if (entrada) entrada.value = "";
    if (fallidas) setError(fallidas === lista.length ? "No se pudo subir. Revisa la conexión." : `${fallidas} no se pudieron subir.`);
    await alCambiar();
    setElegida(fotos.length);
  }

  async function accion(id: string, trabajo: () => Promise<void>) {
    setOcupada(id);
    setError(null);
    try {
      await trabajo();
      await alCambiar();
    } catch (e) {
      setError(mensajeError(e as { message?: string }));
    } finally {
      setOcupada(null);
    }
  }

  const hacerPrincipal = (foto: FotoProducto) =>
    accion(foto.id, async () => {
      await guardarOrden(supabaseNavegador(), [foto, ...fotos.filter((f) => f.id !== foto.id)]);
      setElegida(0);
    });

  return (
    <section aria-label="Fotos" className="flex flex-col gap-3">
      <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border border-borde bg-oro-claro">
        {actual && urls.get(actual.ruta) ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Supabase
          <img src={urls.get(actual.ruta)} alt={`Foto de ${producto.codigo}`} className="size-full object-contain" />
        ) : actual ? (
          <span className="text-tinta-suave">Cargando…</span>
        ) : (
          <span className="flex flex-col items-center gap-2 text-tinta-suave">
            <ImageOff aria-hidden className="size-12" /> Sin fotos
          </span>
        )}
      </div>

      {fotos.length > 0 && (
        <ul className="grid grid-cols-4 gap-2">
          {fotos.map((f, i) => (
            <li key={f.id} className="relative">
              <button
                type="button"
                onClick={() => setElegida(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={actual?.id === f.id}
                className={`block aspect-square w-full overflow-hidden rounded-xl border-2 bg-oro-claro ${actual?.id === f.id ? "border-oro" : "border-transparent"}`}
              >
                {urls.get(f.ruta) && (
                  // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Supabase
                  <img src={urls.get(f.ruta)} alt="" className="size-full object-cover" />
                )}
              </button>
              <span className="pointer-events-none absolute left-1 top-1 flex gap-0.5">
                {i === 0 && <Star aria-label="Principal" className="size-5 fill-oro text-oro drop-shadow" />}
                {f.publica && <Globe aria-label="En la web" className="size-5 rounded-full bg-white/90 p-0.5 text-exito" />}
              </span>
            </li>
          ))}
        </ul>
      )}

      {editable && actual && (
        <div className="flex flex-wrap gap-2">
          {fotos[0]?.id !== actual.id && (
            <BotonFoto onClick={() => hacerPrincipal(actual)} disabled={ocupada !== null}>
              <Star className="size-5" /> Principal
            </BotonFoto>
          )}
          <BotonFoto
            onClick={() => accion(actual.id, () => cambiarPublica(supabaseNavegador(), actual, producto.codigo, !actual.publica))}
            disabled={ocupada !== null}
            activo={actual.publica}
          >
            <Globe className="size-5" /> {ocupada === actual.id ? "…" : actual.publica ? "En la web" : "Solo interna"}
          </BotonFoto>
          {borrando === actual.id ? (
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  accion(actual.id, async () => {
                    await borrarFoto(supabaseNavegador(), actual);
                    setBorrando(null);
                    setElegida(0);
                  })
                }
                disabled={ocupada !== null}
                className="min-h-12 rounded-xl bg-peligro px-4 font-semibold text-white"
              >
                Sí, borrar
              </button>
              <button type="button" onClick={() => setBorrando(null)} className="min-h-12 rounded-xl border border-borde bg-white px-4">
                No
              </button>
            </span>
          ) : (
            <BotonFoto onClick={() => setBorrando(actual.id)} disabled={ocupada !== null} peligro>
              <Trash2 className="size-5" /> Borrar
            </BotonFoto>
          )}
        </div>
      )}

      {editable && (
        <div className="flex flex-col gap-2">
          {/* Dos entradas: en Android, sin `capture` puede abrirse solo la galería. */}
          <input
            ref={camara}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => void subir(e.target.files)}
            aria-label="Tomar foto"
          />
          <input
            ref={galeria}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => void subir(e.target.files)}
            aria-label="Elegir fotos"
          />
          {progreso ? (
            <p role="status" className="flex min-h-14 items-center justify-center rounded-2xl bg-oro-claro text-lg font-semibold text-oro-oscuro">
              {progreso}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => camara.current?.click()}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-oro-oscuro px-2 font-semibold whitespace-nowrap text-white active:bg-cafe"
              >
                <Camera aria-hidden className="size-6 shrink-0" /> Tomar foto
              </button>
              <button
                type="button"
                onClick={() => galeria.current?.click()}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-oro bg-superficie px-2 font-semibold whitespace-nowrap text-oro-oscuro active:bg-oro-claro"
              >
                <Images aria-hidden className="size-6 shrink-0" /> Galería
              </button>
            </div>
          )}
          <label className="flex min-h-11 items-center gap-3 text-tinta-suave">
            <input type="checkbox" checked={publicar} onChange={(e) => setEleccion(e.target.checked)} className="size-5 accent-oro" />
            Las fotos nuevas van a la web
          </label>
        </div>
      )}

      {error && <p role="alert" className="rounded-2xl bg-peligro-claro p-3 text-peligro">{error}</p>}
    </section>
  );
}

function BotonFoto({
  onClick,
  disabled,
  activo,
  peligro,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  activo?: boolean;
  peligro?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-12 items-center gap-2 rounded-xl border px-4 disabled:opacity-50 ${
        peligro ? "border-peligro text-peligro" : activo ? "border-exito bg-exito-claro text-exito" : "border-borde bg-white"
      }`}
    >
      {children}
    </button>
  );
}
