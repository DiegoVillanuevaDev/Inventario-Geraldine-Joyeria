import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { AvisoConexion } from "@/components/aviso-conexion";
import { METADATOS_PWA } from "@/lib/pwa";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = {
  ...METADATOS_PWA,
  title: "Entrar",
  robots: { index: false, follow: false },
};

export default function PaginaLogin() {
  return (
    <>
    <AvisoConexion />
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1>
            <Logo className="h-auto w-80" prioridad />
          </h1>
          <p className="text-lg text-tinta-suave">Elegancia en cada Detalle</p>
        </div>
        <Suspense>
          <FormularioLogin />
        </Suspense>
      </div>
    </main>
    </>
  );
}
