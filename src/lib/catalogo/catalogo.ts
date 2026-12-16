/**
 * Catálogo público: agrupar variantes por Modelo, filtros, bolsa de apartado
 * y enlaces de WhatsApp. Funciones puras (con tests).
 */

import type { Direccion, TramoHorario } from "./tienda";

/** Con qué nombre se guardan en la web los datos del catálogo (cacheTag). */
export const ETIQUETA_CATALOGO = "catalogo";

export type ProductoCatalogo = {
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria: string;
  categoria_nombre: string;
  modelo: string | null;
  modelo_slug: string | null;
  color: string | null;
  precio: number;
  tipo_piedra: string;
  piedra_nombre: string | null;
  hecha_a_mano: boolean;
  material: string | null;
  es_grupal: boolean;
  disponible: number;
  fotos: string[];
  ingreso: string;
};

export type Variante = { codigo: string; color: string | null; precio: number; disponible: number; foto: string | null };

export type FichaCatalogo = Omit<ProductoCatalogo, "ingreso" | "fotos"> & { fotos: string[]; variantes: Variante[] };

export type Tienda = {
  nombre: string;
  lema: string;
  whatsapp: string;
  instagram: string;
  direccion: Direccion;
  horario: TramoHorario[];
  horas_apartado: number;
  categorias: { prefijo: string; nombre: string }[];
};

/** Un producto o un modelo con sus variantes: una tarjeta del catálogo. */
export type Tarjeta = {
  clave: string;
  nombre: string;
  /** Código que abre la tarjeta (la primera variante). */
  codigo: string;
  categoria: string;
  precioMin: number;
  precioMax: number;
  foto: string;
  variantes: ProductoCatalogo[];
  nuevo: boolean;
  pocas: boolean;
};

const DIAS_NUEVO = 21;

