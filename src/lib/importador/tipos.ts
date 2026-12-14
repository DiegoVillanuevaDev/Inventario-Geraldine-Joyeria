import type { Celda } from "./normalizar";

export type Hoja = "Inventario" | "Ventas" | "Fotos" | "Archivo";

export type Problema = {
  hoja: Hoja;
  /** Número de fila en Excel (1 = primera fila de la hoja). */
  fila?: number;
  codigo?: string;
  columna?: string;
  severidad: "error" | "advertencia";
  mensaje: string;
};

/** Una fila del Excel ya separada por columnas conocidas. */
export type FilaExcel = { fila: number; celdas: Record<string, Celda> };

export type LibroLeido = {
  inventario: FilaExcel[];
  ventas: FilaExcel[];
  /** Problemas de estructura (falta la hoja o una columna obligatoria). */
  problemas: Problema[];
};

export type ProductoImportable = {
  fila: number;
  codigo: string;
  nombre: string;
  precio_venta: number;
  costo_unitario: number | null;
  stock: number;
  /** null = usar el default de la categoría. */
  es_grupal: boolean | null;
  origen: "hecha_a_mano" | "comprada" | null;
  proveedor: string | null;
  fecha_ingreso: string | null;
  notas: string | null;
  descripcion: string | null;
  modelo: string | null;
  modelo_slug: string | null;
  tipo_piedra: "ninguna" | "circonia" | "natural";
  /** Nombres de archivo de la columna Foto, en orden (el primero es la principal). */
  fotos: string[];
  /** Columna "En catálogo web": Sí → true. */
  publicar_fotos: boolean;
  /** Ya existe en el sistema: la importación lo omitirá. */
  ya_existe: boolean;
};

export type VentaImportable = {
  fila: number;
  fecha: string;
  codigo: string;
  cantidad: number;
  precio_unitario: number;
  descuento: number;
  total: number;
  metodo: "efectivo" | "transferencia" | "tarjeta" | "otro";
  canal: "local" | "whatsapp" | "instagram" | "facebook" | "tiktok" | "web" | "otro";
  nota: string | null;
};

export type ResumenValidacion = {
  filasLeidas: number;
  productosValidos: number;
  productosNuevos: number;
  productosExistentes: number;
  filasConError: number;
  piezas: number;
  valorCosto: number;
  valorVenta: number;
  stands: number;
  individuales: number;
  fotosReferenciadas: number;
  ventasValidas: number;
  errores: number;
  advertencias: number;
};

export type ResultadoValidacion = {
  productos: ProductoImportable[];
  ventas: VentaImportable[];
  problemas: Problema[];
  resumen: ResumenValidacion;
};
