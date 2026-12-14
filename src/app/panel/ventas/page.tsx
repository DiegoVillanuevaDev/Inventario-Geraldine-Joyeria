import type { Metadata } from "next";
import { VentasDelDia } from "./ventas-del-dia";

export const metadata: Metadata = { title: "Ventas de hoy" };

export default function PaginaVentas() {
  return <VentasDelDia />;
}
