import { describe, expect, it } from "vitest";
import { aCentavos, formatoPesos, porcentaje, porcentajeDe, repartir } from "../src/lib/dinero.ts";
import { montoEnLetra, enteroALetras } from "../src/lib/letra.ts";
import { diasNaturales, fechaEntrega, fechaLarga, plazoEnTexto, sumarDias } from "../src/lib/fechas.ts";
import { leerFolioLegado, textoDocumento, textoFolio, textoRecibo } from "../src/lib/folios.ts";
import { leerFecha, leerMonto, mismoCliente } from "../src/lib/importacion/texto.ts";

describe("dinero", () => {
  it("convierte montos escritos como en las hojas", () => {
    expect(aCentavos("$71,877.50")).toBe(7187750);
    expect(aCentavos(39836.78)).toBe(3983678);
    expect(aCentavos("I do not have enough information")).toBeNull();
  });
  it("redondea porcentajes como Excel", () => {
    expect(porcentaje(422650, 15)).toBe(63398); // 633.975 → 633.98
    expect(porcentaje(3504260, 16)).toBe(560682); // 5606.816 → 5606.82
  });
  it("reparte sin perder centavos (lo que falló en el 1166)", () => {
    const [anticipo, saldo] = repartir(1022210, [60, 40]);
    expect(anticipo).toBe(613326);
    expect(saldo).toBe(408884); // el contrato decía $5,111.06
    expect(anticipo + saldo).toBe(1022210);
    expect(repartir(10000001, [50, 30, 20]).reduce((a, b) => a + b, 0)).toBe(10000001);
  });
  it("da el porcentaje real de un pago", () => {
    expect(porcentajeDe(4400000, 7187750)).toBe(61.2);
    expect(formatoPesos(2787750)).toBe("$27,877.50");
  });
});

describe("montos en letra", () => {
  it("coincide con los contratos de noviembre", () => {
    expect(montoEnLetra(7187750)).toBe("setenta y un mil ochocientos setenta y siete pesos 50/100 moneda nacional");
    expect(montoEnLetra(3983678)).toBe("treinta y nueve mil ochocientos treinta y seis pesos 78/100 moneda nacional");
    expect(montoEnLetra(2875100)).toBe("veintiocho mil setecientos cincuenta y un pesos 00/100 moneda nacional");
  });
  it("maneja los casos difíciles del español", () => {
    expect(montoEnLetra(100)).toBe("un peso 00/100 moneda nacional");
    expect(enteroALetras(21000)).toBe("veintiún mil");
    expect(enteroALetras(100)).toBe("cien");
    expect(enteroALetras(101)).toBe("ciento uno");
    expect(enteroALetras(1000)).toBe("mil");
    expect(enteroALetras(115)).toBe("ciento quince");
    expect(montoEnLetra(100000000)).toBe("un millón de pesos 00/100 moneda nacional");
    expect(montoEnLetra(250000000)).toBe("dos millones quinientos mil pesos 00/100 moneda nacional");
    expect(montoEnLetra(19403512)).toBe("ciento noventa y cuatro mil treinta y cinco pesos 12/100 moneda nacional");
  });
});

describe("fechas y plazos", () => {
  it("reproduce la entrega correcta del 1148.F", () => {
    expect(fechaEntrega("2026-11-11", { semanas: 5, dias: 0 })).toBe("2026-12-16");
    expect(fechaLarga("2026-12-16")).toBe("miércoles 16 de diciembre de 2026");
  });
  it("detecta los errores del 1166 y del 1167", () => {
    expect(diasNaturales({ semanas: 2, dias: 3 })).toBe(17); // el contrato decía 18
    expect(fechaLarga(sumarDias("2026-11-19", 18))).toBe("lunes 7 de diciembre de 2026"); // decía "sábado 5 de diciembre de 2027"
    expect(fechaLarga(fechaEntrega("2026-11-17", { semanas: 5, dias: 6 }))).toBe("lunes 28 de diciembre de 2026"); // decía miércoles 23
  });
  it("escribe el plazo como en el contrato", () => {
    expect(plazoEnTexto({ semanas: 5, dias: 6 })).toBe("cinco (5) semanas y seis (6) días");
    expect(plazoEnTexto({ semanas: 1, dias: 1 })).toBe("una (1) semana y un (1) día");
  });
});

