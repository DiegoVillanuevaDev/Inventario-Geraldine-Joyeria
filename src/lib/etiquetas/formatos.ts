/**
 * Formatos de etiqueta y reparto en páginas. Funciones puras (con tests).
 * Medidas en puntos PDF (72 por pulgada).
 */

export const PULGADA = 72;
export const MM = 72 / 25.4;

export type Hoja = {
  id: string;
  nombre: string;
  detalle: string;
  /** Tamaño de la página. */
  ancho: number;
  alto: number;
  columnas: number;
  filas: number;
  /** Tamaño de cada etiqueta. */
  etiquetaAncho: number;
  etiquetaAlto: number;
  /** Esquina superior izquierda de la primera etiqueta. */
  margenIzq: number;
  margenSup: number;
  /** Distancia entre el inicio de una etiqueta y la siguiente. */
  pasoX: number;
  pasoY: number;
};

const carta = { ancho: 8.5 * PULGADA, alto: 11 * PULGADA };

/** Hojas carta de stickers (medidas tipo Avery, las más fáciles de conseguir). */
export const HOJAS: Record<"carta30" | "carta80" | "carta10", Hoja> = {
  carta30: {
    id: "carta30",
    nombre: "Carta · 30 por hoja",
    detalle: "2⅝ × 1 pulg. (tipo Avery 5160). Una por pieza.",
    ...carta,
    columnas: 3,
    filas: 10,
    etiquetaAncho: 2.625 * PULGADA,
    etiquetaAlto: 1 * PULGADA,
    margenIzq: 0.1875 * PULGADA,
    margenSup: 0.5 * PULGADA,
    pasoX: 2.75 * PULGADA,
    pasoY: 1 * PULGADA,
  },
  carta80: {
    id: "carta80",
    nombre: "Carta · 80 por hoja (mini)",
    detalle: "1¾ × ½ pulg. (tipo Avery 5167). Para piezas pequeñas.",
    ...carta,
    columnas: 4,
    filas: 20,
    etiquetaAncho: 1.75 * PULGADA,
    etiquetaAlto: 0.5 * PULGADA,
    margenIzq: 0.3 * PULGADA,
    margenSup: 0.5 * PULGADA,
    pasoX: 2.05 * PULGADA,
    pasoY: 0.5 * PULGADA,
  },
  carta10: {
    id: "carta10",
    nombre: "Carta · 10 por hoja (stands)",
    detalle: "4 × 2 pulg. (tipo Avery 5163). Para exhibidores.",
    ...carta,
    columnas: 2,
    filas: 5,
    etiquetaAncho: 4 * PULGADA,
    etiquetaAlto: 2 * PULGADA,
    margenIzq: 0.15625 * PULGADA,
    margenSup: 0.5 * PULGADA,
    pasoX: 4.1875 * PULGADA,
    pasoY: 2 * PULGADA,
  },
};

/** Impresora térmica: una etiqueta por página del tamaño del rollo. */
export function hojaTermica(anchoMm: number, altoMm: number): Hoja {
  const ancho = anchoMm * MM;
  const alto = altoMm * MM;
  return {
    id: "termica",
    nombre: `Térmica ${anchoMm} × ${altoMm} mm`,
    detalle: "Una etiqueta por página, del tamaño del rollo.",
    ancho,
    alto,
    columnas: 1,
    filas: 1,
    etiquetaAncho: ancho,
    etiquetaAlto: alto,
    margenIzq: 0,
    margenSup: 0,
    pasoX: ancho,
    pasoY: alto,
  };
}

export type Formato = "carta30" | "carta80" | "termica";

export type ItemEtiqueta = {
  codigo: string;
  nombre: string;
  precio: number;
  es_grupal: boolean;
  /** Cuántas etiquetas de este producto. */
  cantidad: number;
};

export type Ubicada = {
  item: ItemEtiqueta;
  /** Rectángulo en coordenadas PDF (origen abajo a la izquierda). */
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** Diseño: pieza (normal o mini) o stand. */
  diseno: "pieza" | "mini" | "stand";
};

export type Pagina = { hoja: Hoja; etiquetas: Ubicada[] };

