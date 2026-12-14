import type { Metadata } from "next";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Productos" };

export default function PaginaProductos() {
  return <Proximamente titulo="Productos" detalle="Aquí vas a buscar productos y ver precios y stock. Llega en un próximo paso." />;
}
