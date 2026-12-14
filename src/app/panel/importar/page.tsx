import type { Metadata } from "next";
import { Importador } from "./importador";

export const metadata: Metadata = { title: "Importar inventario" };

export default function PaginaImportar() {
  return <Importador />;
}
