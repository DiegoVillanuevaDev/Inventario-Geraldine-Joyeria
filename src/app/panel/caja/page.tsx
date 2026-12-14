import type { Metadata } from "next";
import { Suspense } from "react";
import { CajaPagina } from "./caja";

export const metadata: Metadata = { title: "Caja" };

export default function PaginaCaja() {
  // Suspense: la página lee la URL (useSearchParams).
  return (
    <Suspense>
      <CajaPagina />
    </Suspense>
  );
}
