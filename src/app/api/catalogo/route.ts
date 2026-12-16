import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo/catalogo";
import type { Database } from "@/lib/supabase/database.types";

/**
 * El panel avisa aquí cuando cambia un producto: la web tira lo que tenía
 * guardado y la siguiente visita ya ve el precio nuevo. Solo dueña y admin: se
 * comprueba en la base con la sesión de quien llama.
 */
export async function POST(peticion: Request) {
  const autorizacion = peticion.headers.get("authorization");
  if (!autorizacion?.startsWith("Bearer ")) return new Response(null, { status: 401 });

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: autorizacion } },
  });
  const { data: gestor, error } = await supabase.rpc("es_gestor");
  if (error || gestor !== true) return new Response(null, { status: 403 });

  revalidateTag(ETIQUETA_CATALOGO, { expire: 0 });
  return new Response(null, { status: 204 });
}
