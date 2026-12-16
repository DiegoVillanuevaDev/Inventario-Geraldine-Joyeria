import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { libroRespaldo } from "../respaldo/respaldo";
import { csv, fechaExcel, hojaInventario, hojaMovimientos, hojasVentas, libroXlsx, type ProductoExportar, type VentaExportar } from "./hojas";

const venta: VentaExportar = {
  numero: 15,
  fecha: "2026-12-14T03:30:00Z", // 13 dic, 9:30 p. m. en El Salvador
  subtotal: "30.00",
  descuento_total: "2.00",
  total: "28.00",
  estado: "completada",
  origen: "pos",
  canal: "local",
  nota: null,
  motivo_anulacion: null,
  venta_items: [
    { codigo: "ARE-001", nombre: "Aretes, \"cisne\"", cantidad: 2, precio_unitario: "10.00", costo_unitario: "4.00", descuento: "2.00", total_linea: "18.00" },
    { codigo: "COL-002", nombre: "Collar", cantidad: 1, precio_unitario: "10.00", costo_unitario: null, descuento: "0", total_linea: "10.00" },
  ],
  venta_pagos: [
    { metodo: "efectivo", monto: "20.00" },
    { metodo: "transferencia", monto: "8.00" },
  ],
};

describe("fechas", () => {
  it("usa la hora de El Salvador sin importar la zona del equipo", () => {
    const f = fechaExcel("2026-12-14T03:30:00Z")!;
    expect([f.getFullYear(), f.getMonth() + 1, f.getDate(), f.getHours(), f.getMinutes()]).toEqual([2026, 12, 13, 21, 30]);
    expect(fechaExcel(null)).toBeNull();
  });
});

describe("ventas", () => {
  it("una fila por venta y una por producto, con ganancia si hay costo", () => {
    const [porVenta, detalle] = hojasVentas([venta]);
    expect(porVenta.filas[0]).toMatchObject({ "Venta #": 15, Total: 28, Descuento: 2, Piezas: 3, Pago: "Efectivo 20.00 + Transferencia 8.00", Estado: "Completada" });
    expect(porVenta.filas[0]).toMatchObject({ Origen: "Punto de venta", Canal: "En tienda" });
    expect(hojasVentas([{ ...venta, origen: "apartado", canal: "web" }])[0].filas[0]).toMatchObject({ Origen: "Apartado web", Canal: "Web" });
    expect(detalle.filas).toHaveLength(2);
    expect(detalle.filas[0]).toMatchObject({ Código: "ARE-001", Total: 18, Ganancia: 10 });
    expect(detalle.filas[1].Ganancia).toBeNull();
  });
});

describe("archivos", () => {
  it("xlsx con formato de dinero y fecha, legible de vuelta", () => {
    const bytes = libroXlsx(hojasVentas([venta]));
    const libro = XLSX.read(bytes, { type: "array", cellDates: true, cellNF: true });
    expect(libro.SheetNames).toEqual(["Ventas", "Productos vendidos"]);
    const ws = libro.Sheets.Ventas;
    expect(ws.E2.v).toBe(28);
    expect(ws.E2.z).toContain("$");
    expect(ws.B2.t).toBe("d");
    expect(ws["!autofilter"]).toBeDefined();
  });

  it("csv con BOM, comillas escapadas y fecha como texto", () => {
    const texto = csv(hojasVentas([venta])[1]);
    expect(texto.startsWith("﻿Venta #,Fecha,Código")).toBe(true);
    expect(texto).toContain('"Aretes, ""cisne"""');
    expect(texto).toContain("2026-12-13 21:30");
  });

  it("hoja vacía no rompe", () => {
    const libro = XLSX.read(libroXlsx([hojaMovimientos([])]), { type: "array" });
    expect(libro.SheetNames).toEqual(["Movimientos"]);
  });

  it("inventario: valor a costo y a precio con el stock", () => {
    const p: ProductoExportar = {
      codigo: "ARE-001", nombre: "Aretes", categoria_nombre: "Aretes", modelo_nombre: null, color: null, es_grupal: false,
      precio_venta: "12.50", costo_unitario: "5", stock_fisico: 3, disponible: 3, stock_minimo: 1, proveedor_nombre: null,
      material: null, tipo_piedra: "circonia", piedra_nombre: "rosa", origen: "comprada", estado: "activo", visible_web: true,
      fotos_total: 2, fecha_ingreso: "2026-11-02",
    };
    expect(hojaInventario([p]).filas[0]).toMatchObject({ "Valor a costo": 15, "Valor a precio": 37.5, Piedra: "Circonia · rosa", Tipo: "Pieza" });
  });
});

describe("respaldo completo", () => {
  it("una hoja por tabla más Léeme; JSON como texto y celdas largas recortadas", async () => {
    const bytes = await libroRespaldo([
      { tabla: "configuracion", filas: [{ clave: "meta_mensual", valor: { monto: 2000 } }] },
      { tabla: "importaciones", filas: [{ id: "x", errores: "a".repeat(40000) }] },
      { tabla: "perfiles", filas: [] },
    ]);
    const libro = XLSX.read(bytes, { type: "array" });
    expect(libro.SheetNames).toEqual(["Léeme", "configuracion", "importaciones", "perfiles", "Restaurar"]);
    expect(libro.Sheets.configuracion.B2.v).toBe('{"monto":2000}');
    expect(String(libro.Sheets.importaciones.B2.v)).toMatch(/recortado\]$/);
    expect(libro.Sheets.Léeme.B5.v).toBe(1);
  });
});
