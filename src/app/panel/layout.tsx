import type { Metadata } from "next";
import { AvisoConexion } from "@/components/aviso-conexion";
import { METADATOS_PWA } from "@/lib/pwa";
import { MarcoPanel } from "./marco";
import { ProveedorSesion } from "./sesion";

export const metadata: Metadata = {
  ...METADATOS_PWA,
  title: "Panel",
  robots: { index: false, follow: false },
};

export default function LayoutPanel({ children }: LayoutProps<"/panel">) {
  return (
    <ProveedorSesion>
      <AvisoConexion />
      <MarcoPanel>{children}</MarcoPanel>
    </ProveedorSesion>
  );
}
