import type { Metadata } from "next";
import { Suspense } from "react";
import { ResumenPagina } from "./resumen";

export const metadata: Metadata = { title: "Resumen" };

export default function PaginaResumen() {
  // Suspense: la página lee el mes de la URL (useSearchParams).
  return (
    <Suspense>
      <ResumenPagina />
    </Suspense>
  );
}
