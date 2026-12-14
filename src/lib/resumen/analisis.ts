/**
 * Resumen del negocio: tipos de lo que devuelve `resumen_negocio()` y los
 * consejos que se arman a partir de esos números. Funciones puras (con tests).
 */
import { formatearDolares } from "../formato";

type Num = number | string;

export type Totales = {
  desde: string;
  hasta: string;
  ventas: number;
  monto: Num;
  descuentos: Num;
  ticket_promedio: Num;
  piezas: number;
  costo: Num;
  ganancia: Num;
  monto_sin_costo: Num;
  anuladas: number;
};

export type ProductoResumen = {
  id: string;
  codigo: string;
  nombre: string;
  foto_principal: string | null;
};

export type ResumenNegocio = {
  periodo: {
    desde: string;
    hasta: string;
    corte: string;
    hoy: string;
    dias: number;
    dias_periodo: number;
    ventana_dias: number;
    dias_dormido: number;
  };
  totales: Totales;
  anterior: Totales;
  por_dia: { dia: string; monto: Num; ventas: number }[];
  por_dia_semana: { dia: number; monto: Num; ventas: number }[];
  por_hora: { hora: number; ventas: number; monto: Num }[];
  por_categoria: { prefijo: string; nombre: string; monto: Num; piezas: number; ganancia: Num }[];
  por_metodo: { metodo: string; monto: Num; ventas: number }[];
  top_productos: (ProductoResumen & { piezas: number; monto: Num; ganancia: Num | null; disponible: number; es_grupal: boolean; estado: string })[];
  top_ganancia: (ProductoResumen & { piezas: number; ganancia: Num })[];
  meses: { mes: string; monto: Num; ventas: number }[];
  reponer: (ProductoResumen & {
    disponible: number;
    stock_minimo: number;
    es_grupal: boolean;
    costo_unitario: Num | null;
    piezas_ventana: number;
    ultima_venta: string | null;
    cobertura_dias: number;
    sugerido: number;
  })[];
  estancados: {
    total: number;
    piezas: number;
    valor_costo: Num;
    valor_venta: Num;
    productos: (ProductoResumen & {
      stock_fisico: number;
      precio_venta: Num;
      costo_unitario: Num | null;
      valor_costo: Num;
      valor_venta: Num;
      ultima_venta: string | null;
      dias_sin_venta: number;
    })[];
  };
  inventario: {
    piezas: number;
    valor_costo: Num;
    valor_venta: Num;
    productos: number;
    agotados: number;
    stock_bajo: number;
    sin_foto: number;
    sin_costo: number;
    en_web: number;
  };
  meta: number | null;
};

const n = (v: Num | null | undefined) => Number(v ?? 0);

// ------------------------------------------------------------------ fechas

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
/** "Los lunes", "los sábados"… */
export const DIAS_PLURAL = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];
export const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** "2026-12-14" → "2026-12-01" */
export function inicioMes(dia: string): string {
  return `${dia.slice(0, 7)}-01`;
}

/** Último día del mes de `dia`. */
export function finMes(dia: string): string {
  const [a, m] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${dia.slice(0, 7)}-${String(ultimo).padStart(2, "0")}`;
}

/** Primer día del mes que está `meses` meses antes/después. */
export function sumarMeses(dia: string, meses: number): string {
  const [a, m] = dia.split("-").map(Number);
  const fecha = new Date(Date.UTC(a, m - 1 + meses, 1));
  return fecha.toISOString().slice(0, 10);
}

/** "2026-12-01" → "Diciembre 2026" */
export function nombreMes(dia: string, conAnio = true): string {
  const [a, m] = dia.split("-").map(Number);
  const nombre = MESES[m - 1];
  return `${nombre[0].toUpperCase()}${nombre.slice(1)}${conAnio ? ` ${a}` : ""}`;
}

/** "2026-12-01" → "dic" */
export function mesCorto(dia: string): string {
  return MESES[Number(dia.slice(5, 7)) - 1].slice(0, 3);
}

/** 15 → "3 p. m." */
export function nombreHora(h: number): string {
  const sufijo = h < 12 ? "a. m." : "p. m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${sufijo}`;
}

// --------------------------------------------------------------- variación

/** Cambio porcentual redondeado, o null si no hay base para comparar. */
export function variacion(actual: Num, anterior: Num): number | null {
  const a = n(actual);
  const b = n(anterior);
  if (b <= 0) return null;
  return Math.round(((a - b) / b) * 100);
}

/** A este ritmo, cuánto se venderá en el período completo. Null si ya terminó. */
export function proyeccion(r: ResumenNegocio): number | null {
  const { dias, dias_periodo } = r.periodo;
  if (dias >= dias_periodo || dias < 3) return null;
  return Math.round((n(r.totales.monto) / dias) * dias_periodo);
}

export function margen(r: Pick<Totales, "monto" | "ganancia" | "monto_sin_costo">): number | null {
  const conCosto = n(r.monto) - n(r.monto_sin_costo);
  if (conCosto <= 0) return null;
  return Math.round((n(r.ganancia) / conCosto) * 100);
}

