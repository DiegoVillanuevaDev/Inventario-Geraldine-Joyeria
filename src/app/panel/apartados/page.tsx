import type { Metadata } from "next";
import { Apartados } from "./apartados";

export const metadata: Metadata = { title: "Apartados" };

export default function PaginaApartados() {
  return <Apartados />;
}
