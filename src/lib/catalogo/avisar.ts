import { supabaseNavegador } from "../supabase/cliente";

/**
 * Después de guardar un producto, su stock o sus fotos: que la web lo muestre
 * ya. Si falla no pasa nada, la web se pone al día sola en unos minutos.
 */
export async function avisarCatalogo(): Promise<void> {
  try {
    const { data } = await supabaseNavegador().auth.getSession();
    if (!data.session) return;
    await fetch("/api/catalogo", {
      method: "POST",
      headers: { Authorization: `Bearer ${data.session.access_token}` },
      keepalive: true,
    });
  } catch {}
}
