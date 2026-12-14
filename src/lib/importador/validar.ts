import { CATEGORIAS, esPrefijo } from "../categorias";
import { esCodigoValido, normalizarCodigo } from "../codigos";
import { centavos, clave, fecha, numero, slug, texto } from "./normalizar";
import type {
  FilaExcel,
  LibroLeido,
  Problema,
  ProductoImportable,
  ResultadoValidacion,
  VentaImportable,
} from "./tipos";

type Opciones = {
  /** Códigos que ya existen en el sistema (se omitirán al importar). */
  codigosExistentes?: ReadonlySet<string>;
  /** Fecha de hoy (YYYY-MM-DD) para rechazar ventas futuras. */
  hoy?: string;
};

const ORIGENES: Record<string, ProductoImportable["origen"]> = {
  "hecha a mano": "hecha_a_mano",
  "hecho a mano": "hecha_a_mano",
  comprada: "comprada",
  comprado: "comprada",
};

const METODOS: Record<string, VentaImportable["metodo"]> = {
  efectivo: "efectivo",
  transferencia: "transferencia",
  tarjeta: "tarjeta",
  otro: "otro",
};

const CANALES: Record<string, VentaImportable["canal"]> = {
  local: "local",
  tienda: "local",
  whatsapp: "whatsapp",
  instagram: "instagram",
  facebook: "facebook",
  tiktok: "tiktok",
  web: "web",
  otro: "otro",
};

/** Separa la columna Foto: "ARE-001-1.jpg, ARE-001-2.jpg" → ["ARE-001-1.jpg", "ARE-001-2.jpg"]. */
export function separarFotos(valor: string | null): string[] {
  if (!valor) return [];
  const vistos = new Set<string>();
  const fotos: string[] = [];
  for (const parte of valor.split(/[,;\n]+/)) {
    const nombre = parte.trim();
    if (nombre && !vistos.has(nombre.toLowerCase())) {
      vistos.add(nombre.toLowerCase());
      fotos.push(nombre);
    }
  }
  return fotos;
}

/** Tipo de piedra según la descripción. */
export function tipoPiedra(descripcion: string | null): ProductoImportable["tipo_piedra"] {
  const d = clave(descripcion);
  if (d.includes("piedra natural") || d.includes("piedras naturales")) return "natural";
  if (/circon|zircon/.test(d)) return "circonia";
  return "ninguna";
}

/**
 * Valida el libro completo. Nunca lanza: todo lo que encuentra va a
 * `problemas`. Las filas con error no se importan; las advertencias sí.
 */
