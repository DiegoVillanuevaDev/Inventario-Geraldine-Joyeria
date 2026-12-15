/**
 * Categorías de la tienda. Deben coincidir con los datos de
 * `public.categorias` (migraciones 20261214000200 y 20261215000200).
 */
export const CATEGORIAS = {
  ARE: { nombre: "Aretes", stand: false },
  ANI: { nombre: "Anillos", stand: true },
  ARG: { nombre: "Argollas", stand: true },
  COL: { nombre: "Collares", stand: true },
  CAD: { nombre: "Cadenas", stand: true },
  BRA: { nombre: "Brazaletes", stand: true },
  PUL: { nombre: "Pulseras", stand: true },
  SET: { nombre: "Sets", stand: false },
  REL: { nombre: "Relojes", stand: false },
  ROP: { nombre: "Ropa", stand: false },
  CAR: { nombre: "Carteras", stand: false },
  PER: { nombre: "Perfumes", stand: false },
  ACC: { nombre: "Accesorios y otros", stand: true },
} as const;

export type Prefijo = keyof typeof CATEGORIAS;

export function esPrefijo(texto: string): texto is Prefijo {
  return Object.hasOwn(CATEGORIAS, texto);
}
