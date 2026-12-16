"use client";

import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { CheckCircle2, Loader2, MessageCircle, ShoppingBag, Trash2, X } from "lucide-react";
import {
  MAX_PIEZAS_APARTADO,
  actualizarBolsa,
  agregarABolsa,
  enlaceWhatsApp,
  mensajeApartado,
  piezasEnBolsa,
  urlFoto,
  type FichaCatalogo,
  type ItemBolsa,
} from "@/lib/catalogo/catalogo";
import { useCerrarConAtras } from "@/lib/capa";
import { formatearDolares, ZONA_HORARIA } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";

const CLAVE_BOLSA = "gery:bolsa";
const CLAVE_APARTADO = "gery:ultimo-apartado";
const BASE_FOTOS = process.env.NEXT_PUBLIC_SUPABASE_URL!;

type Apartado = { numero: number; expira_en: string; nombre: string; items: ItemBolsa[] };

type ContextoBolsa = {
  bolsa: ItemBolsa[];
  agregar: (item: ItemBolsa) => string | null;
  abrir: () => void;
};

const Contexto = createContext<ContextoBolsa | null>(null);

export function useBolsa() {
  const c = use(Contexto);
  if (!c) throw new Error("useBolsa fuera de ProveedorBolsa");
  return c;
}

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const t = localStorage.getItem(clave);
    return t ? (JSON.parse(t) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

const venceTexto = (iso: string) =>
  new Intl.DateTimeFormat("es-SV", { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: ZONA_HORARIA }).format(new Date(iso));

/** Dónde y cuándo recoger lo apartado. */
export type DatosRecoger = { lugar: string; horario: string[]; mapa: string };

export function ProveedorBolsa({ whatsapp, horas, tienda, children }: { whatsapp: string; horas: number; tienda: DatosRecoger; children: ReactNode }) {
  const [bolsa, setBolsa] = useState<ItemBolsa[]>([]);
  const [ultimo, setUltimo] = useState<Apartado | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [cargada, setCargada] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer localStorage al montar
    setBolsa(leer<ItemBolsa[]>(CLAVE_BOLSA, []));
    const a = leer<Apartado | null>(CLAVE_APARTADO, null);
    setUltimo(a && new Date(a.expira_en) > new Date() ? a : null);
    setCargada(true);
  }, []);

  useEffect(() => {
    if (cargada) localStorage.setItem(CLAVE_BOLSA, JSON.stringify(bolsa));
  }, [bolsa, cargada]);

  const cerrar = useCallback(() => setAbierta(false), []);

  const valor: ContextoBolsa = {
    bolsa,
    abrir: () => setAbierta(true),
    agregar: (item) => {
      const r = agregarABolsa(bolsa, item);
      if (!r.agregado) return r.motivo ?? "No se pudo agregar.";
      setBolsa(r.bolsa);
      setAbierta(true);
      return null;
    },
  };

  return (
    <Contexto value={valor}>
      {children}
      {abierta && (
        <PanelBolsa
          bolsa={bolsa}
          ultimo={ultimo}
          whatsapp={whatsapp}
          horas={horas}
          tienda={tienda}
          onCerrar={cerrar}
          onPrecios={setBolsa}
          onQuitar={(codigo) => setBolsa((b) => b.filter((i) => i.codigo !== codigo))}
          onApartado={(a) => {
            setUltimo(a);
            localStorage.setItem(CLAVE_APARTADO, JSON.stringify(a));
            setBolsa([]);
          }}
        />
      )}
    </Contexto>
  );
}

export function BotonBolsa() {
  const { bolsa, abrir } = useBolsa();
  const n = piezasEnBolsa(bolsa);
  return (
    <button
      type="button"
      onClick={abrir}
      className="relative flex h-11 items-center gap-2 rounded-full border border-borde bg-superficie px-4 text-sm font-medium text-cafe"
      aria-label={n ? `Mi apartado: ${n} pieza${n > 1 ? "s" : ""}` : "Mi apartado"}
    >
      <ShoppingBag className="size-5" aria-hidden />
      <span className="hidden sm:inline">Mi apartado</span>
      {n > 0 && (
        <span className="flex size-6 items-center justify-center rounded-full bg-oro-oscuro text-xs font-semibold text-white">{n}</span>
      )}
    </button>
  );
}

