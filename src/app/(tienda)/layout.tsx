import Link from "next/link";
import { Clock, MapPin, MessageCircle } from "lucide-react";
import { Logo, LogoEncabezado } from "@/components/logo";
import { obtenerTienda } from "@/lib/catalogo/datos";
import { enlaceWhatsApp } from "@/lib/catalogo/catalogo";
import { enlaceMapa, lineasHorario, lugar } from "@/lib/catalogo/tienda";
import { BotonBolsa, ProveedorBolsa } from "./bolsa";

export default async function LayoutTienda({ children }: { children: React.ReactNode }) {
  const tienda = await obtenerTienda();
  const telefono = tienda.whatsapp.replace(/^503(\d{4})(\d{4})$/, "$1-$2");
  const { direccion } = tienda;
  const horario = lineasHorario(tienda.horario);
  return (
    <ProveedorBolsa
      whatsapp={tienda.whatsapp}
      horas={tienda.horas_apartado}
      tienda={{
        lugar: lugar(direccion),
        horario: horario.map((h) => `${h.dias}: ${h.horas}`),
        mapa: enlaceMapa(direccion),
      }}
    >
      <header className="sticky top-0 z-40 border-b border-borde bg-fondo/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex min-h-11 items-center">
            <LogoEncabezado />
          </Link>
          <BotonBolsa />
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="mt-12 border-t border-borde bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Logo className="h-auto w-56" />
            <p className="mt-3 text-tinta-suave">{tienda.lema}</p>
            <p className="mt-3 max-w-sm text-sm text-tinta-suave">
              Aparta en línea y recoge en la tienda: te guardamos tu pieza {tienda.horas_apartado} horas. Pagas con efectivo, tarjeta o transferencia.
            </p>
          </div>
          <address className="flex max-w-sm flex-col gap-3 not-italic">
            <p className="flex gap-2">
              <MapPin className="mt-0.5 size-5 shrink-0 text-oro-oscuro" aria-hidden />
              <span>
                <span className="font-medium">{lugar(direccion)}</span>
                <br />
                {direccion.calle}, {direccion.ciudad}, {direccion.departamento}
                <br />
                <a href={enlaceMapa(direccion)} target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-medium text-cafe underline underline-offset-4">
                  Cómo llegar
                </a>
              </span>
            </p>
            <div className="flex gap-2">
              <Clock className="mt-0.5 size-5 shrink-0 text-oro-oscuro" aria-hidden />
              <ul>
                {horario.map((h) => (
                  <li key={h.dias}>
                    {h.dias}: {h.horas}
                  </li>
                ))}
              </ul>
            </div>
          </address>
          <div className="flex flex-col gap-3">
            <a
              href={enlaceWhatsApp(tienda.whatsapp, "¡Hola, Geraldine!")}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-cafe hover:underline"
            >
              <MessageCircle className="size-5" aria-hidden />
              WhatsApp {telefono}
            </a>
            <a
              href={`https://instagram.com/${tienda.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-cafe hover:underline"
            >
              <IconoInstagram />@{tienda.instagram}
            </a>
          </div>
        </div>
      </footer>
    </ProveedorBolsa>
  );
}

function IconoInstagram() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </svg>
  );
}
