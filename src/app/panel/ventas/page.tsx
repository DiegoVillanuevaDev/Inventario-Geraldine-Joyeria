import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaNueva } from "../pantalla-nueva";
import { VentasDelDia } from "./ventas-del-dia";

export const metadata: Metadata = { title: "Ventas de hoy" };

export default function PaginaVentas() {
  // Suspense: la página lee la URL (useSearchParams).
  return (
    <Suspense>
      <PantallaNueva>
        <VentasDelDia />
      </PantallaNueva>
    </Suspense>
  );
}
