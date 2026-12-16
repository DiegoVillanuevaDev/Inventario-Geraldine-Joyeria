"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, Clock, Loader2, MessageCircle, RefreshCw, ShoppingBag, Unlock, Wallet } from "lucide-react";
import { enlaceWhatsApp, tiempoApartado } from "@/lib/catalogo/catalogo";
import { useAlVolver } from "@/lib/al-volver";
import { esErrorDeRed, quedoEnDuda, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { formatearDolares, formatearHora, ZONA_HORARIA } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import type { Carrito } from "@/lib/venta/carrito";
import type { ResumenVenta } from "@/lib/venta/recibo";
import { Cobro, PRECIO_CAMBIO, type DatosCobro, type ResultadoCobro } from "../vender/cobro";
import { useMiniaturas, useTienda } from "../vender/datos";

type Item = { id: number; producto_id: string; codigo: string; nombre: string; precio: number; cantidad: number };
type Apartado = {
  id: string;
  numero: number;
  nombre: string;
  whatsapp: string;
  nota: string | null;
  estado: "pendiente" | "confirmado" | "vendido" | "liberado";
  expira_en: string;
  creado_en: string;
  cerrado_en: string | null;
  motivo: string | null;
  venta_id: string | null;
  apartado_items: Item[];
};
type Producto = {
  id: string;
  codigo: string;
  nombre: string;
  precio_venta: number;
  es_grupal: boolean;
  disponible: number;
  reservado: number;
  estado: string;
  foto_principal: string | null;
  categoria_nombre: string | null;
  modelo_nombre: string | null;
};

type Pestana = "activos" | "vencidos" | "historial";

const fechaCorta = new Intl.DateTimeFormat("es-SV", { weekday: "short", day: "numeric", month: "short", timeZone: ZONA_HORARIA });
const cuando = (iso: string) => `${fechaCorta.format(new Date(iso))}, ${formatearHora(iso)}`;
const totalDe = (a: Apartado) => a.apartado_items.reduce((s, i) => s + Number(i.precio) * i.cantidad, 0);

export function Apartados() {
  const [apartados, setApartados] = useState<Apartado[] | null>(null);
  const [productos, setProductos] = useState<Map<string, Producto>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("activos");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cobrando, setCobrando] = useState<Apartado | null>(null);
  // Se fija al cargar (no en el prerender): hasta entonces no hay lista.
  const [ahora, setAhora] = useState<Date>(new Date(0));
  const tienda = useTienda();

  const cargar = useCallback(async () => {
    const supabase = supabaseNavegador();
    const desde = new Date(Date.now() - 60 * 86400000).toISOString();
    const { data, error } = await supabase
      .from("apartados")
      .select("id, numero, nombre, whatsapp, nota, estado, expira_en, creado_en, cerrado_en, motivo, venta_id, apartado_items(id, producto_id, codigo, nombre, precio, cantidad)")
      .or(`estado.in.(pendiente,confirmado),creado_en.gte.${desde}`)
      .order("creado_en", { ascending: false })
      .limit(300);
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      setError("No se pudieron cargar los apartados.");
      return;
    }
    const lista = data as unknown as Apartado[];
    const ids = [...new Set(lista.flatMap((a) => a.apartado_items.map((i) => i.producto_id)))];
    const prods = new Map<string, Producto>();
    if (ids.length) {
      const r = await supabase
        .from("v_productos")
        .select("id, codigo, nombre, precio_venta, es_grupal, disponible, reservado, estado, foto_principal, categoria_nombre, modelo_nombre")
        .in("id", ids);
      for (const p of (r.data ?? []) as unknown as Producto[]) prods.set(p.id, { ...p, precio_venta: Number(p.precio_venta) });
    }
    reportarExito();
    setError(null);
    setProductos(prods);
    setApartados(lista);
    setAhora(new Date());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial
    void cargar();
    const t = window.setInterval(() => void cargar(), 60_000);
    return () => window.clearInterval(t);
  }, [cargar]);
  useAlVolver(() => void cargar());

  const grupos = useMemo(() => {
    const g: Record<Pestana, Apartado[]> = { activos: [], vencidos: [], historial: [] };
    for (const a of apartados ?? []) {
      if (a.estado === "confirmado" || (a.estado === "pendiente" && new Date(a.expira_en) > ahora)) g.activos.push(a);
      else if (a.estado === "pendiente") g.vencidos.push(a);
      else g.historial.push(a);
    }
    g.activos.sort((a, b) => (a.estado === b.estado ? a.expira_en.localeCompare(b.expira_en) : a.estado === "pendiente" ? -1 : 1));
    return g;
  }, [apartados, ahora]);

  const miniaturas = useMiniaturas(grupos[pestana].flatMap((a) => a.apartado_items.map((i) => productos.get(i.producto_id)?.foto_principal ?? null)));

  async function accion(id: string, fn: () => PromiseLike<{ error: { message: string; code?: string } | null }>) {
    setOcupado(id);
    const { error } = await fn();
    setOcupado(null);
    if (error) {
      if (esErrorDeRed(error)) reportarFalloDeRed();
      window.alert(esErrorDeRed(error) ? "Sin conexión a internet." : error.message);
    }
    await cargar();
  }

  const confirmar = (a: Apartado) => accion(a.id, () => supabaseNavegador().rpc("confirmar_apartado", { p_id: a.id }));
  const liberar = (a: Apartado) => {
    if (!window.confirm(`¿Liberar el apartado #${a.numero} de ${a.nombre}?\n\nLas piezas vuelven a estar disponibles en la web.`)) return;
    void accion(a.id, () => supabaseNavegador().rpc("liberar_apartado", { p_id: a.id }));
  };
  async function liberarVencidos() {
    const lista = grupos.vencidos;
    if (!lista.length || !window.confirm(`¿Liberar los ${lista.length} apartados vencidos?`)) return;
    setOcupado("todos");
    for (const a of lista) await supabaseNavegador().rpc("liberar_apartado", { p_id: a.id, p_motivo: "Vencido" });
    setOcupado(null);
    await cargar();
  }

  // Para cobrar: el carrito usa el stock físico (lo apartado es de esta clienta).
  const carritoDe = (a: Apartado): Carrito =>
    a.apartado_items.map((i) => {
      const p = productos.get(i.producto_id);
      const vigente = a.estado === "confirmado" || new Date(a.expira_en) > new Date();
      return {
        cantidad: i.cantidad,
        producto: {
          id: i.producto_id,
          codigo: i.codigo,
          nombre: p?.nombre ?? i.nombre,
          precio_venta: p?.precio_venta ?? Number(i.precio),
          es_grupal: p?.es_grupal ?? false,
          disponible: (p?.disponible ?? 0) + (vigente ? i.cantidad : 0),
          estado: p?.estado === "archivado" ? "archivado" : "activo",
          foto_principal: p?.foto_principal ?? null,
          categoria_nombre: p?.categoria_nombre ?? null,
          modelo_nombre: p?.modelo_nombre ?? null,
        },
      };
    });

  const cobrar = useCallback(
    async (datos: DatosCobro): Promise<ResultadoCobro> => {
      if (!cobrando) return { ok: false, mensaje: "Sin apartado", sinConexion: false };
      const ventaId = sessionStorage.getItem(`gery:cobro-apartado:${cobrando.id}`) ?? crypto.randomUUID();
      sessionStorage.setItem(`gery:cobro-apartado:${cobrando.id}`, ventaId);
      const { data, error } = await supabaseNavegador().rpc("cobrar_apartado", {
        p_apartado_id: cobrando.id,
        p_total_esperado: datos.total,
        p_venta_id: ventaId,
        p_metodo_pago: datos.metodo,
        p_descuento_tipo: datos.descuento?.tipo,
        p_descuento_valor: datos.descuento?.valor ?? 0,
        p_nota: datos.nota.trim() || undefined,
        p_monto_recibido: datos.montoRecibido ?? undefined,
      });
      if (error) {
        if (esErrorDeRed(error)) reportarFalloDeRed();
        // En duda: se guarda el id, para que reintentar no cobre dos veces.
        if (quedoEnDuda(error)) return { ok: false, mensaje: "Sin conexión: no se sabe si la venta se guardó.", sinConexion: true };
        sessionStorage.removeItem(`gery:cobro-apartado:${cobrando.id}`);
        const precioCambio = error.code === PRECIO_CAMBIO;
        if (precioCambio) await cargar();
        return { ok: false, mensaje: error.message, sinConexion: false, precioCambio };
      }
      reportarExito();
      sessionStorage.removeItem(`gery:cobro-apartado:${cobrando.id}`);
      return { ok: true, venta: data as unknown as ResumenVenta };
    },
    [cobrando, cargar],
  );

  if (cobrando) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col p-4 sm:p-6">
        <Cobro
          carrito={carritoDe(cobrando)}
          tienda={tienda}
          canalFijo="web"
          textoTerminar="Listo"
          cobrar={cobrar}
          alCerrar={() => setCobrando(null)}
          alNuevaVenta={() => {
            setCobrando(null);
            void cargar();
          }}
        />
      </div>
    );
  }

  const lista = grupos[pestana];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/panel" aria-label="Volver al inicio" className="flex size-12 shrink-0 items-center justify-center rounded-xl active:bg-oro-claro">
            <ChevronLeft className="size-7" />
          </Link>
          <h1 className="font-marca text-3xl font-semibold text-cafe">Apartados de la web</h1>
        </div>
        <button type="button" onClick={() => void cargar()} className="flex min-h-12 items-center gap-2 rounded-full border border-borde px-4 text-lg">
          <RefreshCw className="size-5" /> Actualizar
        </button>
      </div>

      <div className="flex gap-2" role="tablist">
        {(
          [
            ["activos", "Activos"],
            ["vencidos", "Vencidos"],
            ["historial", "Historial"],
          ] as const
        ).map(([id, texto]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            onClick={() => setPestana(id)}
            className={`min-h-12 rounded-full border px-5 text-lg ${pestana === id ? "border-cafe bg-cafe text-white" : "border-borde bg-superficie"}`}
          >
            {texto}
            {id !== "historial" && apartados && ` (${grupos[id].length})`}
          </button>
        ))}
      </div>

      {pestana === "activos" && (
        <p className="text-tinta-suave">
          Las piezas apartadas no se pueden apartar de nuevo en la web. Un apartado <strong>pendiente</strong> se libera solo al vencer;
          al <strong>confirmarlo</strong> (ya hablaste con la clienta) ya no vence.
        </p>
      )}
      {pestana === "vencidos" && grupos.vencidos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-alerta-claro p-4 text-alerta">
          <span>Ya no reservan las piezas. Libéralos, o confírmalos si la clienta todavía viene.</span>
          <button type="button" disabled={ocupado !== null} onClick={() => void liberarVencidos()} className="min-h-12 rounded-full bg-alerta px-5 font-semibold text-white">
            Liberar todos
          </button>
        </div>
      )}

      {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}
      {!apartados && !error && (
        <p className="flex items-center gap-2 text-tinta-suave">
          <Loader2 className="size-5 animate-spin" /> Cargando…
        </p>
      )}
      {apartados && lista.length === 0 && (
        <p className="rounded-3xl border border-dashed border-borde p-10 text-center text-lg text-tinta-suave">
          {pestana === "activos" ? "No hay apartados activos." : pestana === "vencidos" ? "No hay apartados vencidos." : "Sin apartados en los últimos 60 días."}
        </p>
      )}

      <ul className="flex flex-col gap-4">
        {lista.map((a) => {
          const t = tiempoApartado(a.expira_en, ahora);
          const abierto = a.estado === "pendiente" || a.estado === "confirmado";
          return (
            <li key={a.id} className="flex flex-col gap-3 rounded-3xl border border-borde bg-superficie p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-marca text-2xl font-semibold text-cafe">
                    #{a.numero} · {a.nombre}
                  </p>
                  <p className="text-tinta-suave">Apartó el {cuando(a.creado_en)}</p>
                </div>
                <EstadoApartado a={a} tiempo={t} />
              </div>

              <ul className="flex flex-col gap-2">
                {a.apartado_items.map((i) => {
                  const p = productos.get(i.producto_id);
                  const foto = p?.foto_principal ? miniaturas.get(p.foto_principal) : undefined;
                  const cambio = p && p.precio_venta !== Number(i.precio);
                  return (
                    <li key={i.id} className="flex items-center gap-3">
                      {foto ? (
                        // eslint-disable-next-line @next/next/no-img-element -- URL firmada del bucket privado
                        <img src={foto} alt="" className="size-14 rounded-xl object-cover" />
                      ) : (
                        <span className="flex size-14 items-center justify-center rounded-xl bg-oro-claro text-oro">
                          <ShoppingBag className="size-6" />
                        </span>
                      )}
                      <span className="flex-1">
                        <span className="block text-lg">
                          {i.cantidad > 1 && `${i.cantidad} × `}
                          {i.nombre}
                        </span>
                        <span className="text-tinta-suave">
                          {i.codigo} · {formatearDolares(i.precio)}
                          {cambio && abierto && <span className="text-alerta"> · ahora cuesta {formatearDolares(p.precio_venta)}</span>}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-borde pt-3">
                <a
                  href={enlaceWhatsApp(a.whatsapp, `¡Hola, ${a.nombre}! Te escribimos de Gery Collection por tu apartado #${a.numero}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-lg text-exito underline-offset-4 hover:underline"
                >
                  <MessageCircle className="size-5" />
                  {a.whatsapp.replace(/^503(\d{4})(\d{4})$/, "$1-$2")}
                </a>
                <span className="text-xl font-semibold">Total {formatearDolares(totalDe(a))}</span>
              </div>
              {a.nota && <p className="rounded-2xl bg-fondo p-3">“{a.nota}”</p>}
              {a.motivo && <p className="text-tinta-suave">Motivo: {a.motivo}</p>}

              {abierto && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={ocupado !== null}
                    onClick={() => setCobrando(a)}
                    className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-oro-oscuro px-5 text-lg font-semibold text-white active:bg-cafe"
                  >
                    <Wallet className="size-6" /> Cobrar
                  </button>
                  {a.estado === "pendiente" && (
                    <button
                      type="button"
                      disabled={ocupado !== null}
                      onClick={() => void confirmar(a)}
                      className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-exito px-5 text-lg text-exito"
                    >
                      {ocupado === a.id ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-6" />} Confirmar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={ocupado !== null}
                    onClick={() => liberar(a)}
                    className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-borde px-5 text-lg text-tinta-suave"
                  >
                    <Unlock className="size-6" /> Liberar
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function EstadoApartado({ a, tiempo }: { a: Apartado; tiempo: { vencido: boolean; texto: string } }) {
  const [texto, clase] =
    a.estado === "vendido"
      ? ["Vendido", "bg-exito-claro text-exito"]
      : a.estado === "liberado"
        ? ["Liberado", "bg-borde text-tinta-suave"]
        : a.estado === "confirmado"
          ? ["Confirmado", "bg-exito-claro text-exito"]
          : tiempo.vencido
            ? [`Vencido · ${tiempo.texto.replace("venció ", "")}`, "bg-alerta-claro text-alerta"]
            : [`Pendiente · ${tiempo.texto}`, "bg-oro-claro text-cafe"];
  return (
    <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold ${clase}`}>
      {a.estado === "pendiente" && <Clock className="size-4" />}
      {texto}
    </span>
  );
}
