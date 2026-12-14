/**
 * A dónde volver después de entrar. Solo se aceptan rutas del panel, para que
 * un link manipulado (?siguiente=https://…) no saque a nadie del sistema.
 */
export function destinoSeguro(siguiente: string | null): string {
  if (siguiente && /^\/panel(\/[\w\-/]*)?$/.test(siguiente)) return siguiente;
  return "/panel";
}
