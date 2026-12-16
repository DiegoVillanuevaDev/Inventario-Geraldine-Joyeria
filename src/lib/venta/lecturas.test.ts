import { describe, expect, it } from "vitest";
import { crearFiltroLecturas } from "./lecturas";

/** Lecturas cada `cada` ms entre desde y hasta; devuelve cuántas se aceptan. */
function contar(filtro: ReturnType<typeof crearFiltroLecturas>, texto: string, desde: number, hasta: number, cada = 120) {
  let n = 0;
  for (let t = desde; t <= hasta; t += cada) if (filtro(texto, t)) n++;
  return n;
}

describe("crearFiltroLecturas", () => {
  it("apuntar 10 segundos a la misma etiqueta cuenta una sola pieza", () => {
    expect(contar(crearFiltroLecturas(), "ANI-001", 0, 10_000)).toBe(1);
  });
  it("sigue contando una aunque falle alguna lectura en medio", () => {
    expect(contar(crearFiltroLecturas(), "ANI-001", 0, 10_000, 900)).toBe(1);
  });
  it("apartar la cámara y volver a apuntar suma otra", () => {
    const f = crearFiltroLecturas();
    expect(contar(f, "ANI-001", 0, 3000)).toBe(1);
    expect(contar(f, "ANI-001", 5000, 8000)).toBe(1);
  });
  it("con dos etiquetas a la vista cada una cuenta una vez", () => {
    const f = crearFiltroLecturas();
    let n = 0;
    for (let t = 0; t < 10_000; t += 120) if (f(t % 240 ? "ANI-001" : "ANI-002", t)) n++;
    expect(n).toBe(2);
  });
});
