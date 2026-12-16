/** Dónde está la tienda y cuándo abre: textos, mapa y datos para Google. */
import type { Tienda } from "./catalogo";

export type Direccion = {
  referencia: string;
  centro: string;
  local: string;
  calle: string;
  ciudad: string;
  departamento: string;
  lat: number;
  lng: number;
};

/** dias: 1 = lunes … 7 = domingo. Horas "HH:MM" en 24 h. */
export type TramoHorario = { dias: number[]; abre: string; cierra: string };

const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const DIAS_SCHEMA = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "19:00" → "7 p. m." · "09:30" → "9:30 a. m." */
export function hora12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a. m." : "p. m."}`;
}

/** "Lunes a sábado" · "Domingo" · "Lunes, miércoles" */
function nombreDias(dias: number[]): string {
  const seguidos = dias.every((d, i) => i === 0 || d === dias[i - 1] + 1);
  const texto = dias.length > 2 && seguidos ? `${DIAS[dias[0] - 1]} a ${DIAS[dias.at(-1)! - 1]}` : dias.map((d) => DIAS[d - 1]).join(", ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function lineasHorario(horario: TramoHorario[]): { dias: string; horas: string }[] {
  return horario.map((t) => ({ dias: nombreDias(t.dias), horas: `${hora12(t.abre)} a ${hora12(t.cierra)}` }));
}

/** "Centro Comercial La Joya, local 13, a la par de ALOHA" */
export function lugar(d: Direccion): string {
  const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  return `${d.centro}, ${minuscula(d.local)}, ${minuscula(d.referencia)}`;
}

export function enlaceMapa(d: Direccion): string {
  return `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`;
}

/** Ficha del negocio para los buscadores (schema.org). Debe coincidir con el perfil de Google. */
export function datosNegocio(t: Tienda, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "JewelryStore",
    "@id": `${url}/#tienda`,
    name: t.nombre,
    slogan: t.lema,
    url,
    logo: `${url}/iconos/icono-512.png`,
    image: `${url}/iconos/icono-512.png`,
    telephone: `+${t.whatsapp}`,
    currenciesAccepted: "USD",
    paymentAccepted: "Efectivo, tarjeta, transferencia",
    address: {
      "@type": "PostalAddress",
      streetAddress: `${t.direccion.centro}, ${t.direccion.local}, ${t.direccion.calle}`,
      addressLocality: t.direccion.ciudad,
      addressRegion: t.direccion.departamento,
      addressCountry: "SV",
    },
    geo: { "@type": "GeoCoordinates", latitude: t.direccion.lat, longitude: t.direccion.lng },
    hasMap: enlaceMapa(t.direccion),
    openingHoursSpecification: t.horario.map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: h.dias.map((d) => DIAS_SCHEMA[d - 1]),
      opens: h.abre,
      closes: h.cierra,
    })),
    sameAs: [`https://instagram.com/${t.instagram}`],
  };
}
