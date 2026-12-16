"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { esErrorDeRed, reportarExito, reportarFalloDeRed } from "@/lib/conexion";
import { destinoSeguro } from "@/lib/rutas";

export function FormularioLogin() {
  const router = useRouter();
  const parametros = useSearchParams();
  const [verClave, setVerClave] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const email = String(datos.get("email") ?? "").trim();
    const clave = String(datos.get("clave") ?? "");

    if (!email || !clave) {
      setError("Escribe tu correo y tu contraseña.");
      return;
    }

    setEnviando(true);
    setError(null);
    try {
      const { error: errorAuth } = await supabaseNavegador().auth.signInWithPassword({
        email,
        password: clave,
      });
      if (errorAuth) {
        if (esErrorDeRed(errorAuth)) throw errorAuth;
        setError("El correo o la contraseña no coinciden. Revisa e intenta de nuevo.");
        return;
      }
      reportarExito();
      router.replace(destinoSeguro(parametros.get("siguiente")));
      router.refresh();
    } catch (e) {
      if (esErrorDeRed(e)) {
        reportarFalloDeRed();
        setError("No hay conexión a internet. Revisa el wifi e intenta de nuevo.");
      } else {
        setError("Algo salió mal. Intenta de nuevo.");
      }
    } finally {
      setEnviando(false);
    }
  }

  const campo =
    "min-h-16 w-full rounded-2xl border border-borde bg-superficie px-5 text-xl outline-none focus:border-oro";

  return (
    <form onSubmit={entrar} className="flex w-full flex-col gap-5" noValidate>
      <label className="flex flex-col gap-2">
        <span className="text-lg font-semibold">Correo</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          className={campo}
          disabled={enviando}
        />
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-lg font-semibold">Contraseña</span>
        <span className="relative">
          <input
            name="clave"
            type={verClave ? "text" : "password"}
            autoComplete="current-password"
            className={`${campo} pr-20`}
            disabled={enviando}
          />
          <button
            type="button"
            onClick={() => setVerClave((v) => !v)}
            aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute inset-y-0 right-0 flex w-16 items-center justify-center rounded-r-2xl text-tinta-suave active:bg-oro-claro"
          >
            {verClave ? <EyeOff aria-hidden className="size-7" /> : <Eye aria-hidden className="size-7" />}
          </button>
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-2xl bg-peligro-claro px-5 py-4 text-lg text-peligro">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="mt-2 flex min-h-16 items-center justify-center gap-3 rounded-2xl bg-oro-oscuro text-2xl font-semibold text-white active:bg-cafe disabled:opacity-70"
      >
        {enviando && <LoaderCircle aria-hidden className="size-7 animate-spin" />}
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
