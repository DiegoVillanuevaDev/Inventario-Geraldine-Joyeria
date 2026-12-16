"use client";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";

export type Rol = "duena" | "admin" | "empleada";

export type Perfil = {
  id: string;
  nombre: string;
  rol: Rol;
  /** duena/admin: catálogo, inventario, anulaciones y caja. */
  esGestor: boolean;
};

type EstadoSesion =
  | { estado: "cargando" }
  | { estado: "sin-sesion" }
  | { estado: "sin-acceso"; email: string | null }
  | { estado: "error"; mensaje: string }
  | { estado: "lista"; perfil: Perfil };

const ContextoSesion = createContext<EstadoSesion>({ estado: "cargando" });

/** Carga la sesión de Supabase y el perfil (rol) de quien usa la tablet. */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<EstadoSesion>({ estado: "cargando" });

  useEffect(() => {
    const supabase = supabaseNavegador();
    let vigente = true;
    let lista = false;

    async function cargar() {
      try {
        const { data: usuario, error: errorUsuario } = await supabase.auth.getUser();
        // Sin internet (o con el servidor caído) Supabase devuelve este error en
        // vez de lanzarlo. La sesión sigue siendo válida: no es "salir".
        if (isAuthRetryableFetchError(errorUsuario)) throw errorUsuario.status ? errorUsuario : new TypeError(errorUsuario.message);
        if (errorUsuario || !usuario.user) {
          if (vigente) setSesion({ estado: "sin-sesion" });
          return;
        }

        const { data: perfil, error } = await supabase
          .from("perfiles")
          .select("id, nombre, rol, activo")
          .eq("id", usuario.user.id)
          .maybeSingle();

        if (error) throw error;
        reportarExito();
        if (!vigente) return;

        if (!perfil || !perfil.activo) {
          setSesion({ estado: "sin-acceso", email: usuario.user.email ?? null });
          return;
        }

        lista = true;
        const rol = perfil.rol as Rol;
        setSesion({
          estado: "lista",
          perfil: { id: perfil.id, nombre: perfil.nombre, rol, esGestor: rol === "duena" || rol === "admin" },
        });
      } catch (e) {
        if (esErrorDeRed(e)) reportarFalloDeRed();
        if (vigente) {
          const mensaje = esErrorDeRed(e) ? "No hay conexión a internet." : "No se pudo cargar tu cuenta. Intenta de nuevo.";
          // Quien ya estaba trabajando sigue en su pantalla: el aviso rojo basta.
          setSesion((previa) => (previa.estado === "lista" ? previa : { estado: "error", mensaje }));
        }
      }
    }

    cargar();
    // Si se abrió sin internet, al volver entra sola (sin tocar Reintentar).
    const alVolver = () => {
      if (!lista) void cargar();
    };
    window.addEventListener("online", alVolver);

    const { data: suscripcion } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_OUT") setSesion({ estado: "sin-sesion" });
    });

    return () => {
      vigente = false;
      window.removeEventListener("online", alVolver);
      suscripcion.subscription.unsubscribe();
    };
  }, []);

  return <ContextoSesion value={sesion}>{children}</ContextoSesion>;
}

export function useSesion() {
  return use(ContextoSesion);
}

/**
 * Perfil de quien usa el panel, o null mientras la sesión carga (en ese
 * momento el marco del panel ya muestra "Cargando…" y la pantalla está oculta).
 */
export function usePerfil(): Perfil | null {
  const sesion = useSesion();
  return sesion.estado === "lista" ? sesion.perfil : null;
}
