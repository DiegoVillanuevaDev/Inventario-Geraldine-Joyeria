/**
 * Detecta lo que manda un lector de códigos USB/Bluetooth. El lector se
 * comporta como un teclado: "escribe" el código muy rápido (pocos ms entre
 * teclas) y termina con Enter. Una persona escribe mucho más lento, así que
 * por el ritmo se distingue un escaneo de alguien tecleando.
 */
export type DetectorLector = {
  /**
   * Procesa una tecla. Devuelve el texto escaneado cuando llega el Enter de
   * un escaneo; si no, null.
   */
  tecla(key: string, ms: number): string | null;
  /** true si hay un escaneo en curso (para no dejar que la tecla escriba en otro lado). */
  enCurso(): boolean;
};

export function crearDetectorLector({ maxIntervaloMs = 60, minLargo = 6 } = {}): DetectorLector {
  let buffer = "";
  let ultima = -Infinity;
  let rapidas = 0;

  return {
    tecla(key, ms) {
      const intervalo = ms - ultima;
      ultima = ms;

      if (key === "Enter") {
        const escaneado = buffer;
        const valido = escaneado.length >= minLargo && rapidas >= escaneado.length - 1 && intervalo <= maxIntervaloMs * 3;
        buffer = "";
        rapidas = 0;
        return valido ? escaneado : null;
      }

      if (key.length !== 1) return null; // Shift, Alt, etc.: no cuentan pero tampoco cortan

      if (intervalo > maxIntervaloMs) {
        buffer = key;
        rapidas = 0;
      } else {
        buffer += key;
        rapidas++;
      }
      return null;
    },
    enCurso() {
      return buffer.length > 1 && rapidas >= buffer.length - 1;
    },
  };
}
