import type { Metadata } from "next";
import { Suspense } from "react";
import { VentasDelDia } from "./ventas-del-dia";

export const metadata: Metadata = { title: "Ventas de hoy" };

export default function PaginaVentas() {
  // Suspense: la página lee la URL (useSearchParams).
  return (
    <Suspense>
      <VentasDelDia />
    </Suspense>
  );
}
