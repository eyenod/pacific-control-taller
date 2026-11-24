/**
 * Pruebas de aceptación del plan (etapa 2) con los números reales de los contratos 1148.F y 1166.
 * Sin datos de clientes: solo montos, fechas y plazos.
 */
import { describe, expect, it } from "vitest";
import { calcularPagos, redactarContrato, type DatosContrato } from "@/lib/contratos/redaccion";
import { porcentajeDe } from "@/lib/dinero";
import { montoEnLetra } from "@/lib/letra";
import { fechaEntrega, fechaLarga, diasNaturales, plazoEnTexto } from "@/lib/fechas";

const contrato = (total: number, plazo: { semanas: number; dias: number }, limite: string): DatosContrato => ({
  partidas: [{ folioCotizacion: "X cot", titulo: "Objeto", descripcion: "", total }],
  esquema: "60/40", porcentajes: [], apartado: false, formaPago: "transferencia", plazo,
  fechaFirma: limite, fechaLimiteAnticipo: limite, entregaManual: null, entrega: "con_instalacion", materialCliente: false, fase: null,
});

describe("aceptación etapa 2", () => {
  it("1148.F: pago de $44,000 sobre $71,877.50 → 61.2 % y saldo $27,877.50", () => {
    expect(porcentajeDe(4400000, 7187750)).toBe(61.2);
    expect(7187750 - 4400000).toBe(2787750);
  });

  it("1166: 60/40 de $10,222.10 → $6,133.26 y $4,088.84 (el contrato a mano decía $6,133.16 y $5,111.06, que no suman el total)", () => {
    const pagos = calcularPagos(contrato(1022210, { semanas: 2, dias: 3 }, "2026-11-19"));
    expect(pagos.map((p) => p.monto)).toEqual([613326, 408884]);
    expect(pagos[0].monto + pagos[1].monto).toBe(1022210);
  });

  it("1166: dos semanas y tres días son 17 días naturales; la entrega cuadra con el plazo (el documento a mano decía 18 días y 2027)", () => {
    const plazo = { semanas: 2, dias: 3 };
    expect(diasNaturales(plazo)).toBe(17);
    expect(plazoEnTexto(plazo)).toBe("dos (2) semanas y tres (3) días");
    expect(fechaLarga(fechaEntrega("2026-11-19", plazo))).toBe("domingo 6 de diciembre de 2026");
  });

  it("la letra siempre sale del número", () => {
    expect(montoEnLetra(1022210)).toBe("diez mil doscientos veintidós pesos 10/100 moneda nacional");
    const r = redactarContrato(contrato(1022210, { semanas: 2, dias: 3 }, "2026-11-19"), { nombre: "C", domicilio: "D" },
      { nombre: "P", representante: "R", rfc: "X", domicilio: "D", telefono: "", correo: "", ciudad: "Puerto Vallarta, Jalisco" });
    const texto = JSON.stringify(r.clausulas);
    expect(texto).toContain("$10,222.10 MXN (diez mil doscientos veintidós pesos 10/100 moneda nacional)");
    expect(texto).not.toContain("veinte y dos");
  });
});
