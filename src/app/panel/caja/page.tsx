import type { Metadata } from "next";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Caja" };

export default function PaginaCaja() {
  return <Proximamente titulo="Caja" detalle="Aquí vas a ver las ventas del día y cerrar la caja. Llega en un próximo paso." />;
}