export function validarLibro(libro: LibroLeido, opciones: Opciones = {}): ResultadoValidacion {
  const problemas: Problema[] = [...libro.problemas];
  const existentes = opciones.codigosExistentes ?? new Set<string>();

  // ------------------------------------------------------------ inventario
  const candidatos: ProductoImportable[] = [];
  const filasConError = new Set<number>();
  const porCodigo = new Map<string, number[]>();

  for (const fila of libro.inventario) {
    const producto = validarProducto(fila, problemas, existentes);
    if (!producto) {
      filasConError.add(fila.fila);
      continue;
    }
    candidatos.push(producto);
    porCodigo.set(producto.codigo, [...(porCodigo.get(producto.codigo) ?? []), fila.fila]);
  }

  // Códigos repetidos: ninguna de las filas se importa.
  const productos: ProductoImportable[] = [];
  for (const p of candidatos) {
    const filas = porCodigo.get(p.codigo)!;
    if (filas.length > 1) {
      problemas.push({
        hoja: "Inventario",
        fila: p.fila,
        codigo: p.codigo,
        columna: "Código",
        severidad: "error",
        mensaje: `El código ${p.codigo} está repetido (filas ${filas.join(", ")}). Un código debe ser único.`,
      });
      filasConError.add(p.fila);
    } else {
      productos.push(p);
    }
  }

  // ---------------------------------------------------------------- ventas
  const productosPorCodigo = new Map(productos.map((p) => [p.codigo, p]));
  const ventas: VentaImportable[] = [];
  for (const fila of libro.ventas) {
    const venta = validarVenta(fila, problemas, productosPorCodigo, existentes, opciones.hoy);
    if (venta) ventas.push(venta);
  }

  // "Vendidas" del inventario vs. filas de la hoja Ventas.
  const vendidasEnHoja = new Map<string, number>();
  for (const v of ventas) vendidasEnHoja.set(v.codigo, (vendidasEnHoja.get(v.codigo) ?? 0) + v.cantidad);
  for (const fila of libro.inventario) {
    const p = productos.find((x) => x.fila === fila.fila);
    const vendidas = numero(fila.celdas.vendidas);
    if (!p || vendidas === null || Number.isNaN(vendidas)) continue;
    const enHoja = vendidasEnHoja.get(p.codigo) ?? 0;
    if (enHoja > 0 && enHoja !== vendidas) {
      advertir(problemas, "Inventario", fila.fila, p.codigo, "Vendidas",
        `La columna Vendidas dice ${vendidas}, pero la hoja Ventas tiene ${enHoja}. El stock final será el "Stock actual" (${p.stock}).`);
    }
  }

  const nuevos = productos.filter((p) => !p.ya_existe);
  const errores = problemas.filter((p) => p.severidad === "error").length;

  return {
    productos,
    ventas,
    problemas,
    resumen: {
      filasLeidas: libro.inventario.length,
      productosValidos: productos.length,
      productosNuevos: nuevos.length,
      productosExistentes: productos.length - nuevos.length,
      filasConError: filasConError.size,
      piezas: nuevos.reduce((s, p) => s + p.stock, 0),
      valorCosto: centavos(nuevos.reduce((s, p) => s + p.stock * (p.costo_unitario ?? 0), 0)),
      valorVenta: centavos(nuevos.reduce((s, p) => s + p.stock * p.precio_venta, 0)),
      stands: nuevos.filter((p) => p.es_grupal === true || (p.es_grupal === null && CATEGORIAS[p.codigo.slice(0, 3) as keyof typeof CATEGORIAS]?.stand)).length,
      individuales: nuevos.filter((p) => p.es_grupal === false || (p.es_grupal === null && !CATEGORIAS[p.codigo.slice(0, 3) as keyof typeof CATEGORIAS]?.stand)).length,
      fotosReferenciadas: nuevos.reduce((s, p) => s + p.fotos.length, 0),
      ventasValidas: ventas.length,
      errores,
      advertencias: problemas.length - errores,
    },
  };
}

function error(problemas: Problema[], hoja: Problema["hoja"], fila: number, codigo: string | undefined, columna: string, mensaje: string) {
  problemas.push({ hoja, fila, codigo, columna, severidad: "error", mensaje });
}

function advertir(problemas: Problema[], hoja: Problema["hoja"], fila: number, codigo: string | undefined, columna: string, mensaje: string) {
  problemas.push({ hoja, fila, codigo, columna, severidad: "advertencia", mensaje });
}

