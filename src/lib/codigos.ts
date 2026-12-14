/**
 * Códigos de producto de Gery Collection.
 *
 * Formato: 3 letras de categoría + guion + 3 o 4 dígitos + sufijo de color
 * opcional de 2–3 letras. Ej.: ARE-001, ARE-1000, ARE-003-VE.
 *
 * Esta expresión debe coincidir con el CHECK de `productos.codigo` en
 * supabase/migrations/20261214000200_catalogo.sql.
 */
export const CODIGO_REGEX = /^[A-Z]{3}-[0-9]{3,4}(-[A-Z]{2,3})?$/;

export function esCodigoValido(codigo: string): boolean {
  return CODIGO_REGEX.test(codigo);
}

/**
 * Convierte lo que llega de un escáner, del QR o de lo que escribe la dueña en
 * un código válido, o `null` si no se reconoce.
 *
 * Acepta:
 *  - el código solo: "ARE-001", " are-001 "
 *  - una URL: "https://…/p/ARE-001", "…/p/ARE-001?ref=vitrina"
 *  - lo que mandan los lectores USB configurados en inglés con la tablet en
 *    español, que cambian el guion por ' ? _ o /: "ARE'001", "ARE?001"
 *  - sin guion: "ARE001", "ARE003VE"
 */
export function normalizarCodigo(entrada: string): string | null {
  if (!entrada) return null;
  let texto = entrada.trim();

  // URL → tomar lo que sigue a /p/
  const enUrl = texto.match(/\/p\/([^/?#\s]+)/i);
  if (enUrl) texto = decodeURIComponent(enUrl[1]);

  texto = texto.toUpperCase().replace(/\s+/g, "");
  // Separadores que el lector puede enviar en lugar del guion.
  texto = texto.replace(/['?_/´¿]/g, "-");

  if (esCodigoValido(texto)) return texto;

  // Sin guiones: ARE001 / ARE003VE / ARE1000
  const compacto = texto.replace(/-/g, "").match(/^([A-Z]{3})([0-9]{3,4})([A-Z]{2,3})?$/);
  if (compacto) {
    const [, prefijo, numero, sufijo] = compacto;
    const codigo = sufijo ? `${prefijo}-${numero}-${sufijo}` : `${prefijo}-${numero}`;
    return esCodigoValido(codigo) ? codigo : null;
  }

  return null;
}

/** Prefijo de categoría de un código válido (ARE-003-VE → ARE). */
export function prefijoDe(codigo: string): string {
  return codigo.slice(0, 3);
}