export function agrupar(productos: ProductoCatalogo[], hoy: string): Tarjeta[] {
  const grupos = new Map<string, ProductoCatalogo[]>();
  for (const p of productos) {
    const clave = p.modelo_slug ? `m:${p.modelo_slug}` : `p:${p.codigo}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), p]);
  }
  const limiteNuevo = sumarDias(hoy, -DIAS_NUEVO);
  return [...grupos.entries()].map(([clave, vs]) => {
    const variantes = [...vs].sort((a, b) => a.codigo.localeCompare(b.codigo));
    const precios = variantes.map((v) => v.precio);
    return {
      clave,
      nombre: variantes.length > 1 && variantes[0].modelo ? variantes[0].modelo : variantes[0].nombre,
      codigo: variantes[0].codigo,
      categoria: variantes[0].categoria,
      precioMin: Math.min(...precios),
      precioMax: Math.max(...precios),
      foto: variantes[0].fotos[0],
      variantes,
      nuevo: variantes.some((v) => v.ingreso >= limiteNuevo),
      pocas: variantes.reduce((s, v) => s + v.disponible, 0) <= 2,
    };
  });
}

function sumarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

// -----------------------------------------------------------------------------
// Filtros
// -----------------------------------------------------------------------------

export const RANGOS_PRECIO = [
  { id: "hasta10", nombre: "Menos de $10", min: 0, max: 9.99 },
  { id: "10a15", nombre: "$10 a $14.99", min: 10, max: 14.99 },
  { id: "15a20", nombre: "$15 a $19.99", min: 15, max: 19.99 },
  { id: "20mas", nombre: "$20 o más", min: 20, max: Infinity },
] as const;

export type Orden = "nuevo" | "precio_asc" | "precio_desc";

export type Filtros = {
  categoria: string | null;
  precio: (typeof RANGOS_PRECIO)[number]["id"] | null;
  piedra: "natural" | "circonia" | null;
  hechaAMano: boolean;
  q: string;
  orden: Orden;
};

export const FILTROS_VACIOS: Filtros = { categoria: null, precio: null, piedra: null, hechaAMano: false, q: "", orden: "nuevo" };

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Una tarjeta pasa si alguna de sus variantes cumple todos los filtros. Enseña
 * la foto, el precio y el enlace de las que cumplen: al filtrar "menos de $10"
 * no se abre la variante de $18.
 */
export function filtrar(tarjetas: Tarjeta[], f: Filtros): Tarjeta[] {
  const rango = RANGOS_PRECIO.find((r) => r.id === f.precio);
  const palabras = sinAcentos(f.q.trim()).split(/\s+/).filter(Boolean);
  const pasa = (v: ProductoCatalogo) =>
    (!f.categoria || v.categoria === f.categoria) &&
    (!rango || (v.precio >= rango.min && v.precio <= rango.max)) &&
    (!f.piedra || v.tipo_piedra === f.piedra) &&
    (!f.hechaAMano || v.hecha_a_mano) &&
    (!palabras.length ||
      palabras.every((w) => sinAcentos(`${v.codigo} ${v.nombre} ${v.modelo ?? ""} ${v.categoria_nombre} ${v.piedra_nombre ?? ""} ${v.material ?? ""}`).includes(w)));

  const resultado = tarjetas.flatMap((t) => {
    const cumplen = t.variantes.filter(pasa);
    if (cumplen.length === 0) return [];
    if (cumplen.length === t.variantes.length) return [t];
    const precios = cumplen.map((v) => v.precio);
    return [
      {
        ...t,
        nombre: cumplen.length === 1 ? cumplen[0].nombre : t.nombre,
        codigo: cumplen[0].codigo,
        foto: cumplen[0].fotos[0],
        precioMin: Math.min(...precios),
        precioMax: Math.max(...precios),
      },
    ];
  });
  const orden = [...resultado];
  if (f.orden === "precio_asc") orden.sort((a, b) => a.precioMin - b.precioMin || a.nombre.localeCompare(b.nombre));
  else if (f.orden === "precio_desc") orden.sort((a, b) => b.precioMax - a.precioMax || a.nombre.localeCompare(b.nombre));
  else {
    const ingreso = (t: Tarjeta) => t.variantes.reduce((m, v) => (v.ingreso > m ? v.ingreso : m), "");
    orden.sort((a, b) => ingreso(b).localeCompare(ingreso(a)) || a.nombre.localeCompare(b.nombre));
  }
  return orden;
}

/** Filtros ↔ URL (?cat=ANI&precio=10a15&piedra=natural&mano=1&q=…&orden=…). */
export function filtrosDeUrl(p: URLSearchParams): Filtros {
  const precio = RANGOS_PRECIO.find((r) => r.id === p.get("precio"))?.id ?? null;
  const piedra = p.get("piedra");
  const orden = p.get("orden");
  return {
    categoria: /^[A-Z]{3}$/.test(p.get("cat") ?? "") ? p.get("cat") : null,
    precio,
    piedra: piedra === "natural" || piedra === "circonia" ? piedra : null,
    hechaAMano: p.get("mano") === "1",
    q: (p.get("q") ?? "").slice(0, 60),
    orden: orden === "precio_asc" || orden === "precio_desc" ? orden : "nuevo",
  };
}

export function filtrosAUrl(f: Filtros): string {
  const p = new URLSearchParams();
  if (f.categoria) p.set("cat", f.categoria);
  if (f.precio) p.set("precio", f.precio);
  if (f.piedra) p.set("piedra", f.piedra);
  if (f.hechaAMano) p.set("mano", "1");
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.orden !== "nuevo") p.set("orden", f.orden);
  const s = p.toString();
  return s ? `?${s}` : "";
}

// -----------------------------------------------------------------------------
// Bolsa de apartado (en el navegador de la clienta)
// -----------------------------------------------------------------------------

export const MAX_PIEZAS_APARTADO = 3;

export type ItemBolsa = { codigo: string; nombre: string; precio: number; foto: string | null; cantidad: number; disponible: number };

/** Pone al día precio, nombre y disponible de lo que ya estaba elegido. */
export function actualizarBolsa(bolsa: ItemBolsa[], actuales: Pick<ItemBolsa, "codigo" | "nombre" | "precio" | "disponible">[]): ItemBolsa[] {
  const porCodigo = new Map(actuales.map((a) => [a.codigo, a]));
  return bolsa.map((i) => {
    const a = porCodigo.get(i.codigo);
    return a ? { ...i, nombre: a.nombre, precio: a.precio, disponible: a.disponible } : i;
  });
}

export const piezasEnBolsa = (bolsa: ItemBolsa[]) => bolsa.reduce((s, i) => s + i.cantidad, 0);

/** Agrega (o suma) respetando lo disponible y el máximo de 3 piezas. */
export function agregarABolsa(bolsa: ItemBolsa[], item: ItemBolsa): { bolsa: ItemBolsa[]; agregado: boolean; motivo?: string } {
  const actual = bolsa.find((i) => i.codigo === item.codigo);
  const cantidad = (actual?.cantidad ?? 0) + item.cantidad;
  if (piezasEnBolsa(bolsa) + item.cantidad > MAX_PIEZAS_APARTADO) {
    return { bolsa, agregado: false, motivo: `Puedes apartar hasta ${MAX_PIEZAS_APARTADO} piezas.` };
  }
  if (cantidad > item.disponible) {
    return { bolsa, agregado: false, motivo: item.disponible === 1 ? "Solo queda 1." : `Solo quedan ${item.disponible}.` };
  }
  const nueva = actual ? bolsa.map((i) => (i.codigo === item.codigo ? { ...item, cantidad } : i)) : [...bolsa, item];
  return { bolsa: nueva, agregado: true };
}

// -----------------------------------------------------------------------------
// WhatsApp y fotos
// -----------------------------------------------------------------------------

const dolares = (n: number) => `$${n.toFixed(2)}`;

export function enlaceWhatsApp(numero: string, texto: string): string {
  return `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

export function mensajePedido(p: { codigo: string; nombre: string; precio: number }, url: string): string {
  return `¡Hola, Geraldine! Me interesa esta pieza:\n\n${p.nombre}\nCódigo: ${p.codigo}\nPrecio: ${dolares(p.precio)}\n\n${url}`;
}

export function mensajeApartado(numero: number, nombre: string, items: { codigo: string; nombre: string; precio: number; cantidad: number }[], vence: string): string {
  const lineas = items.map((i) => `• ${i.cantidad > 1 ? `${i.cantidad} × ` : ""}${i.nombre} (${i.codigo}) ${dolares(i.precio * i.cantidad)}`);
  const total = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  return `¡Hola! Soy ${nombre}. Aparté en la web (apartado #${numero}):\n\n${lineas.join("\n")}\n\nTotal: ${dolares(total)}\nPaso a recogerlo antes del ${vence}`;
}

/** URL pública de una foto del bucket "catalogo". */
export function urlFoto(base: string, ruta: string): string {
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/catalogo/${ruta.split("/").map(encodeURIComponent).join("/")}`;
}

/** "ARE-001" válido para /p/… (también acepta minúsculas). */
export const codigoValido = (c: string) => /^[A-Za-z]{3}-\d{3,4}(-[A-Za-z]{2,3})?$/.test(c);

// -----------------------------------------------------------------------------
// Panel: tiempo de un apartado
// -----------------------------------------------------------------------------

/** "quedan 5 h" · "quedan 40 min" · "venció hace 2 h" (para la lista del panel). */
export function tiempoApartado(expira: string, ahora: Date = new Date()): { vencido: boolean; texto: string } {
  const min = Math.round((new Date(expira).getTime() - ahora.getTime()) / 60000);
  const lapso = (m: number) => (m < 60 ? `${Math.max(m, 1)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} días`);
  return min > 0 ? { vencido: false, texto: `quedan ${lapso(min)}` } : { vencido: true, texto: `venció hace ${lapso(-min)}` };
}
