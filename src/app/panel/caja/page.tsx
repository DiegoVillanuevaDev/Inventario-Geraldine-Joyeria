import type { Metadata } from "next";
import { CajaPagina } from "./caja";

export const metadata: Metadata = { title: "Caja" };

export default function PaginaCaja() {
  return <CajaPagina />;
}