function PanelBolsa({
  bolsa,
  ultimo,
  whatsapp,
  horas,
  tienda,
  onCerrar,
  onQuitar,
  onPrecios,
  onApartado,
}: {
  bolsa: ItemBolsa[];
  ultimo: Apartado | null;
  whatsapp: string;
  horas: number;
  tienda: DatosRecoger;
  onCerrar: () => void;
  onQuitar: (codigo: string) => void;
  onPrecios: (cambiar: (bolsa: ItemBolsa[]) => ItemBolsa[]) => void;
  onApartado: (a: Apartado) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recien, setRecien] = useState<Apartado | null>(null);
  const total = bolsa.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const mostrar = recien ?? (bolsa.length === 0 ? ultimo : null);

  const dialogo = useRef<HTMLDialogElement>(null);
  useCerrarConAtras(onCerrar);

  // showModal: el teclado y el lector de pantalla se quedan dentro, y al cerrar
  // el foco vuelve a donde estaba.
  useEffect(() => {
    const d = dialogo.current;
    d?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d?.close();
      document.body.style.overflow = "";
    };
  }, []);

  /** Precios de este momento: lo elegido pudo quedarse ahí desde ayer. */
  const ponerAlDia = useCallback(
    async (codigos: string[]) => {
      const respuestas = await Promise.all(codigos.map((c) => supabaseNavegador().rpc("catalogo_producto", { p_codigo: c })));
      const actuales = respuestas.flatMap((r) => (r.data ? [r.data as unknown as FichaCatalogo] : []));
      onPrecios((b) => actualizarBolsa(b, actuales.map((a) => ({ ...a, precio: Number(a.precio) }))));
    },
    [onPrecios],
  );
  const [alAbrir] = useState(() => bolsa.map((i) => i.codigo));
  useEffect(() => {
    if (alAbrir.length > 0) void ponerAlDia(alAbrir);
  }, [alAbrir, ponerAlDia]);

  async function apartar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (nombre.trim().length < 2) return setError("Escribe tu nombre.");
    if (telefono.replace(/\D/g, "").length < 8) return setError("Escribe tu número de WhatsApp (8 dígitos).");
    setEnviando(true);
    const { data, error } = await supabaseNavegador().rpc("apartar", {
      p_nombre: nombre,
      p_whatsapp: telefono,
      p_items: bolsa.map((i) => ({ codigo: i.codigo, cantidad: i.cantidad })),
      p_nota: nota || undefined,
      p_total_esperado: Math.round(total * 100) / 100,
    });
    if (error?.code === "GC001") await ponerAlDia(bolsa.map((i) => i.codigo));
    setEnviando(false);
    if (error) {
      if (error.code === "GC001") return setError("El precio acaba de cambiar. Arriba está el total nuevo: si estás de acuerdo, toca Apartar otra vez.");
      setError(error.code === "22023" ? error.message : "No se pudo apartar. Revisa tu conexión e intenta otra vez.");
      return;
    }
    const r = data as { numero: number; expira_en: string };
    const a: Apartado = { numero: r.numero, expira_en: r.expira_en, nombre: nombre.trim(), items: bolsa };
    setRecien(a);
    onApartado(a);
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-bolsa"
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      // Tocar fuera del panel (el fondo oscuro es el propio <dialog>).
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md bg-fondo text-tinta shadow-xl backdrop:bg-tinta/40"
    >
      <div className="flex h-full flex-col overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-borde bg-fondo px-5 py-4">
          <h2 id="titulo-bolsa" className="font-marca text-2xl font-semibold text-cafe">
            Mi apartado
          </h2>
          <button type="button" onClick={onCerrar} className="flex size-11 items-center justify-center rounded-full hover:bg-oro-claro" aria-label="Cerrar">
            <X className="size-6" aria-hidden />
          </button>
        </div>

        {mostrar ? (
          <Confirmacion apartado={mostrar} whatsapp={whatsapp} tienda={tienda} onCerrar={onCerrar} />
        ) : bolsa.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-tinta-suave">
            <ShoppingBag className="size-12 text-oro" aria-hidden />
            <p className="text-lg">Todavía no has elegido piezas.</p>
            <p>Toca “Apartar” en la pieza que te guste: te la guardamos {horas} horas en la tienda.</p>
          </div>
        ) : (
          <form onSubmit={apartar} className="flex flex-1 flex-col gap-5 p-5">
            <ul className="flex flex-col gap-3">
              {bolsa.map((i) => (
                <li key={i.codigo} className="flex items-center gap-3 rounded-2xl border border-borde bg-superficie p-3">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-oro-claro">
                    {i.foto && <Image src={urlFoto(BASE_FOTOS, i.foto)} alt="" fill sizes="64px" quality={70} className="object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium">{i.nombre}</p>
                    <p className="text-sm text-tinta-suave">
                      {i.codigo} · {i.cantidad > 1 ? `${i.cantidad} × ` : ""}
                      {formatearDolares(i.precio)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuitar(i.codigo)}
                    className="flex size-11 items-center justify-center rounded-full text-tinta-suave hover:bg-peligro-claro hover:text-peligro"
                    aria-label={`Quitar ${i.nombre}`}
                  >
                    <Trash2 className="size-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-baseline justify-between border-t border-borde pt-4 text-lg">
              <span>Total</span>
              <span className="font-semibold text-cafe">{formatearDolares(total)}</span>
            </div>
            <p className="rounded-2xl bg-oro-claro p-4 text-sm leading-relaxed text-cafe">
              Te guardamos {piezasEnBolsa(bolsa) > 1 ? "las piezas" : "la pieza"} <strong>{horas} horas</strong>. Pagas al recoger en la tienda.
              Puedes apartar hasta {MAX_PIEZAS_APARTADO} piezas.
            </p>
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">Tu nombre</span>
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                autoComplete="name"
                maxLength={60}
                required
                className="h-12 rounded-xl border border-borde bg-superficie px-4 text-base"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">Tu WhatsApp</span>
              <input
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="7000-0000"
                maxLength={20}
                required
                className="h-12 rounded-xl border border-borde bg-superficie px-4 text-base"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">
                Nota <span className="font-normal text-tinta-suave">(opcional)</span>
              </span>
              <textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="Ej.: paso mañana por la tarde"
                className="rounded-xl border border-borde bg-superficie px-4 py-3 text-base"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-peligro-claro p-3 text-peligro">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={enviando}
              className="flex h-14 items-center justify-center gap-2 rounded-full bg-oro-oscuro text-lg font-semibold text-white hover:bg-cafe disabled:opacity-60"
            >
              {enviando && <Loader2 className="size-5 animate-spin" aria-hidden />}
              Apartar
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}

function Confirmacion({ apartado, whatsapp, tienda, onCerrar }: { apartado: Apartado; whatsapp: string; tienda: DatosRecoger; onCerrar: () => void }) {
  const vence = venceTexto(apartado.expira_en);
  const enlace = enlaceWhatsApp(whatsapp, mensajeApartado(apartado.numero, apartado.nombre, apartado.items, vence));
  return (
    <div className="flex flex-1 flex-col items-center gap-4 p-8 text-center">
      <CheckCircle2 className="size-14 text-exito" aria-hidden />
      <h3 className="font-marca text-3xl font-semibold text-cafe">¡Apartado #{apartado.numero}!</h3>
      <p className="text-lg">
        Te lo guardamos hasta el <strong>{vence}</strong>
      </p>
      <ul className="w-full text-left text-tinta-suave">
        {apartado.items.map((i) => (
          <li key={i.codigo} className="border-b border-borde py-2">
            {i.cantidad > 1 ? `${i.cantidad} × ` : ""}
            {i.nombre} <span className="text-sm">({i.codigo})</span>
          </li>
        ))}
      </ul>
      <div className="w-full rounded-2xl bg-oro-claro p-4 text-left text-sm text-cafe">
        <p className="font-semibold">Recógelo en {tienda.lugar}</p>
        {tienda.horario.map((h) => (
          <p key={h}>{h}</p>
        ))}
        <a href={tienda.mapa} target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-medium underline underline-offset-4">
          Cómo llegar
        </a>
      </div>
      <p>Avísanos por WhatsApp para confirmarlo:</p>
      <a
        href={enlace}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-exito text-lg font-semibold text-white"
      >
        <MessageCircle className="size-6" aria-hidden />
        Avisar por WhatsApp
      </a>
      <button type="button" onClick={onCerrar} className="h-12 text-cafe underline underline-offset-4">
        Seguir viendo
      </button>
    </div>
  );
}
