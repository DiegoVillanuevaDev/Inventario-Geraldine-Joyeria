/**
 * La cámara lee varias veces por segundo. Cada etiqueta cuenta una sola vez
 * mientras siga a la vista; para sumar otra pieza igual (p. ej. dos de un
 * stand) hay que apartar la cámara y volver a apuntar.
 */
export const FUERA_DE_VISTA_MS = 1500;

export function crearFiltroLecturas(fueraDeVistaMs = FUERA_DE_VISTA_MS) {
  // Por código, no solo el último: con dos etiquetas a la vista la cámara
  // alterna entre ellas y ninguna debe volver a contar.
  const vistas = new Map<string, number>();
  return (texto: string, ahora: number): boolean => {
    const antes = vistas.get(texto);
    vistas.set(texto, ahora);
    return antes === undefined || ahora - antes >= fueraDeVistaMs;
  };
}
