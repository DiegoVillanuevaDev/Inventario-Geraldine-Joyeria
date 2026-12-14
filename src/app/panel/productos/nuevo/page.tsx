import type { Metadata } from "next";
import { NuevoProducto } from "./nuevo";

export const metadata: Metadata = { title: "Nuevo producto" };

export default function PaginaNuevoProducto() {
  return <NuevoProducto />;
}
