import { describe, expect, it } from "vitest";
import { leerHojaMaestro } from "@/lib/importacion/maestro";
import { guardarImportacion } from "@/lib/importacion/guardar";
import { abrirBase } from "@/lib/db";

// Datos ficticios que imitan las mañas reales del maestro (nada de clientes reales).
const ENC_2026 = [
  "# CONTRATO", "NOMBRE", "FECHA DE COTIZACION", "DESCRIPCION", "FECHA DE ANTICIPO",
  "TOTAL A PAGAR", "CANT. DE ANTICIPO", "FECHA DE ENTREGA ESTIMADA", "FECHA DE ENTREGA FINAL", "Comissiones", null,
];
const HOJA_2026: unknown[][] = [
  ["RESUMEN"],
  ENC_2026,
  ["OCTUBRE"],
  ["1101", "Ana Prueba", "3 de Octubre", "Cocina", "10/10/2026", 100000, 60000, "21 de Noviembre 2026", "20 Nov 2026", 3000, "ENTREGADO"],
  ["1102-1102.2", "Beto Ficticio", "5-Oct", "Closet y buró", null, "$45,000.00", null, null, null, null, null],
  [null, null, null, "con cajonera", null, null, null, null, null, null, null],
  ["1103", "Carla Demo", "7/10/2026", "Mesa", "8/10/2026", 30000, 40000, "1/10/2026", null, 500, "pausado por cliente"],
  ["1104", null, null, null, null, null, null, null, null, null, null],
  ["1103", "Daniel Otro", "9/10/2026", "Repisa", null, "ver chat con IA: total aprox 12 mil", null, null, null, null, null],
  ["1105 FASE 1", "Ana Prueba", "12 oct", "Baño", null, 20000, null, null, null, null, null],
  ["106", "Eva Muestra", "13 oct", "Puerta", null, 9000, null, null, null, null, null],
  ["1107", "Fer Ensayo", "14 oct", "Banca", null, 8000, null, null, null, null, null],
];

describe("importación del maestro", () => {
  const r = leerHojaMaestro(HOJA_2026, "2026", 2026);
  const tipos = r.avisos.map((a) => a.tipo);
  const porNumero = (n: number) => r.proyectos.filter((p) => p.folio.proyecto === n);

  it("salta separadores de mes, folios vacíos y une continuaciones", () => {
    expect(r.proyectos.map((p) => p.folio.proyecto)).toEqual([1101, 1102, 1103, 1103, 1105, 1106, 1107]);
    expect(porNumero(1102)[0].descripcion).toBe("Closet y buró con cajonera");
    expect(tipos).toContain("folio_vacio");
    expect(tipos).toContain("continuacion");
  });

  it("lee montos, fechas y etapas", () => {
    const a = porNumero(1101)[0];
    expect(a.total).toBe(10000000);
    expect(a.fechaAnticipo).toBe("2026-10-10");
    expect(a.entregaReal).toBe("2026-11-20");
    expect(a.etapa).toBe("entregado");
    expect(porNumero(1102)[0].total).toBe(4500000);
    expect(porNumero(1102)[0].folio.partidas).toEqual([1, 2]);
    expect(porNumero(1102)[0].etapa).toBe("cotizado");
    expect(porNumero(1103)[0].etapa).toBe("pausado");
    expect(porNumero(1105)[0].folio.fase).toBe(1);
  });

  it("señala lo que hay que revisar sin corregirlo en silencio", () => {
    expect(tipos).toContain("anticipo_mayor"); // 1103: 40,000 sobre 30,000
    expect(tipos).toContain("fechas"); // 1103: entrega antes del anticipo
    expect(tipos).toContain("comision"); // 1103: 500 no es 3 %
    expect(tipos).toContain("monto"); // texto en la celda de total
    expect(r.avisos.find((a) => a.tipo === "folio_repetido")?.detalle).toMatch(/otro cliente/);
    expect(porNumero(1106)[0].folio.corregidoDe).toBe(106);
    expect(r.avisos.filter((a) => a.numero === 1101 && a.tipo !== "fecha")).toEqual([]); // la comisión de 1101 sí es 3 %
  });

  it("lee la hoja 2025 con su propio orden de columnas", () => {
    const h = leerHojaMaestro(
      [
        ["NOMBRE", "# CONTRATO", "FECHA DE SOLICITUD", "DESCRIPCION", "FECHA DE ENTREGA", null, "SEMAFORO"],
        ["Gina Prueba", "1500", "2 de marzo", "Librero", "30 de abril", "listo", "terminado"],
      ],
      "2025",
      2025,
    );
    const p = h.proyectos[0];
    expect(p.folio.proyecto).toBe(1500);
    expect(p.fechaCotizacion).toBe("2025-03-02");
    expect(p.entregaEstimada).toBe("2025-04-30");
    expect(p.etapa).toBe("terminado");
  });

  it("guarda en la base y se puede repetir sin duplicar", () => {
    const db = abrirBase(":memory:");
    guardarImportacion(db, [r]);
    const resumen = guardarImportacion(db, [r]);
    expect(resumen.proyectos).toBe(7);
    expect(resumen.clientes).toBe(6); // Ana Prueba aparece dos veces
    const { n } = db.prepare("SELECT count(*) AS n FROM proyectos").get() as { n: number };
    expect(n).toBe(7);
  });
});

describe("colores del maestro", () => {
  const fila = (folio: string) => [folio, "Cliente Demo", "1/10/2026", "Mueble", null, 1000, null, null, null, null, null];
  it("2026: rojo cancelado, verde finalizado, amarillo en proceso (Omar, 23 nov)", () => {
    const r = leerHojaMaestro([ENC_2026, fila("1201"), fila("1202"), fila("1203"), fila("1204")], "2026", 2026,
      [null, "FFFF0000", "FF00FF00", "FFFFFF00", "FFFCE5CD"]);
    expect(r.proyectos.map((p) => p.etapa)).toEqual(["cancelado", "entregado", "en_produccion", "cotizado"]);
    expect(r.avisos.find((a) => a.tipo === "color_sin_leyenda")?.detalle).toMatch(/FCE5CD/);
  });
});
