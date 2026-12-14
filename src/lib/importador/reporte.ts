import type { Problema } from "./tipos";

export type GrupoProblemas = { tipo: string; problemas: Problema[] };

/**
 * Agrupa problemas con el mismo mensaje (sin contar códigos, números ni
 * textos entre comillas) para que 200 avisos iguales ocupen una línea.
 */
export function agruparProblemas(problemas: Problema[]): GrupoProblemas[] {
  const grupos = new Map<string, Problema[]>();
  for (const p of problemas) {
    const tipo = `${p.hoja}|${p.mensaje.replace(/"[^"]*"|\b[A-Z]{3}-\d{3,4}(-[A-Z]{2,3})?\b|\$?\d+(\.\d+)?/g, "…")}`;
    grupos.set(tipo, [...(grupos.get(tipo) ?? []), p]);
  }
  return [...grupos.entries()].map(([tipo, problemas]) => ({ tipo, problemas }));
}

/** "[Inventario fila 12 · ARE-001] mensaje" */
export function describirProblema(p: Problema): string {
  const donde = [p.hoja, p.fila ? `fila ${p.fila}` : null].filter(Boolean).join(" ");
  return `[${donde}${p.codigo ? ` · ${p.codigo}` : ""}] ${p.mensaje}`;
}