function validarProducto(
  { fila, celdas }: FilaExcel,
  problemas: Problema[],
  existentes: ReadonlySet<string>,
): ProductoImportable | null {
  const H = "Inventario" as const;
  let ok = true;

  // Código
  const codigoOriginal = texto(celdas.codigo);
  if (!codigoOriginal) {
    error(problemas, H, fila, undefined, "Código", "Falta el código.");
    return null;
  }
  let codigo = codigoOriginal.toUpperCase();
  if (!esCodigoValido(codigo)) {
    const corregido = normalizarCodigo(codigoOriginal);
    if (!corregido) {
      error(problemas, H, fila, codigoOriginal, "Código",
        `"${codigoOriginal}" no es un código válido (formato: ARE-001, ARE-1000 o ARE-003-VE).`);
      return null;
    }
    advertir(problemas, H, fila, corregido, "Código", `Se corrigió el código "${codigoOriginal}" → ${corregido}.`);
    codigo = corregido;
  }

  const prefijo = codigo.slice(0, 3);
  if (!esPrefijo(prefijo)) {
    error(problemas, H, fila, codigo, "Código", `${prefijo} no es una categoría conocida.`);
    return null;
  }

  const categoriaTexto = texto(celdas.categoria);
  if (categoriaTexto && clave(categoriaTexto) !== clave(CATEGORIAS[prefijo].nombre)) {
    advertir(problemas, H, fila, codigo, "Categoría",
      `La categoría dice "${categoriaTexto}", pero el código es de ${CATEGORIAS[prefijo].nombre}. Se usa ${CATEGORIAS[prefijo].nombre}.`);
  }

  // Nombre
  let nombre = texto(celdas.nombre);
  if (!nombre) {
    nombre = `${CATEGORIAS[prefijo].nombre} ${codigo}`;
    advertir(problemas, H, fila, codigo, "Producto",
      `Sin nombre: se importa como "${nombre}". Cámbialo después en Productos.`);
  }

  // Precio y costo
  const precio = numero(celdas.precio);
  if (precio === null || Number.isNaN(precio) || precio < 0) {
    error(problemas, H, fila, codigo, "Precio venta",
      precio === null ? "Falta el precio de venta." : `El precio "${celdas.precio}" no es válido.`);
    ok = false;
  } else if (precio === 0) {
    advertir(problemas, H, fila, codigo, "Precio venta", "El precio de venta es $0.");
  }

  let costo = numero(celdas.costo);
  if (costo === null) {
    advertir(problemas, H, fila, codigo, "Costo unitario", "No tiene costo: no se podrá calcular su margen.");
  } else if (Number.isNaN(costo) || costo < 0) {
    advertir(problemas, H, fila, codigo, "Costo unitario", `El costo "${celdas.costo}" no es válido; se deja vacío.`);
    costo = null;
  }

  // Stock
  const stockCelda = numero(celdas.stock);
  let stock = 0;
  if (stockCelda === null) {
    advertir(problemas, H, fila, codigo, "Stock actual", "Stock vacío: se importa con 0.");
  } else if (Number.isNaN(stockCelda) || !Number.isInteger(stockCelda) || stockCelda < 0) {
    error(problemas, H, fila, codigo, "Stock actual", `El stock "${celdas.stock}" debe ser un número entero de 0 o más.`);
    ok = false;
  } else {
    stock = stockCelda;
  }

  const ingresado = numero(celdas.ingresado);
  const vendidas = numero(celdas.vendidas) ?? 0;
  if (ingresado !== null && !Number.isNaN(ingresado) && !Number.isNaN(vendidas) && stockCelda !== null && ingresado - vendidas !== stockCelda) {
    advertir(problemas, H, fila, codigo, "Stock actual",
      `Total ingresado (${ingresado}) − Vendidas (${vendidas}) no da el Stock actual (${stockCelda}). Se usa el Stock actual.`);
  }

  // Etiqueta → stand / individual
  const etiqueta = clave(celdas.etiqueta);
  let esGrupal: boolean | null = null;
  if (etiqueta === "stand") esGrupal = true;
  else if (etiqueta === "individual") esGrupal = false;
  else {
    const porDefecto = CATEGORIAS[prefijo].stand ? "Stand" : "Individual";
    advertir(problemas, H, fila, codigo, "Etiqueta",
      etiqueta
        ? `Etiqueta "${texto(celdas.etiqueta)}" no reconocida (Individual o Stand). Se usa ${porDefecto} por la categoría.`
        : `Sin etiqueta: se usa ${porDefecto} por la categoría.`);
  }

  // Origen
  const origenTexto = texto(celdas.origen);
  const origen = origenTexto ? (ORIGENES[clave(origenTexto)] ?? null) : null;
  if (origenTexto && !origen) {
    advertir(problemas, H, fila, codigo, "Origen", `Origen "${origenTexto}" no reconocido (Hecha a mano o Comprada); se deja vacío.`);
  }

  // Fecha de ingreso
  const fechaIngreso = fecha(celdas.fecha_ingreso);
  if (fechaIngreso === "invalida") {
    advertir(problemas, H, fila, codigo, "Fecha ingreso", `Fecha "${celdas.fecha_ingreso}" no reconocida; se deja vacía.`);
  }

  // Fotos y publicación
  let fotos = separarFotos(texto(celdas.foto));
  const catalogo = clave(celdas.catalogo);
  let publicar = false;
  if (catalogo === "si") {
    publicar = true;
    if (fotos.length === 0) {
      advertir(problemas, H, fila, codigo, "En catálogo web", 'Dice "Sí" pero no tiene fotos: no saldrá en la web hasta que tenga una.');
    }
  } else if (catalogo === "sin foto") {
    if (fotos.length > 0) {
      advertir(problemas, H, fila, codigo, "Foto", 'Dice "Sin foto" pero la columna Foto tiene archivos: se ignoran.');
      fotos = [];
    }
  } else if (catalogo === "revisar") {
    if (fotos.length > 0) advertir(problemas, H, fila, codigo, "En catálogo web", '"Revisar": las fotos se suben sin publicar.');
  } else if (catalogo !== "no") {
    if (fotos.length > 0) {
      advertir(problemas, H, fila, codigo, "En catálogo web",
        catalogo ? `Valor "${texto(celdas.catalogo)}" no reconocido: las fotos se suben sin publicar.` : "Vacío: las fotos se suben sin publicar.");
    }
  }
  for (const foto of fotos) {
    if (!foto.toUpperCase().startsWith(codigo)) {
      advertir(problemas, H, fila, codigo, "Foto", `La foto "${foto}" no empieza con el código ${codigo}. ¿Es de este producto?`);
    }
  }

  if (!ok) return null;

  const descripcion = texto(celdas.descripcion);
  const modelo = texto(celdas.modelo);
  // Ya existe: se omite al importar (el resumen lo cuenta; no es un aviso por fila).
  const yaExiste = existentes.has(codigo);

  return {
    fila,
    codigo,
    nombre: nombre!,
    precio_venta: centavos(precio!),
    costo_unitario: costo === null ? null : centavos(costo),
    stock,
    es_grupal: esGrupal,
    origen,
    proveedor: texto(celdas.proveedor),
    fecha_ingreso: fechaIngreso === "invalida" ? null : fechaIngreso,
    notas: texto(celdas.notas),
    descripcion,
    modelo,
    modelo_slug: modelo ? slug(modelo) || null : null,
    tipo_piedra: tipoPiedra(descripcion),
    fotos,
    publicar_fotos: publicar,
    ya_existe: yaExiste,
  };
}

