import { formatearDolares } from "../formato";

/** Lo que devuelve `venta_resumen` / `registrar_venta` (los numéricos llegan como número o texto). */
export type ResumenVenta = {
  id: string;
  numero: number;
  folio: string;
  fecha: string;
  estado: "completada" | "anulada";
  canal: string;
  nota: string | null;
  subtotal: number | string;
  descuento_total: number | string;
  total: number | string;
  monto_recibido: number | string | null;
  cambio: number | string | null;
  items: {
    producto_id: string;
    codigo: string;
    nombre: string;
    cantidad: number;
    precio_unitario: number | string;
    total_linea: number | string;
  }[];
  pagos: { metodo: string; monto: number | string }[];
  repetida?: boolean;
  advertencias?: { tipo: "stock_insuficiente" | "producto_archivado"; codigo: string; stock?: number; vendido?: number }[];
};

export type DatosTienda = { nombre: string; instagram?: string | null; whatsapp?: string | null };

const METODOS: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  otro: "Otro",
};

export function nombreMetodo(metodo: string): string {
  return METODOS[metodo] ?? metodo;
}

function fechaHora(iso: string): string {
  return new Intl.DateTimeFormat("es-SV", {
    timeZone: "America/El_Salvador",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Texto del recibo para WhatsApp (con *negritas* de WhatsApp). */
export function textoRecibo(venta: ResumenVenta, tienda: DatosTienda): string {
  const lineas: string[] = [];
  lineas.push(`*${tienda.nombre}*`);
  lineas.push(`Recibo ${venta.folio} · ${fechaHora(venta.fecha)}`);
  if (venta.estado === "anulada") lineas.push("*VENTA ANULADA*");
  lineas.push("");
  for (const i of venta.items) {
    const cantidad = i.cantidad > 1 ? `${i.cantidad} × ${formatearDolares(i.precio_unitario)} ` : "";
    lineas.push(`• ${i.nombre} (${i.codigo})`);
    lineas.push(`   ${cantidad}${formatearDolares(Number(i.precio_unitario) * i.cantidad)}`);
  }
  lineas.push("");
  if (Number(venta.descuento_total) > 0) {
    lineas.push(`Subtotal: ${formatearDolares(venta.subtotal)}`);
    lineas.push(`Descuento: -${formatearDolares(venta.descuento_total)}`);
  }
  lineas.push(`*Total: ${formatearDolares(venta.total)}*`);
  const pago = venta.pagos[0];
  if (pago) lineas.push(`Pago: ${nombreMetodo(pago.metodo)}`);
  if (venta.monto_recibido !== null && Number(venta.cambio) > 0) {
    lineas.push(`Recibido: ${formatearDolares(venta.monto_recibido)} · Cambio: ${formatearDolares(venta.cambio)}`);
  }
  lineas.push("");
  lineas.push("¡Gracias por tu compra! 💛");
  if (tienda.instagram) lineas.push(`IG/FB: ${tienda.instagram}`);
  return lineas.join("\n");
}

/**
 * Enlace de WhatsApp con el recibo. Con número (8 dígitos de El Salvador o
 * con 503) abre ese chat; sin número, WhatsApp deja elegir el contacto.
 */
export function enlaceWhatsApp(texto: string, telefono?: string | null): string {
  const digitos = (telefono ?? "").replace(/\D/g, "");
  const numero = digitos.length === 8 ? `503${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

/** Valida un teléfono escrito por la dueña: 8 dígitos (SV) o con código de país. */
export function telefonoValido(telefono: string): boolean {
  const d = telefono.replace(/\D/g, "");
  return d.length === 8 || (d.length >= 10 && d.length <= 15);
}