describe("folios", () => {
  it("arma los textos nuevos", () => {
    expect(textoFolio({ proyecto: 1148, partida: 1, fase: null })).toBe("1148");
    expect(textoFolio({ proyecto: 1106, partida: 2, fase: null })).toBe("1106-2");
    expect(textoDocumento({ proyecto: 1148, partida: 1, fase: null }, "contrato", "F")).toBe("1148.F con");
    expect(textoDocumento({ proyecto: 1106, partida: 2, fase: null }, "cotizacion", 2)).toBe("1106-2.2 cot");
    expect(textoDocumento({ proyecto: 1167, partida: 1, fase: 1 }, "contrato", null)).toBe("1167 con Fase 1");
    expect(textoRecibo(1148, 1)).toBe("01148-01");
  });
  it("lee los folios escritos a mano", () => {
    expect(leerFolioLegado("1083-1083.3")).toMatchObject({ proyecto: 1083, partidas: [1, 2, 3] });
    expect(leerFolioLegado("1084 - 1084.2")).toMatchObject({ proyecto: 1084, partidas: [1, 2] });
    expect(leerFolioLegado("1103/1103.2")).toMatchObject({ proyecto: 1103, partidas: [1, 2] });
    expect(leerFolioLegado("1148.F")).toMatchObject({ proyecto: 1148, version: "F", partidas: [1] });
    expect(leerFolioLegado(1047.2)).toMatchObject({ proyecto: 1047, partidas: [2], version: null });
    expect(leerFolioLegado("1167-FASE 1")).toMatchObject({ proyecto: 1167, fase: 1 });
    expect(leerFolioLegado("1165/2")).toMatchObject({ proyecto: 1165, partidas: [2] });
  });
  it("distingue versión de partida por la descripción", () => {
    expect(leerFolioLegado("1129.2", { descripcion: "Remodelacion Piso V.2 y V.3" })).toMatchObject({ version: 2, partidas: [1] });
    expect(leerFolioLegado("1062.2", { descripcion: "Restauracion y Barnizado" })).toMatchObject({ version: null, partidas: [2] });
  });
  it("corrige folios de 3 dígitos solo con vecinos que lo confirmen", () => {
    const f = leerFolioLegado("113", { anterior: 1112, siguiente: 114 });
    expect(f).toMatchObject({ proyecto: 1113, corregidoDe: 113 });
    expect(leerFolioLegado("117.2", { descripcion: "bajo escaleras V2", anterior: 1117 })).toMatchObject({ proyecto: 1117, version: 2 });
    expect(leerFolioLegado("113")?.avisos[0]).toMatch(/sin vecinos/);
  });
  it("avisa de formatos desconocidos", () => {
    expect(leerFolioLegado("1130-11-2")?.avisos[0]).toMatch(/no reconocido/);
    expect(leerFolioLegado("")).toBeNull();
  });
});

describe("lectura de textos del histórico", () => {
  it("lee las fechas como las escribe el taller", () => {
    expect(leerFecha("13/Abril?2026", 2026).fecha).toBe("2026-04-13");
    expect(leerFecha("Sabado 30 de Mayo, 2026 ", 2026).fecha).toBe("2026-05-30");
    expect(leerFecha("1 - Enero - 2026", 2026).fecha).toBe("2026-01-01");
    expect(leerFecha("21 - Enero  2026", 2026).fecha).toBe("2026-01-21");
    expect(leerFecha("MARTES 16 DE JUNIO DEL 2026", 2026).fecha).toBe("2026-06-16");
    expect(leerFecha("9-Sep", 2026).fecha).toBe("2026-09-09");
    expect(leerFecha("ENVIADO 2 DE NOV", 2026).fecha).toBe("2026-11-02");
    expect(leerFecha("6/19/2025", 2025).fecha).toBe("2025-06-19");
    expect(leerFecha("2/7/2025", 2025).fecha).toBe("2025-07-02");
    expect(leerFecha("10/23", 2026).fecha).toBe("2026-10-23");
    expect(leerFecha("2-agost-2025", 2025).fecha).toBe("2025-08-02");
    expect(leerFecha("22-25 de Diciembre", 2026).fecha).toBe("2026-12-25");
    expect(leerFecha(new Date(Date.UTC(2026, 1, 2)), 2026).fecha).toBe("2026-02-02");
  });
  it("marca lo que no es fecha o está fuera de rango", () => {
    expect(leerFecha("PENDIENTE", 2026).fecha).toBeNull();
    expect(leerFecha("25-03-2035", 2025).avisos.join()).toMatch(/fuera de rango/);
  });
  it("detecta texto pegado en celdas de monto", () => {
    expect(leerMonto("I do not have enough information in the spreadsheet").aviso).toMatch(/Texto en una celda/);
    expect(leerMonto("$110,250.08").centavos).toBe(11025008);
  });
  it("compara clientes", () => {
    expect(mismoCliente("Yave", "Yave Aguilar")).toBe(true);
    expect(mismoCliente("Sea Wood ", "sea Wood")).toBe(true);
    expect(mismoCliente("Rocio", "Omar Avalos")).toBe(false);
  });
});

import { hoyEnTaller } from "@/lib/fechas";
describe("hora del taller", () => {
  it("a las 7 pm del 23 de noviembre en Vallarta sigue siendo 23, aunque en UTC ya sea 24", () => {
    expect(hoyEnTaller(new Date("2026-11-24T01:10:00Z"))).toBe("2026-11-23");
  });
});