// ----------------------------------------------------------------- consejos

export type Consejo = {
  id: string;
  tipo: "atencion" | "bien" | "idea";
  titulo: string;
  detalle: string;
};

const lista = (nombres: string[]) =>
  nombres.length <= 1 ? (nombres[0] ?? "") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;

/** Mínimo de ventas para sacar conclusiones de días u horas. */
const MIN_VENTAS_PATRON = 10;

/**
 * Consejos concretos para el período: primero lo que pide atención, luego lo
 * que va bien y al final ideas. Solo se dice algo cuando los datos alcanzan.
 */
export function consejos(r: ResumenNegocio): Consejo[] {
  const salida: Consejo[] = [];
  const t = r.totales;
  const ventas = t.ventas;
  const monto = n(t.monto);
  const quedan = r.periodo.dias_periodo - r.periodo.dias;

  if (ventas === 0) {
    salida.push({
      id: "sin-ventas",
      tipo: "atencion",
      titulo: "Todavía no hay ventas en este período",
      detalle: "Cuando registres ventas aquí vas a ver qué se mueve, qué no y qué reponer.",
    });
  }

  // Reponer
  if (r.reponer.length > 0) {
    const urgentes = r.reponer.filter((p) => p.cobertura_dias <= 7);
    const inversion = r.reponer.reduce((s, p) => s + p.sugerido * n(p.costo_unitario), 0);
    salida.push({
      id: "reponer",
      tipo: "atencion",
      titulo:
        urgentes.length > 0
          ? `${urgentes.length} ${urgentes.length === 1 ? "producto se acaba" : "productos se acaban"} esta semana`
          : `${r.reponer.length} ${r.reponer.length === 1 ? "producto necesita" : "productos necesitan"} reposición pronto`,
      detalle: `Pide ${lista((urgentes.length ? urgentes : r.reponer).slice(0, 3).map((p) => p.nombre))}${
        inversion > 0 ? `. Reponer toda la lista cuesta unos ${formatearDolares(inversion)}.` : "."
      }`,
    });
  }

  // Meta
  if (r.meta && r.meta > 0) {
    const falta = r.meta - monto;
    if (falta <= 0) {
      salida.push({ id: "meta", tipo: "bien", titulo: "¡Meta cumplida!", detalle: `Llevas ${formatearDolares(monto)} de ${formatearDolares(r.meta)}.` });
    } else if (quedan > 0) {
      salida.push({
        id: "meta",
        tipo: "atencion",
        titulo: `Faltan ${formatearDolares(falta)} para la meta`,
        detalle: `Son unos ${formatearDolares(falta / quedan)} por día en los ${quedan} días que quedan.`,
      });
    }
  }

  // Comparación con el mes anterior (mismos días)
  const cambio = variacion(monto, r.anterior.monto);
  if (cambio !== null && cambio <= -15) {
    salida.push({
      id: "baja",
      tipo: "atencion",
      titulo: `Vas ${Math.abs(cambio)}% abajo del mes pasado`,
      detalle: "Publica en historias lo más vendido y los productos estancados, y avisa por WhatsApp a tus clientas frecuentes.",
    });
  } else if (cambio !== null && cambio >= 10) {
    salida.push({
      id: "sube",
      tipo: "bien",
      titulo: `Vas ${cambio}% arriba del mes pasado`,
      detalle: "Mira qué se está vendiendo más y que no te falte stock de eso.",
    });
  }

  // Estancados
  if (r.estancados.total > 0) {
    salida.push({
      id: "estancados",
      tipo: "atencion",
      titulo: `${formatearDolares(r.estancados.valor_costo)} quietos en ${r.estancados.total} ${r.estancados.total === 1 ? "producto" : "productos"}`,
      detalle: `No se venden hace más de ${r.periodo.dias_dormido} días. Ponlos al frente de la vitrina, arma combos o dales un descuento del 10–20% para recuperar ese dinero.`,
    });
  }

  // Categoría estrella
  const categorias = r.por_categoria;
  if (ventas >= MIN_VENTAS_PATRON && categorias.length > 1 && monto > 0) {
    const estrella = categorias[0];
    const parte = Math.round((n(estrella.monto) / monto) * 100);
    if (parte >= 35) {
      salida.push({
        id: "categoria",
        tipo: "bien",
        titulo: `${estrella.nombre}: ${parte}% de lo vendido`,
        detalle: `Es lo que más se mueve. Trae más variedad de ${estrella.nombre.toLowerCase()} y tenlos siempre a la vista.`,
      });
    }
  }

  // Lo que más deja
  const mejor = r.top_ganancia[0];
  if (mejor && n(mejor.ganancia) > 0) {
    salida.push({
      id: "ganancia",
      tipo: "bien",
      titulo: `${mejor.nombre} es lo que más ganancia te dejó`,
      detalle: `${formatearDolares(mejor.ganancia)} de ganancia con ${mejor.piezas} ${mejor.piezas === 1 ? "pieza" : "piezas"}. Vale la pena destacarlo.`,
    });
  }

  // Mejor día y hora
  if (ventas >= MIN_VENTAS_PATRON) {
    const dias = [...r.por_dia_semana].sort((a, b) => n(b.monto) - n(a.monto));
    const top = dias[0];
    if (top && n(top.monto) > 0) {
      const parte = Math.round((n(top.monto) / monto) * 100);
      if (parte >= 20) {
        salida.push({
          id: "dia",
          tipo: "idea",
          titulo: `Los ${DIAS_PLURAL[top.dia - 1]} vendes más (${parte}%)`,
          detalle: "Ese día ten la vitrina llena y publica el día anterior para que lleguen.",
        });
      }
    }
    const horas = r.por_hora;
    const totalHoras = horas.reduce((s, h) => s + h.ventas, 0);
    if (totalHoras >= MIN_VENTAS_PATRON) {
      // Ventana de 2 horas seguidas con más ventas.
      let mejorInicio = horas[0]?.hora ?? 0;
      let mejorSuma = -1;
      for (const h of horas) {
        const suma = h.ventas + (horas.find((x) => x.hora === h.hora + 1)?.ventas ?? 0);
        if (suma > mejorSuma) {
          mejorSuma = suma;
          mejorInicio = h.hora;
        }
      }
      salida.push({
        id: "hora",
        tipo: "idea",
        titulo: `Hora pico: ${nombreHora(mejorInicio)} a ${nombreHora(mejorInicio + 2)}`,
        detalle: `Ahí se hace el ${Math.round((mejorSuma / totalHoras) * 100)}% de las ventas. Evita hacer inventario o salir a esa hora.`,
      });
    }
  }

  // Ticket: casi siempre 1 pieza
  if (ventas >= MIN_VENTAS_PATRON && t.piezas / ventas < 1.4) {
    salida.push({
      id: "ticket",
      tipo: "idea",
      titulo: `Casi todas llevan 1 pieza (ticket de ${formatearDolares(t.ticket_promedio)})`,
      detalle: "Ofrece el complemento al cobrar: aretes que combinen con el collar, o un set con precio especial.",
    });
  }

  // Descuentos altos
  const bruto = monto + n(t.descuentos);
  if (bruto > 0 && n(t.descuentos) / bruto >= 0.1) {
    salida.push({
      id: "descuentos",
      tipo: "idea",
      titulo: `Diste ${formatearDolares(t.descuentos)} en descuentos`,
      detalle: `Es el ${Math.round((n(t.descuentos) / bruto) * 100)}% de lo que se hubiera cobrado. Úsalos sobre todo en lo estancado.`,
    });
  }

  // Datos que faltan
  if (r.inventario.sin_foto > 0) {
    salida.push({
      id: "fotos",
      tipo: "idea",
      titulo: `${r.inventario.sin_foto} ${r.inventario.sin_foto === 1 ? "producto no tiene" : "productos no tienen"} foto`,
      detalle: "Sin foto no aparecen en la web ni es fácil reconocerlos. Tómales foto desde Productos → Sin foto.",
    });
  }
  if (n(t.monto_sin_costo) > 0) {
    salida.push({
      id: "sin-costo",
      tipo: "idea",
      titulo: "Hay ventas de productos sin costo",
      detalle: `${formatearDolares(t.monto_sin_costo)} vendidos no cuentan en la ganancia. Anota el costo en esos productos para verla completa.`,
    });
  }

  const orden = { atencion: 0, bien: 1, idea: 2 } as const;
  return salida.sort((a, b) => orden[a.tipo] - orden[b.tipo]);
}

