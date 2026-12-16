import { ImageResponse } from "next/og";

export const alt = "Gery Collection · Catálogo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Vista previa al compartir el enlace del catálogo (WhatsApp, Facebook). */
export default function Imagen() {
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
        <div style={{ fontSize: 96, letterSpacing: 2 }}>Gery Collection</div>
        <div style={{ width: 160, height: 4, background: "#b08d57", margin: "28px 0" }} />
        <div style={{ fontSize: 40, color: "#8c6c3d" }}>Elegancia en cada Detalle</div>
        <div style={{ display: "flex", marginTop: 56, fontSize: 32, color: "#ffffff", background: "#8c6c3d", padding: "16px 34px", borderRadius: 999 }}>
          Mira el catálogo y aparta en línea
        </div>
      </div>
    ),
    size,
  );
}
