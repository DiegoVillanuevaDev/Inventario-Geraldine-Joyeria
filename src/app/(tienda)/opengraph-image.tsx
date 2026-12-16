import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { obtenerTienda } from "@/lib/catalogo/datos";

export const alt = "Geraldine Joyería y Accesorios · Catálogo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Vista previa al compartir el enlace del catálogo (WhatsApp, Facebook). */
export default async function Imagen() {
  const [logo, tienda] = await Promise.all([readFile(join(process.cwd(), "public/marca/geraldine.png"), "base64"), obtenerTienda()]);
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          background: "#fbf8f3",
          border: "20px solid #f3eadb",
          color: "#5a3e2b",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse usa <img> */}
        <img src={`data:image/png;base64,${logo}`} alt="" width={900} height={161} />
        <div style={{ fontSize: 34, marginTop: 44, color: "#7a6656" }}>{`${tienda.direccion.centro} · ${tienda.direccion.ciudad}`}</div>
        <div style={{ display: "flex", marginTop: 48, fontSize: 32, color: "#ffffff", background: "#8c6c3d", padding: "16px 34px", borderRadius: 999 }}>
          Mira el catálogo y aparta en línea
        </div>
      </div>
    ),
    size,
  );
}
