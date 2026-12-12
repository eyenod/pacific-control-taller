import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { leerHojaMaestro } from "@/lib/importacion/maestro";
import { guardarImportacion } from "@/lib/importacion/guardar";
import { abrirBorrador, cotizacionesDe } from "@/lib/cotizacion/documentos";
import { abrirBorradorContrato, contratosDe } from "@/lib/contratos/documentos";
import { estadoDeCuenta, registrarPago, siguientePago } from "@/lib/pagos/pagos";
import { puedeRegistrar, registrarContratoExterno, registrarCotizacionExterna } from "@/lib/externos";
import { pendientesDeSubir } from "@/lib/entrega/drive";
import type { Usuario } from "@/lib/sesion";

const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };
const ENC = ["# CONTRATO", "NOMBRE", "FECHA DE COTIZACION", "DESCRIPCION", "FECHA DE ANTICIPO", "TOTAL", "ANTICIPO", "ENTREGA ESTIMADA", "ENTREGA FINAL", "COMISION"];

function preparar() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  guardarImportacion(db, [leerHojaMaestro([ENC,
    ["1180", "Cliente Demo", "1/11/2026", "Cocina integral", null, null, null, null, null, null],
    ["1181", "Otro Demo", "2/11/2026", "Clóset", null, "por definir", null, null, null, null],
  ], "2026", 2026)]);
  return db;
}
const id = (db: ReturnType<typeof abrirBase>, n: number) => (db.prepare("SELECT id FROM proyectos WHERE numero = ?").get(n) as { id: number }).id;
const proyecto = (db: ReturnType<typeof abrirBase>, n: number) =>
  db.prepare("SELECT etapa, total_centavos, entrega_estimada FROM proyectos WHERE numero = ?").get(n) as { etapa: string; total_centavos: number; entrega_estimada: string };

describe("cotización y contrato hechos fuera de la app", () => {
  it("cotización subida: queda aprobada con su archivo y deja hacer el contrato en la app", () => {
    const db = preparar();
    const p = id(db, 1180);
    registrarCotizacionExterna(db, p, { archivo: "proyectos/1180/externos/a.pdf", nombreOriginal: "COT 1180.pdf", total: 6_000_000, descripcion: "Cocina" }, leska);
    const [c] = cotizacionesDe(db, p);
    expect(c).toMatchObject({ estado: "aprobado", es_final: 1, total_centavos: 6_000_000 });
    expect(proyecto(db, 1180).total_centavos).toBe(6_000_000);
    expect(puedeRegistrar(db, p)).toEqual({ cotizacion: false, contrato: true });
    expect(() => registrarCotizacionExterna(db, p, { archivo: "x.pdf", nombreOriginal: "x.pdf", total: 1, descripcion: "" }, leska)).toThrow(/ya tiene/);
    // El contrato se puede hacer en la app a partir de ella.
    const borrador = abrirBorradorContrato(db, p, leska);
    expect(contratosDe(db, p).find((x) => x.id === borrador)?.total_centavos).toBe(6_000_000);
  });

  it("contrato firmado sin cotización: desbloquea pagos con el esquema elegido", () => {
    const db = preparar();
    const p = id(db, 1181);
    registrarContratoExterno(db, p, {
      archivo: "proyectos/1181/externos/b.pdf", nombreOriginal: "CONTRATO 1181.pdf", total: 10_000_000, esquema: "50/30/20",
      apartado: false, formaPago: "transferencia", fechaFirma: "2026-11-10", entrega: "2026-12-22",
    }, leska);
    expect(db.prepare("SELECT count(*) AS n FROM avisos_importacion WHERE numero = 1181 AND tipo = 'monto'").get()).toEqual({ n: 0 });
    expect(proyecto(db, 1181)).toMatchObject({ etapa: "contratado", total_centavos: 10_000_000, entrega_estimada: "2026-12-22" });
    const e = estadoDeCuenta(db, p)!;
    expect(e.folioContrato).toBe("1181.F con");
    expect(e.programados.map((x) => x.monto)).toEqual([5_000_000, 3_000_000, 2_000_000]);
    expect(siguientePago(e)).toEqual({ monto: 5_000_000, concepto: "anticipo" });
    // Pago del anticipo que ya se había hecho: con comprobante, sale el recibo y arranca producción.
    const { reciboId } = registrarPago(db, { proyectoId: p, monto: 5_000_000, fecha: "2026-11-10", forma: "transferencia", comprobante: "proyectos/1181/c.jpg" }, leska);
    expect(reciboId).toBeGreaterThan(0);
    expect(proyecto(db, 1181).etapa).toBe("en_produccion");
    expect(estadoDeCuenta(db, p)!.saldo).toBe(5_000_000);
  });

  it("valida lo indispensable", () => {
    const db = preparar();
    const p = id(db, 1181);
    const base = { archivo: "a.pdf", nombreOriginal: "a.pdf", total: 100_000, esquema: "60/40" as const, apartado: false, formaPago: "transferencia" as const, fechaFirma: "2026-11-10", entrega: null };
    expect(() => registrarContratoExterno(db, p, { ...base, total: null }, leska)).toThrow(/total/);
    expect(() => registrarContratoExterno(db, p, { ...base, fechaFirma: "" }, leska)).toThrow(/fecha en que se firmó/);
    expect(() => registrarContratoExterno(db, p, { ...base, entrega: "2026-11-01" }, leska)).toThrow(/antes de la firma/);
    expect(() => registrarContratoExterno(db, p, { ...base, archivo: "" }, leska)).toThrow(/archivo/);
    expect(() => registrarCotizacionExterna(db, p, { archivo: "a.pdf", nombreOriginal: "a.pdf", total: 0, descripcion: "" }, leska)).toThrow(/total/);
  });

  it("sin fecha de entrega se ponen 6 semanas desde la firma", () => {
    const db = preparar();
    const p = id(db, 1181);
    registrarContratoExterno(db, p, { archivo: "a.pdf", nombreOriginal: "a.pdf", total: 100_000, esquema: "60/40", apartado: false, formaPago: "efectivo", fechaFirma: "2026-11-10", entrega: null }, leska);
    expect(proyecto(db, 1181).entrega_estimada).toBe("2026-12-22");
  });

  it("al Drive sube el archivo original con el folio, no un PDF generado", () => {
    const db = preparar();
    registrarCotizacionExterna(db, id(db, 1180), { archivo: "proyectos/1180/externos/a.xlsx", nombreOriginal: "COT.xlsx", total: 100_000, descripcion: "" }, leska);
    const e = pendientesDeSubir(db).find((x) => x.clave.startsWith("doc:"))!;
    expect(e).toMatchObject({ archivo: "1180.F cot.xlsx", ruta: "proyectos/1180/externos/a.xlsx" });
    expect(e.documentoUrl).toBeUndefined();
  });

  it("una versión nueva de una cotización hecha fuera empieza sin el archivo; en el histórico no pide fotos", () => {
    const db = preparar();
    const p = id(db, 1180);
    registrarCotizacionExterna(db, p, { archivo: "a.pdf", nombreOriginal: "a.pdf", total: 100_000, descripcion: "Cocina" }, leska);
    const nueva = abrirBorrador(db, p, leska);
    const c = cotizacionesDe(db, p).find((x) => x.id === nueva)!;
    expect("externo" in c.datos).toBe(false);
    expect(c.datos.notas).toBe("Cocina");
    expect(abrirBorrador(db, id(db, 1181), leska)).toBeGreaterThan(0);
  });
});
