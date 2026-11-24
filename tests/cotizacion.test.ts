import { describe, expect, it } from "vitest";
import { calcularCotizacion, calcularInversion, verificarCotizacion } from "@/lib/cotizacion/motor";

const base = {
  consumiblesPct: 10,
  administrativosPct: 15,
  ivaPct: 16,
  materiales: [
    { descripcion: "Triplay de parota 18 mm", cantidad: 4, precioUnitario: 185000 },
    { descripcion: "Bisagras cierre lento", cantidad: 12, precioUnitario: 8550 },
    { descripcion: "Laca", cantidad: 2.5, precioUnitario: 61999 },
  ],
};

describe("motor de cotización", () => {
  it("sigue la fórmula de Pacific paso a paso", () => {
    const r = calcularCotizacion({ ...base, instalacion: 300000, manoDeObra: 1200000, envio: 500000 });
    expect(r.materiales).toBe(740000 + 102600 + 154998); // 2.5 × 619.99 = 1,549.975 → 1,549.98
    expect(r.consumibles).toBe(99760); // 10 % de 997,598 centavos, redondeado
    expect(r.administrativos).toBe(149640);
    expect(r.subtotal).toBe(997598 + 99760 + 149640 + 1500000);
    expect(r.iva).toBe(Math.round(r.subtotal * 0.16));
    expect(r.total).toBe(r.subtotal + r.iva + 500000); // el envío no lleva IVA
  });

  it("aplica el descuento antes del IVA", () => {
    const r = calcularCotizacion({ ...base, descuento: 100000 });
    expect(r.baseIva).toBe(r.subtotal - 100000);
    expect(r.iva).toBe(Math.round(r.baseIva * 0.16));
  });

  it("avisa cuando una línea no es cantidad × precio", () => {
    const r = calcularCotizacion({
      ...base,
      materiales: [{ descripcion: "Jaladeras", cantidad: 6, precioUnitario: 12000, importeCapturado: 60000 }],
    });
    expect(r.avisos[0]).toMatch(/Jaladeras/);
  });

  it("verifica una cotización vieja contra el cálculo", () => {
    const bien = calcularCotizacion(base);
    expect(verificarCotizacion(base, { subtotal: bien.subtotal, total: bien.total }).cuadra).toBe(true);
    const mal = verificarCotizacion(base, { subtotal: bien.subtotal + 80000 });
    expect(mal.cuadra).toBe(false);
    expect(mal.diferencias[0].campo).toBe("subtotal");
  });

  it("arma la lámina de inversión de una propuesta grande", () => {
    // Mismas cifras que la propuesta del 23 de noviembre (sin datos del cliente).
    const r = calcularInversion(
      [
        { nombre: "Clósets corredizos", cantidad: 2, precioUnitario: 2360000 },
        { nombre: "Camas Murphy king size", cantidad: 4, precioUnitario: 5332500 },
        { nombre: "Credenzas de parota", cantidad: 4, precioUnitario: 1365625 },
        { nombre: "Marco de puerta", cantidad: 1, precioUnitario: 250000 },
      ],
      16,
      500000,
    );
    expect(r.subtotal).toBe(31762500);
    expect(r.iva).toBe(5082000);
    expect(r.total).toBe(37344500);
  });
});
