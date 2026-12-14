import type { Metadata } from "next";
import { ExportarPagina } from "./exportar";

export const metadata: Metadata = { title: "Exportar y respaldos" };

export default function PaginaExportar() {
  return <ExportarPagina />;
}
