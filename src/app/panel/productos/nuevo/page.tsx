import type { Metadata } from "next";
import { PantallaNueva } from "../../pantalla-nueva";
import { NuevoProducto } from "./nuevo";

export const metadata: Metadata = { title: "Nuevo producto" };

export default function PaginaNuevoProducto() {
  return (
    <PantallaNueva>
      <NuevoProducto />
    </PantallaNueva>
  );
}