function validarVenta(
  { fila, celdas }: FilaExcel,
  problemas: Problema[],
  productos: Map<string, ProductoImportable>,
  existentes: ReadonlySet<string>,
  hoy: string | undefined,
): VentaImportable | null {
  const H = "Ventas" as const;
  const codigo = normalizarCodigo(texto(celdas.codigo) ?? "") ?? texto(celdas.codigo)?.toUpperCase();
  let ok = true;

  const f = fecha(celdas.fecha);
  if (f === null || f === "invalida") {
    error(problemas, H, fila, codigo, "Fecha", f === null ? "Falta la fecha." : `Fecha "${celdas.fecha}" no reconocida.`);
    ok = false;
  } else if (hoy && f > hoy) {
    error(problemas, H, fila, codigo, "Fecha", `La fecha ${f} es futura.`);
    ok = false;
  }

  const producto = codigo ? productos.get(codigo) : undefined;
  if (!codigo) {
    error(problemas, H, fila, undefined, "Código", "Falta el código.");
    return null;
  }
  if (!producto) {
    error(problemas, H, fila, codigo, "Código",
      existentes.has(codigo)
        ? `${codigo} ya existía en el sistema: solo se importan ventas de productos nuevos de este archivo.`
        : `${codigo} no está en la hoja Inventario (o tiene errores).`);
    return null;
  }
  if (producto.ya_existe) {
    advertir(problemas, H, fila, codigo, "Código", `${codigo} ya existe en el sistema: esta venta se omite.`);
    return null;
  }

  const cantidad = numero(celdas.cantidad);
  if (cantidad === null || Number.isNaN(cantidad) || !Number.isInteger(cantidad) || cantidad <= 0) {
    error(problemas, H, fila, codigo, "Cantidad", `La cantidad "${celdas.cantidad ?? ""}" debe ser un entero mayor que 0.`);
    ok = false;
  }

  let precio = numero(celdas.precio);
  if (precio === null) {
    precio = producto.precio_venta;
    advertir(problemas, H, fila, codigo, "Precio unit.", `Sin precio: se usa el precio de venta ($${precio}).`);
  } else if (Number.isNaN(precio) || precio < 0) {
    error(problemas, H, fila, codigo, "Precio unit.", `El precio "${celdas.precio}" no es válido.`);
    ok = false;
  }

  let descuento = numero(celdas.descuento) ?? 0;
  if (Number.isNaN(descuento) || descuento < 0) {
    error(problemas, H, fila, codigo, "Descuento", `El descuento "${celdas.descuento}" no es válido.`);
    ok = false;
  }

  if (!ok) return null;

  const subtotal = centavos(cantidad! * precio!);
  descuento = centavos(descuento);
  let total = numero(celdas.total);
  if (total === null) {
    total = centavos(subtotal - descuento);
  } else if (Number.isNaN(total) || total < 0) {
    error(problemas, H, fila, codigo, "Total", `El total "${celdas.total}" no es válido.`);
    return null;
  } else {
    total = centavos(total);
    if (Math.abs(subtotal - descuento - total) >= 0.005) {
      if (total <= subtotal) {
        advertir(problemas, H, fila, codigo, "Total",
          `Cantidad × precio − descuento no da el total ($${total}); se toma el total y el descuento queda en $${centavos(subtotal - total)}.`);
        descuento = centavos(subtotal - total);
      } else {
        error(problemas, H, fila, codigo, "Total", `El total ($${total}) es mayor que cantidad × precio ($${subtotal}).`);
        return null;
      }
    }
  }
  if (descuento > subtotal) {
    error(problemas, H, fila, codigo, "Descuento", "El descuento es mayor que el total de la venta.");
    return null;
  }

  const metodoTexto = texto(celdas.metodo);
  let metodo = metodoTexto ? METODOS[clave(metodoTexto)] : undefined;
  if (!metodo) {
    if (metodoTexto) advertir(problemas, H, fila, codigo, "Método de pago", `Método "${metodoTexto}" no reconocido: se usa "Otro".`);
    metodo = "otro";
  }

  const canalTexto = texto(celdas.canal);
  let canal = canalTexto ? CANALES[clave(canalTexto)] : "local";
  if (!canal) {
    advertir(problemas, H, fila, codigo, "Canal", `Canal "${canalTexto}" no reconocido: se usa "Otro".`);
    canal = "otro";
  }

  return {
    fila,
    fecha: f as string,
    codigo,
    cantidad: cantidad!,
    precio_unitario: centavos(precio!),
    descuento,
    total,
    metodo,
    canal,
    nota: texto(celdas.nota),
  };
}

/** Lo que se manda a importar_inventario: solo productos nuevos y sin campos de la UI. */
export function cargaParaImportar(resultado: ResultadoValidacion) {
  const productos = resultado.productos
    .filter((p) => !p.ya_existe)
    .map((p) => ({
      codigo: p.codigo,
      nombre: p.nombre,
      precio_venta: p.precio_venta,
      costo_unitario: p.costo_unitario,
      stock: p.stock,
      es_grupal: p.es_grupal,
      origen: p.origen,
      proveedor: p.proveedor,
      fecha_ingreso: p.fecha_ingreso,
      notas: p.notas,
      descripcion: p.descripcion,
      modelo: p.modelo,
      modelo_slug: p.modelo_slug,
      tipo_piedra: p.tipo_piedra,
    }));
  const ventas = resultado.ventas.map((v) => ({
    fecha: v.fecha,
    codigo: v.codigo,
    cantidad: v.cantidad,
    precio_unitario: v.precio_unitario,
    descuento: v.descuento,
    total: v.total,
    metodo: v.metodo,
    canal: v.canal,
    nota: v.nota,
  }));
  return { productos, ventas };
}
