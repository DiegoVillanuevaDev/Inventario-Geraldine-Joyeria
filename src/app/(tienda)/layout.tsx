import Image from "next/image";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { obtenerTienda } from "@/lib/catalogo/datos";
import { enlaceWhatsApp } from "@/lib/catalogo/catalogo";
import { BotonBolsa, ProveedorBolsa } from "./bolsa";

export default async function LayoutTienda({ children }: { children: React.ReactNode }) {
  const tienda = await obtenerTienda();
  const telefono = tienda.whatsapp.replace(/^503(\d{4})(\d{4})$/, "$1-$2");
  return (
    <ProveedorBolsa whatsapp={tienda.whatsapp} horas={tienda.horas_apartado}>
      <header className="sticky top-0 z-40 border-b border-borde bg-fondo/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/iconos/icono-192.png" alt="" width={44} height={44} className="rounded-xl" />
            <span className="font-marca text-xl font-semibold text-cafe sm:text-2xl">{tienda.nombre}</span>
          </Link>
          <BotonBolsa />
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="mt-12 border-t border-borde bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-marca text-2xl font-semibold text-cafe">{tienda.nombre}</p>
            <p className="text-tinta-suave">{tienda.lema}</p>
            <p className="mt-3 max-w-sm text-sm text-tinta-suave">
              Joyería y accesorios en San Salvador. Aparta en línea y recoge en la tienda: te guardamos tu pieza {tienda.horas_apartado} horas.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href={enlaceWhatsApp(tienda.whatsapp, "¡Hola, Gery Collection!")}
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
