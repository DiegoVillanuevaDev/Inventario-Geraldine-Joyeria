import { ImageResponse } from "next/og";
import { codigoValido, urlFoto } from "@/lib/catalogo/catalogo";
import { obtenerFicha, obtenerTienda } from "@/lib/catalogo/datos";
import { formatearDolares } from "@/lib/formato";

export const alt = "Pieza de Gery Collection";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

/** Vista previa al compartir por WhatsApp/Facebook: foto, nombre y precio. */
export default async function Imagen({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const [f, tienda] = await Promise.all([codigoValido(codigo) ? obtenerFicha(codigo) : null, obtenerTienda()]);
  const foto = f?.fotos[0] ? await fotoComoDato(urlFoto(process.env.NEXT_PUBLIC_SUPABASE_URL!, f.fotos[0])) : null;

  const png = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#fbf8f3", color: "#3b2a1f" }}>
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element -- ImageResponse usa <img>
          <img src={foto} alt="" width={630} height={630} style={{ objectFit: "cover" }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "56px 56px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34, color: "#8c6c3d", letterSpacing: 2 }}>{tienda.nombre.toUpperCase()}</div>
            <div style={{ fontSize: 24, color: "#7a6656", marginTop: 6 }}>{tienda.lema}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: f && f.nombre.length > 40 ? 44 : 54, lineHeight: 1.15, color: "#5a3e2b" }}>{f?.nombre ?? "Catálogo"}</div>
            {f && <div style={{ fontSize: 64, fontWeight: 700, marginTop: 20 }}>{formatearDolares(f.precio)}</div>}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#ffffff", background: "#b08d57", padding: "14px 26px", borderRadius: 999, alignSelf: "flex-start" }}>
            Apártalo y recógelo en tienda
          </div>
        </div>
      </div>
    ),
    size,
  );
  // PNG con foto pesa ~600 KB; WhatsApp prefiere vistas previas livianas.
  try {
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp(Buffer.from(await png.arrayBuffer())).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch {
    return png;
  }
}

/**
 * Descarga la foto (WebP, que ImageResponse no dibuja) y la pasa a JPEG
 * cuadrado como data URL. Si algo falla, la imagen sale sin foto.
 */
async function fotoComoDato(url: string): Promise<string | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp(Buffer.from(await r.arrayBuffer())).resize(630, 630, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return null;
  }
}
