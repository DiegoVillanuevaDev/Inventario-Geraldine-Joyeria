import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Gem, Hand, MessageCircle, Sparkles } from "lucide-react";
import { codigoValido, enlaceWhatsApp, mensajePedido, urlFoto } from "@/lib/catalogo/catalogo";
import { obtenerFicha, obtenerProductos, obtenerTienda, urlSitio } from "@/lib/catalogo/datos";
import { formatearDolares } from "@/lib/formato";
import { BotonApartar } from "./boton-apartar";
import { Galeria } from "./galeria";

const BASE_FOTOS = process.env.NEXT_PUBLIC_SUPABASE_URL!;

export async function generateStaticParams() {
  const productos = await obtenerProductos();
  // Al menos uno: el build exige una muestra para validar la página.
  return productos.length ? productos.map((p) => ({ codigo: p.codigo })) : [{ codigo: "ARE-001" }];
}

async function ficha(codigo: string) {
  return codigoValido(codigo) ? obtenerFicha(codigo) : null;
}

export async function generateMetadata({ params }: PageProps<"/p/[codigo]">): Promise<Metadata> {
  const { codigo } = await params;
  const f = await ficha(codigo);
  if (!f) return { title: "Pieza no encontrada", robots: { index: false } };
  const descripcion = [
    formatearDolares(f.precio),
    f.descripcion ?? f.categoria_nombre,
    f.disponible > 0 ? "Apártala en línea y recógela en la tienda." : "Agotado por ahora.",
  ].join(" · ");
  return {
    title: f.nombre,
    description: descripcion,
    alternates: { canonical: `/p/${f.codigo}` },
    openGraph: { title: `${f.nombre} · ${formatearDolares(f.precio)}`, description: descripcion, url: `${urlSitio()}/p/${f.codigo}`, type: "website", locale: "es_SV" },
  };
}

export default function PaginaProducto({ params }: PageProps<"/p/[codigo]">) {
  return (
    <Suspense fallback={<Esqueleto />}>
      {params.then(({ codigo }) => (
        <Producto codigo={codigo} />
      ))}
    </Suspense>
  );
}

function Esqueleto() {
  return (
    <main className="mx-auto grid max-w-6xl animate-pulse gap-8 px-4 py-4 pt-19 md:grid-cols-2" aria-busy="true">
      <div className="aspect-square rounded-3xl bg-oro-claro" />
      <div className="flex flex-col gap-4">
        <div className="h-10 w-3/4 rounded-xl bg-oro-claro" />
        <div className="h-9 w-32 rounded-xl bg-oro-claro" />
        <div className="h-14 rounded-full bg-oro-claro" />
      </div>
    </main>
  );
}

