import type { Metadata } from "next";
import { ListaProductos } from "./lista";

export const metadata: Metadata = { title: "Productos" };

export default function PaginaProductos() {
  return <ListaProductos />;
}
