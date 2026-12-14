import type { Metadata } from "next";
import { PuntoDeVenta } from "./punto-de-venta";

export const metadata: Metadata = { title: "Vender" };

export default function PaginaVender() {
  return <PuntoDeVenta />;
}
