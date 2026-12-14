import qrcode from "qrcode-generator";

/**
 * Matriz del QR (true = módulo oscuro). Contiene solo el código del producto
 * (decisión del proyecto). Corrección "M": aguanta rayones leves y sigue
 * siendo pequeño (21×21 módulos para un código como ARE-1000-VE).
 */
export function matrizQR(texto: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(texto, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, f) => Array.from({ length: n }, (_, c) => qr.isDark(f, c)));
}
