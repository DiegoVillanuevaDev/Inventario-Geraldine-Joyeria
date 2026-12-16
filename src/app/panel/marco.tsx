"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { House, LogOut, LoaderCircle } from "lucide-react";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { useSesion } from "./sesion";

/** Encabezado + estados de la sesión alrededor de cada pantalla del panel. */
export function MarcoPanel({ children }: { children: ReactNode }) {
  const sesion = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  const enInicio = ruta === "/panel";

  useEffect(() => {
    if (sesion.estado === "sin-sesion") router.replace(`/login?siguiente=${encodeURIComponent(ruta)}`);
  }, [sesion.estado, router, ruta]);

  async function salir() {
    const ok = window.confirm("¿Cerrar sesión?\n\nPara volver a entrar vas a necesitar la contraseña.");
    if (!ok) return;
    await supabaseNavegador().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-borde bg-superficie px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          {!enInicio && (
            <Link
              href="/panel"
              className="flex min-h-14 items-center gap-2 rounded-2xl border border-borde px-4 text-lg font-semibold active:bg-oro-claro"
            >
              <House aria-hidden className="size-6" />
              Inicio
            </Link>
          )}
          <Link href="/panel" className="font-marca text-2xl font-semibold text-cafe sm:text-3xl">
            Gery Collection
          </Link>
        </div>

        {sesion.estado === "lista" || sesion.estado === "sin-acceso" ? (
          <div className="flex items-center gap-3">
            {sesion.estado === "lista" && (
              <span className="hidden text-lg text-tinta-suave sm:inline">{sesion.perfil.nombre}</span>
            )}
            <button
              type="button"
              onClick={salir}
              className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-base text-tinta-suave active:bg-oro-claro"
            >
              <LogOut aria-hidden className="size-5" />
              Salir
            </button>
          </div>
        ) : null}
      </header>

      <main className="flex flex-1 flex-col">
        {/* Las pantallas siempre se renderizan (Next valida la navegación
            instantánea de cada segmento), pero quedan ocultas hasta tener
            sesión y perfil. Cada pantalla espera su perfil con usePerfil(). */}
        <div className={sesion.estado === "lista" ? "flex flex-1 flex-col" : "hidden"}>{children}</div>

        {(sesion.estado === "cargando" || sesion.estado === "sin-sesion") && (
          <div className="flex flex-1 items-center justify-center gap-3 text-xl text-tinta-suave">
            <LoaderCircle aria-hidden className="size-7 animate-spin" />
            Cargando…
          </div>
        )}

        {sesion.estado === "sin-acceso" && (
          <Mensaje titulo="Esta cuenta todavía no tiene acceso">
            {sesion.email ? <>La cuenta {sesion.email} existe, pero no está activada. </> : null}
            Pídele a Diego que la active.
          </Mensaje>
        )}

        {sesion.estado === "error" && (
          <Mensaje titulo={sesion.mensaje}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-16 rounded-2xl bg-oro-oscuro px-10 text-xl font-semibold text-white active:bg-cafe"
            >
              Reintentar
            </button>
          </Mensaje>
        )}
      </main>
    </div>
  );
}

function Mensaje({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="font-marca text-3xl font-semibold text-cafe">{titulo}</h1>
      <div className="max-w-md text-xl text-tinta-suave">{children}</div>
    </div>
  );
}
