import type { Metadata } from "next";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Vender" };

export default function PaginaVender() {
  return <Proximamente titulo="Vender" detalle="Aquí vas a escanear las piezas y cobrar. Llega en el paso del punto de venta." />;
}