export type OpcionesPlan = {
  formato: Formato;
  /** Para hojas usadas: cuántas etiquetas saltar en la primera hoja de piezas. */
  saltar?: number;
  /** Lo mismo para la primera hoja de stands (10 por hoja). */
  saltarStands?: number;
  termica?: { anchoMm: number; altoMm: number };
};

/**
 * Reparte las etiquetas en páginas. En carta, las de stand van en su propia
 * hoja grande (10 por hoja) después de las de pieza; en térmica todas usan el
 * rollo y el diseño de stand solo si la etiqueta es suficientemente grande.
 */
export function planificar(items: ItemEtiqueta[], opciones: OpcionesPlan): Pagina[] {
  const piezas = expandir(items.filter((i) => !i.es_grupal || opciones.formato === "termica"));
  const stands = opciones.formato === "termica" ? [] : expandir(items.filter((i) => i.es_grupal));

  if (opciones.formato === "termica") {
    const hoja = hojaTermica(opciones.termica?.anchoMm ?? 50, opciones.termica?.altoMm ?? 30);
    const grande = hoja.etiquetaAlto >= 1.4 * PULGADA && hoja.etiquetaAncho >= 2.4 * PULGADA;
    return piezas.map((item) => ({
      hoja,
      etiquetas: [{ item, ...rect(hoja, 0), diseno: item.es_grupal && grande ? "stand" : disenoPieza(hoja) }],
    }));
  }

  const hojaPiezas = HOJAS[opciones.formato];
  const usadas = (n: number | undefined, hoja: Hoja) => Math.max(0, Math.min(n ?? 0, hoja.columnas * hoja.filas - 1));
  return [
    ...repartir(piezas, hojaPiezas, usadas(opciones.saltar, hojaPiezas), disenoPieza(hojaPiezas)),
    ...repartir(stands, HOJAS.carta10, usadas(opciones.saltarStands, HOJAS.carta10), "stand"),
  ];
}

function disenoPieza(hoja: Hoja): "pieza" | "mini" {
  return hoja.etiquetaAlto < 0.75 * PULGADA ? "mini" : "pieza";
}

function expandir(items: ItemEtiqueta[]): ItemEtiqueta[] {
  return items.flatMap((i) => Array.from({ length: Math.max(0, Math.floor(i.cantidad)) }, () => i));
}

function rect(hoja: Hoja, posicion: number) {
  const columna = posicion % hoja.columnas;
  const fila = Math.floor(posicion / hoja.columnas);
  const x = hoja.margenIzq + columna * hoja.pasoX;
  const yArriba = hoja.margenSup + fila * hoja.pasoY;
  return { x, y: hoja.alto - yArriba - hoja.etiquetaAlto, ancho: hoja.etiquetaAncho, alto: hoja.etiquetaAlto };
}

function repartir(items: ItemEtiqueta[], hoja: Hoja, saltar: number, diseno: Ubicada["diseno"]): Pagina[] {
  const porHoja = hoja.columnas * hoja.filas;
  const paginas: Pagina[] = [];
  let posicion = saltar;
  for (const item of items) {
    if (paginas.length === 0 || posicion >= porHoja) {
      if (paginas.length > 0) posicion = 0;
      paginas.push({ hoja, etiquetas: [] });
    }
    paginas[paginas.length - 1].etiquetas.push({ item, ...rect(hoja, posicion), diseno });
    posicion++;
  }
  return paginas;
}

/** Medidas que acepta la impresora térmica, en mm. */
export const LIMITES_TERMICA = { ancho: { min: 20, max: 120 }, alto: { min: 10, max: 120 } };

/** Lo que se escribió, dentro de los límites; si no es un número, la medida que había. */
export function medidaTermica(texto: string, { min, max }: { min: number; max: number }, anterior: number): number {
  const n = parseInt(texto, 10);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : anterior;
}

/** Resumen para mostrar antes de imprimir. */
export function contar(paginas: Pagina[]): { etiquetas: number; hojas: number; stands: number } {
  const etiquetas = paginas.reduce((s, p) => s + p.etiquetas.length, 0);
  const stands = paginas.reduce((s, p) => s + p.etiquetas.filter((e) => e.diseno === "stand").length, 0);
  return { etiquetas, hojas: paginas.length, stands };
}
