"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { CATEGORIAS, type Prefijo } from "@/lib/categorias";
import { formularioNuevo, type DatosProducto, type FormularioProducto } from "@/lib/productos/formulario";
import { supabaseNavegador } from "@/lib/supabase/cliente";
import { usePerfil } from "../../sesion";
import { mensajeError } from "../datos";
import { FormularioProductoUI } from "../formulario-producto";

export function NuevoProducto() {
  const perfil = usePerfil();
  if (!perfil) return null;
  if (!perfil.esGestor) {
    return <p className="p-8 text-center text-xl text-tinta-suave">Solo la dueña o un admin puede crear productos.</p>;
  }
  return <Nuevo />;
}

function Nuevo() {
  const router = useRouter();
  const [inicial, setInicial] = useState<{ prefijo: Prefijo; form: FormularioProducto } | null>(null);
  const [cargando, setCargando] = useState<Prefijo | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function elegir(prefijo: Prefijo) {
    setCargando(prefijo);
    setError(null);
    const { data, error } = await supabaseNavegador().rpc("siguiente_codigo", { p_prefijo: prefijo });
    setCargando(null);
    if (error || !data) {
      setError(mensajeError(error) || "No se pudo obtener el código.");
      return;
    }
    setInicial({ prefijo, form: formularioNuevo(prefijo, data) });
  }

  async function guardar(datos: DatosProducto, stock: number) {
    setGuardando(true);
    setError(null);
    const { error } = await supabaseNavegador().rpc("guardar_producto", { p_datos: datos, p_stock_inicial: stock });
    setGuardando(false);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    // A la ficha, para tomarle las fotos.
    router.replace(`/panel/productos/ficha?codigo=${encodeURIComponent(datos.codigo)}&nuevo=1`);
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <div className="flex items-center gap-2">
        {inicial ? (
          <button
            type="button"
            onClick={() => setInicial(null)}
            aria-label="Cambiar categoría"
            className="flex size-12 items-center justify-center rounded-xl active:bg-oro-claro"
          >
            <ChevronLeft className="size-7" />
          </button>
        ) : (
          <Link href="/panel/productos" aria-label="Volver a productos" className="flex size-12 items-center justify-center rounded-xl active:bg-oro-claro">
            <ChevronLeft className="size-7" />
          </Link>
        )}
        <h1 className="font-marca text-3xl font-semibold text-cafe">
          {inicial ? `Nuevo · ${CATEGORIAS[inicial.prefijo].nombre}` : "Nuevo producto"}
        </h1>
      </div>

      {!inicial ? (
        <>
          <p className="text-xl text-tinta-suave">¿Qué es?</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(Object.keys(CATEGORIAS) as Prefijo[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => elegir(c)}
                disabled={cargando !== null}
                className="flex min-h-20 flex-col items-center justify-center rounded-2xl border border-borde bg-superficie p-3 text-xl font-semibold text-cafe active:bg-oro-claro disabled:opacity-50"
              >
                {CATEGORIAS[c].nombre}
                <span className="text-sm font-normal text-tinta-suave">{cargando === c ? "…" : c}</span>
              </button>
            ))}
          </div>
          {error && <p className="rounded-2xl bg-peligro-claro p-4 text-peligro">{error}</p>}
        </>
      ) : (
        <>
          <p className="text-lg text-tinta-suave">
            Código: <span className="font-mono font-semibold text-tinta">{inicial.form.codigo}</span>
          </p>
          <FormularioProductoUI
            key={inicial.form.codigo}
            inicial={inicial.form}
            nuevo
            guardando={guardando}
            errorServidor={error}
            alGuardar={guardar}
            alCancelar={() => router.push("/panel/productos")}
          />
        </>
      )}
    </div>
  );
}