/** Texto para mandar el resumen por WhatsApp. */
export function textoResumen(r: ResumenNegocio, titulo: string, tienda: string): string {
  const t = r.totales;
  const cambio = variacion(t.monto, r.anterior.monto);
  const lineas = [
    `*${tienda} · Resumen ${titulo}*`,
    "",
    `Vendido: *${formatearDolares(t.monto)}*${cambio !== null ? ` (${cambio >= 0 ? "+" : ""}${cambio}% vs mes pasado)` : ""}`,
    `Ventas: ${t.ventas} · Piezas: ${t.piezas}`,
    `Ganancia estimada: ${formatearDolares(t.ganancia)}`,
  ];
  if (r.top_productos.length) {
    lineas.push("", "*Lo más vendido*");
    r.top_productos.slice(0, 5).forEach((p, i) => lineas.push(`${i + 1}. ${p.nombre} (${p.codigo}) · ${p.piezas}`));
  }
  if (r.reponer.length) {
    lineas.push("", "*Toca reponer*");
    r.reponer.slice(0, 5).forEach((p) => lineas.push(`• ${p.nombre} (${p.codigo}): quedan ${Math.max(p.disponible, 0)}, pedir ${p.sugerido}`));
  }
  if (r.estancados.total) {
    lineas.push("", `*Estancados:* ${r.estancados.total} productos, ${formatearDolares(r.estancados.valor_costo)} a costo`);
  }
  return lineas.join("\n");
}
