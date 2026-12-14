/**
 * Respaldo diario (Netlify Scheduled Function): todas las tablas en un .xlsx,
 * al bucket privado "respaldos". Corre a la 1 a. m. de El Salvador (7:00 UTC).
 * Necesita en Netlify: NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY.
 * Imports relativos: Netlify empaqueta la función aparte de Next.
 */
import { createClient } from "@supabase/supabase-js";
import { hoySV } from "../../src/lib/formato";
import { subirRespaldoDiario } from "../../src/lib/respaldo/respaldo";
import type { Database } from "../../src/lib/supabase/database.types";

export default async function respaldoDiario(): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !llave) {
    console.error("Respaldo: faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY");
    return new Response("Falta configuración", { status: 500 });
  }
  const supabase = createClient<Database>(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const resultado = await subirRespaldoDiario(supabase, hoySV());
    console.log("Respaldo listo", JSON.stringify(resultado));
    return Response.json(resultado);
  } catch (e) {
    console.error("Respaldo falló", e);
    return new Response("El respaldo falló", { status: 500 });
  }
}

export const config = { schedule: "0 7 * * *" };
