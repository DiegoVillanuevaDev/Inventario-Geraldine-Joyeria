import type { Metadata } from "next";
import { obtenerTarjetas, obtenerTienda, urlSitio } from "@/lib/catalogo/datos";
import { datosNegocio } from "@/lib/catalogo/tienda";
import { Catalogo } from "./catalogo";

export async function generateMetadata(): Promise<Metadata> {
  "use cache";
  const tienda = await obtenerTienda();
  const descripcion = `Aretes, anillos, collares, pulseras y relojes en ${tienda.direccion.centro}, ${tienda.direccion.ciudad}. Mira los precios, aparta en línea y recoge en la tienda.`;
  return {
    title: { absolute: `${tienda.nombre} en ${tienda.direccion.ciudad} · Catálogo` },
    description: descripcion,
    alternates: { canonical: "/" },
    openGraph: { title: `${tienda.nombre} · Catálogo`, description: descripcion, url: urlSitio(), siteName: tienda.nombre, locale: "es_SV", type: "website" },
  };
}

export default async function PaginaCatalogo() {
  const [tarjetas, tienda] = await Promise.all([obtenerTarjetas(), obtenerTienda()]);
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datosNegocio(tienda, urlSitio())).replace(/</g, "\\u003c") }}
      />
      <section className="flex flex-col items-center gap-2 py-4 text-center">
        <h1 className="font-marca text-4xl font-semibold text-cafe sm:text-5xl">{tienda.lema}</h1>
        <p className="max-w-xl text-tinta-suave">
          Joyería y accesorios en {tienda.direccion.centro}. Aparta en línea y recoge en la tienda: te lo guardamos {tienda.horas_apartado} horas.
        </p>
      </section>
      <Catalogo tarjetas={tarjetas} categorias={tienda.categorias} />
    </main>
  );
}
