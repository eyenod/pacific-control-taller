import { describe, expect, it } from "vitest";
import { leerHojaCotizacion, verificarVariante } from "@/lib/importacion/cotizaciones";

// Estructura de la plantilla histórica (números de la hoja del 1166; sin datos del cliente).
const f = (formula: string, result: number) => ({ formula, result });
const HOJA: unknown[][] = [
  ["REPISA SIMPLE"],
  ["CANT ", "U.D", "DESCRIPCION ", "PRECIO DE UNIDAD", "TOTAL "],
  [1, "pz", "Triplay", 950, f("A3*D3", 950)],
  [2, "lts", "Barniz", 550, f("A4*D4", 1100)],
  [null, null, "TOTAL DE MATERIALES ", "TOTAL DE MATERIALES ", f("SUM(E3:E4)", 2050)],
  [null, null, "CONSUMIBLES ", 0.1, f("E5*D6", 205)],
  [null, null, "GASTOS ADMINISTRATIVOS ", 0.15, f("E5*D7", 307.5)],
  [],
  [8, 8, "Instalacion", 320, f("A9*D9", 2560)],
  [1, 1, "Visitas a Tiendas", 500, f("A10*D10", 500)],
  ["Mano de Obra", "Mano de Obra", "Mano de Obra", 2500, 2500],
  [],
  [null, null, "Subtotal ", null, f("E5+E6+E7+E9+E10+D11", 8122.5)],
  [null, null, "Descuento ", 0, f("E13*D14", 0)],
  [null, null, "I.V.A", 0.16, f("(E13-E14)*D15", 1299.6000000000001)],
  [null, null, "Manipulacion y Envio", null, 800],
  [null, null, "TOTAL A PAGAR ", null, f("E13+E15+E16", 10222.1)],
];

describe("cotizaciones históricas", () => {
  it("el motor reproduce al centavo la hoja del 1166 ($10,222.10)", () => {
    const [v] = leerHojaCotizacion(HOJA, "1166");
    expect(v.titulo).toBe("REPISA SIMPLE");
    const r = verificarVariante(v);
    expect(r).toMatchObject({ cuadraSubtotal: true, cuadraTotal: true, lineasQueNoCuadran: 0, ivaPct: 16 });
  });

  it("señala renglones donde cantidad × precio no da el importe escrito", () => {
    const hoja = HOJA.map((fila, i) => (i === 3 ? [2, "lts", "Barniz", 550, 1000] : fila));
    expect(verificarVariante(leerHojaCotizacion(hoja, "x")[0]).lineasQueNoCuadran).toBe(1);
  });
});