async function Producto({ codigo }: { codigo: string }) {
  const [f, tienda] = await Promise.all([ficha(codigo), obtenerTienda()]);
  if (!f) notFound();
  if (f.codigo !== codigo) permanentRedirect(`/p/${f.codigo}`);

  const url = `${urlSitio()}/p/${f.codigo}`;
  const agotado = f.disponible <= 0;
  const whatsapp = enlaceWhatsApp(
    tienda.whatsapp,
    agotado ? `¡Hola! ¿Volverá a haber ${f.nombre} (${f.codigo})?\n\n${url}` : mensajePedido(f, url),
  );
  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: f.nombre,
    sku: f.codigo,
    image: f.fotos.map((r) => urlFoto(BASE_FOTOS, r)),
    description: f.descripcion ?? undefined,
    brand: { "@type": "Brand", name: tienda.nombre },
    offers: {
      "@type": "Offer",
      price: f.precio.toFixed(2),
      priceCurrency: "USD",
      availability: agotado ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      url,
    },
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datosEstructurados).replace(/</g, "\\u003c") }} />
      <Link href="/" className="flex h-11 w-fit items-center gap-2 text-cafe hover:underline">
        <ArrowLeft className="size-5" aria-hidden /> Ver todo el catálogo
      </Link>

      <div className="grid gap-8 md:grid-cols-2">
        <Galeria fotos={f.fotos.map((r) => urlFoto(BASE_FOTOS, r))} nombre={f.nombre} />

        <div className="flex flex-col gap-5">
          <div>
            <p className="text-sm tracking-wide text-tinta-suave uppercase">{f.categoria_nombre}</p>
            <h1 className="font-marca text-3xl font-semibold text-cafe sm:text-4xl">{f.nombre}</h1>
            <p className="mt-2 text-3xl font-semibold">{formatearDolares(f.precio)}</p>
            <p className="mt-1 text-sm text-tinta-suave">Código {f.codigo}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {f.tipo_piedra === "natural" && (
              <Etiqueta>
                <Gem className="size-4" aria-hidden /> Piedra natural{f.piedra_nombre ? `: ${f.piedra_nombre}` : ""}
              </Etiqueta>
            )}
            {f.tipo_piedra === "circonia" && (
              <Etiqueta>
                <Sparkles className="size-4" aria-hidden /> Circonia
              </Etiqueta>
            )}
            {f.hecha_a_mano && (
              <Etiqueta>
                <Hand className="size-4" aria-hidden /> Hecho a mano
              </Etiqueta>
            )}
            {f.material && <Etiqueta>{f.material}</Etiqueta>}
          </div>

          {f.descripcion && <p className="leading-relaxed whitespace-pre-line">{f.descripcion}</p>}

          {f.variantes.length > 1 && (
            <div className="flex flex-col gap-2">
              <p className="font-medium">Opciones de este modelo</p>
              <ul className="flex flex-wrap gap-2">
                {f.variantes.map((v) => (
                  <li key={v.codigo}>
                    <Link
                      href={`/p/${v.codigo}`}
                      aria-current={v.codigo === f.codigo ? "page" : undefined}
                      className={`flex w-20 flex-col items-center gap-1 rounded-xl border p-1.5 text-center text-xs ${
                        v.codigo === f.codigo ? "border-cafe ring-2 ring-cafe" : "border-borde hover:border-oro"
                      } ${v.disponible <= 0 ? "opacity-50" : ""}`}
                    >
                      <span className="relative size-16 overflow-hidden rounded-lg bg-oro-claro">
                        {v.foto && <Image src={urlFoto(BASE_FOTOS, v.foto)} alt="" fill sizes="64px" quality={70} className="object-cover" />}
                      </span>
                      <span className="line-clamp-1">{v.color ?? v.codigo}</span>
                      {v.disponible <= 0 && <span className="text-tinta-suave">Agotado</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {agotado ? (
            <p className="rounded-2xl bg-oro-claro p-4 font-medium text-cafe">Agotado por ahora. Pregúntanos si vuelve a llegar.</p>
          ) : (
            <>
              {f.disponible <= 2 && (
                <p className="font-medium text-alerta">{f.disponible === 1 ? "¡Última pieza!" : "Quedan 2 piezas"}</p>
              )}
              <BotonApartar
                item={{ codigo: f.codigo, nombre: f.nombre, precio: f.precio, foto: f.fotos[0] ?? null, cantidad: 1, disponible: f.disponible }}
              />
              <p className="text-sm text-tinta-suave">
                Te la guardamos {tienda.horas_apartado} horas en la tienda ({tienda.direccion.centro}) y pagas al recogerla.
              </p>
            </>
          )}

          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-14 items-center justify-center gap-2 rounded-full border-2 border-exito text-lg font-semibold text-exito hover:bg-exito-claro"
          >
            <MessageCircle className="size-6" aria-hidden />
            {agotado ? "Preguntar por WhatsApp" : "Pedir por WhatsApp"}
          </a>
        </div>
      </div>
    </main>
  );
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  return <span className="flex items-center gap-1.5 rounded-full bg-oro-claro px-3 py-1.5 text-sm text-cafe">{children}</span>;
}
