import type { Metadata } from "next";
import { MarcoPanel } from "./marco";
import { ProveedorSesion } from "./sesion";

export const metadata: Metadata = {
  title: "Panel",
  robots: { index: false, follow: false },
};

export default function LayoutPanel({ children }: LayoutProps<"/panel">) {
  return (
    <ProveedorSesion>
      <MarcoPanel>{children}</MarcoPanel>
    </ProveedorSesion>
  );
}
