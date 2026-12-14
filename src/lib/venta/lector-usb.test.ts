import { describe, expect, it } from "vitest";
import { crearDetectorLector } from "./lector-usb";

/** Simula teclas con un intervalo fijo entre cada una. */
function teclear(texto: string[], intervaloMs: number, inicio = 1000) {
  const d = crearDetectorLector();
  let ms = inicio;
  let resultado: string | null = null;
  for (const k of texto) {
    ms += intervaloMs;
    resultado = d.tecla(k, ms) ?? resultado;
  }
  return resultado;
}

const teclas = (codigo: string) => [...codigo.split(""), "Enter"];

describe("lector USB", () => {
  it("reconoce un escaneo rápido terminado en Enter", () => {
    expect(teclear(teclas("ARE-001"), 8)).toBe("ARE-001");
  });

  it("ignora a una persona escribiendo despacio", () => {
    expect(teclear(teclas("ARE-001"), 180)).toBeNull();
  });

  it("ignora textos cortos (un Enter suelto, dos letras)", () => {
    expect(teclear(["Enter"], 5)).toBeNull();
    expect(teclear(teclas("AB"), 5)).toBeNull();
  });

  it("las teclas especiales (Shift) no cortan el escaneo", () => {
    expect(teclear(["Shift", "A", "Shift", "R", "E", "-", "0", "0", "1", "Enter"], 6)).toBe("ARE-001");
  });

  it("si alguien tecleó antes, el escaneo empieza limpio", () => {
    const d = crearDetectorLector();
    d.tecla("x", 0);
    d.tecla("y", 500);
    let ms = 2000;
    let r: string | null = null;
    for (const k of teclas("ANI-001")) r = d.tecla(k, (ms += 7));
    expect(r).toBe("ANI-001");
  });

  it("dos escaneos seguidos del mismo QR de stand dan dos lecturas", () => {
    const d = crearDetectorLector();
    let ms = 0;
    const lecturas: string[] = [];
    for (let vez = 0; vez < 2; vez++) {
      ms += 800;
      for (const k of teclas("ANI-001")) {
        const r = d.tecla(k, (ms += 7));
        if (r) lecturas.push(r);
      }
    }
    expect(lecturas).toEqual(["ANI-001", "ANI-001"]);
  });
});
