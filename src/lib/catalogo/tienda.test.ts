import { describe, expect, it } from "vitest";
import { datosNegocio, enlaceMapa, hora12, lineasHorario, lugar } from "./tienda";

const horario = [
  { dias: [1, 2, 3, 4, 5, 6], abre: "09:00", cierra: "19:00" },
  { dias: [7], abre: "09:00", cierra: "16:00" },
];
const direccion = { referencia: "A la par de ALOHA", centro: "Centro Comercial La Joya", local: "Local 13", calle: "Km 12", ciudad: "Santa Tecla", departamento: "La Libertad", lat: 13.65, lng: -89.27 };

describe("tienda", () => {
  it("horario en palabras", () => {
    expect(lineasHorario(horario)).toEqual([
      { dias: "Lunes a sábado", horas: "9 a. m. a 7 p. m." },
      { dias: "Domingo", horas: "9 a. m. a 4 p. m." },
    ]);
    expect([hora12("12:00"), hora12("00:15"), hora12("09:30")]).toEqual(["12 p. m.", "12:15 a. m.", "9:30 a. m."]);
  });

  it("mapa y ficha para buscadores", () => {
    expect(lugar(direccion)).toBe("Centro Comercial La Joya, local 13, a la par de ALOHA");
    expect(enlaceMapa(direccion)).toContain("query=13.65,-89.27");
    const d = datosNegocio({ nombre: "Geraldine", lema: "L", whatsapp: "50370000000", instagram: "x", horas_apartado: 24, categorias: [], direccion, horario }, "https://t.test");
    expect(d).toMatchObject({ "@type": "JewelryStore", telephone: "+50370000000", address: { addressCountry: "SV" } });
    expect(d.openingHoursSpecification[1]).toMatchObject({ dayOfWeek: ["Sunday"], closes: "16:00" });
  });
});
