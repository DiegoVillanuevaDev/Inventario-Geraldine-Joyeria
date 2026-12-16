import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { destinoSeguro } from "@/lib/rutas";

/** Rutas que requieren sesión. */
const PRIVADAS = ["/panel"];
const LOGIN = "/login";

function esPrivada(ruta: string) {
  return PRIVADAS.some((p) => ruta === p || ruta.startsWith(`${p}/`));
}

/**
 * Renueva la sesión de Supabase (cookies) y hace la redirección optimista:
 *  - sin sesión en /panel → /login?siguiente=…
 *  - con sesión en /login → /panel
 *
 * Es solo una comprobación rápida: la autorización real la hace la base de
 * datos con RLS y con las funciones que exigen rol.
 */
export async function actualizarSesion(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesNuevas) {
          cookiesNuevas.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          cookiesNuevas.forEach(({ name, value, options }) =>
            respuesta.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // No poner código entre createServerClient y getClaims: getClaims es lo que
  // valida el token y, si hace falta, lo renueva.
  const { data, error } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims?.sub);

  const ruta = request.nextUrl.pathname;

  // Supabase no respondió: no se sabe si hay sesión, así que no se manda al
  // login. La pantalla avisa y deja reintentar; sin sesión la base no da datos.
  if (isAuthRetryableFetchError(error)) return respuesta;

  if (!conSesion && esPrivada(ruta)) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN;
    url.search = "";
    url.searchParams.set("siguiente", ruta);
    return redirigirConservandoCookies(url, respuesta);
  }

  if (conSesion && ruta === LOGIN) {
    const url = request.nextUrl.clone();
    // Respeta ?siguiente= (el formulario también navega ahí; así no compiten).
    url.pathname = destinoSeguro(request.nextUrl.searchParams.get("siguiente"));
    url.search = "";
    return redirigirConservandoCookies(url, respuesta);
  }

  return respuesta;
}

function redirigirConservandoCookies(url: URL, base: NextResponse) {
  const redireccion = NextResponse.redirect(url);
  base.cookies.getAll().forEach((c) => redireccion.cookies.set(c));
  return redireccion;
}
