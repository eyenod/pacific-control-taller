import { describe, expect, it } from "vitest";
import { calcularPagos, redactarContrato, type DatosContrato } from "@/lib/contratos/redaccion";

// Mismos números que el contrato 1148.F (sin datos del cliente).
const base: DatosContrato = {
  partidas: [{ folioCotizacion: "1148.F cot", titulo: "Renovación de cocina en parota", descripcion: "Puertas y frentes lisos.", total: 7187750 }],
  esquema: "60/40",
  porcentajes: [],
  apartado: false,
  formaPago: "transferencia",
  plazo: { semanas: 5, dias: 0 },
  fechaFirma: "2026-11-11",
  fechaLimiteAnticipo: "2026-11-11",
  entregaManual: null,
  entrega: "con_instalacion",
  materialCliente: false,
  fase: null,
};
const cliente = { nombre: "CLIENTE DE PRUEBA", domicilio: "Calle Falsa 123, Puerto Vallarta, Jalisco" };
const proveedor = {
  nombre: "Pacific WoodWorks", representante: "Representante de prueba", rfc: "XAXX010101000",
  domicilio: "Domicilio de prueba", telefono: "", correo: "", ciudad: "Puerto Vallarta, Jalisco",
};
const texto = (r: ReturnType<typeof redactarContrato>) =>
  r.clausulas.flatMap((c) => [c.titulo, ...c.parrafos.flatMap((p) => (typeof p === "string" ? [p] : p.lista))]).join("\n");

describe("contrato", () => {
  it("reproduce los montos y fechas del 1148.F", () => {
    const r = redactarContrato(base, cliente, proveedor);
    expect(r.pagos.map((p) => p.monto)).toEqual([4312650, 2875100]);
    expect(r.entrega).toBe("2026-12-16");
    const t = texto(r);
    expect(t).toContain("$71,877.50 MXN (setenta y un mil ochocientos setenta y siete pesos 50/100 moneda nacional)");
    expect(t).toContain("$43,126.50 MXN (cuarenta y tres mil ciento veintiséis pesos 50/100 moneda nacional)");
    expect(t).toContain("$28,751.00 MXN (veintiocho mil setecientos cincuenta y un pesos 00/100 moneda nacional)");
    expect(t).toContain("cinco (5) semanas, equivalentes a treinta y cinco días naturales");
    expect(t).toContain("a más tardar el miércoles 16 de diciembre de 2026");
    expect(t).not.toMatch(/12 de noviembre/); // una sola fecha límite
    expect(t).not.toMatch(/PROOVEDOR/);
    expect(r.clausulas.map((c) => c.titulo.split(" – ")[0])).toEqual(["PRIMERA", "SEGUNDA", "TERCERA", "CUARTA", "QUINTA", "SEXTA", "SÉPTIMA"]);
    expect(r.cierre).toContain("a los 11 días del mes de noviembre del año 2026");
  });

  it("tres pagos: suman el total y marcan la redacción como propuesta", () => {
    const d = { ...base, esquema: "50/30/20" as const, plazo: { semanas: 8, dias: 0 } };
    const pagos = calcularPagos(d);
    expect(pagos.map((p) => p.pct)).toEqual([50, 30, 20]);
    expect(pagos.reduce((s, p) => s + p.monto, 0)).toBe(7187750);
    expect(pagos[1].cuando).toContain("miércoles 9 de diciembre de 2026"); // 11 nov + 28 días (mitad de 8 semanas)
    const r = redactarContrato(d, cliente, proveedor);
    expect(r.clausulas.find((c) => c.titulo.includes("FORMA DE PAGO"))?.propuesta).toBe(true);
  });

  it("apartado, material del cliente, solo entrega y fase", () => {
    const r = redactarContrato({ ...base, apartado: true, materialCliente: true, entrega: "solo_entrega" }, cliente, proveedor);
    const t = texto(r);
    expect(r.clausulas[2].titulo).toBe("TERCERA – APARTADO DE FECHA");
    expect(r.clausulas[2].propuesta).toBe(true);
    expect(t).toContain("$14,375.50 MXN"); // 20 % de apartado
    expect(t).toContain("no cuentan con garantía");
    expect(r.introduccion).toContain("Fabricación y Entrega");
    expect(t).not.toContain("y/o instalación del proyecto a más tardar");
  });

  it("fecha cambiada por Omar manda sobre la calculada", () => {
    const r = redactarContrato({ ...base, entregaManual: { fecha: "2026-12-18", motivo: "Vacaciones del taller" } }, cliente, proveedor);
    expect(texto(r)).toContain("viernes 18 de diciembre de 2026");
  });
});
