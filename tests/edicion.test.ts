import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { abrirBase } from "@/lib/db";
import { leerHojaMaestro } from "@/lib/importacion/maestro";
import { guardarImportacion } from "@/lib/importacion/guardar";
import { cambiosDe, descartarAviso, editarProyecto, type DatosEditables } from "@/lib/edicion";
import { exportarMaestro } from "@/lib/exportar-maestro";
import { crearProspecto } from "@/lib/prospectos";
import type { Usuario } from "@/lib/sesion";

const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };
const ENC = ["# CONTRATO", "NOMBRE", "FECHA DE COTIZACION", "DESCRIPCION", "FECHA DE ANTICIPO", "TOTAL", "ANTICIPO", "ENTREGA ESTIMADA", "ENTREGA FINAL", "COMISION"];

function preparar() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  const h = leerHojaMaestro([
    ENC,
    ["1168", "Ray Demo", null, null, null, "por definir", null, null, null, null],
    ["1170", "Ana Demo", "3/10/2026", "Clóset", "5/10/2026", 10000, 20000, null, null, 300],
    ["1171", "Ana Demo", "4/10/2026", "Buró", null, 5000, null, null, null, null],
  ], "2026", 2026);
  guardarImportacion(db, [h]);
  return db;
}
const id = (db: ReturnType<typeof abrirBase>, n: number) => (db.prepare("SELECT id FROM proyectos WHERE numero = ?").get(n) as { id: number }).id;
const avisos = (db: ReturnType<typeof abrirBase>, n: number) =>
  (db.prepare("SELECT id, tipo FROM avisos_importacion WHERE numero = ?").all(n) as Array<{ id: number; tipo: string }>);
const base1168: DatosEditables = {
  cliente: "Ray Demo", descripcion: "", etapa: "cotizado", fechaCotizacion: null, fechaAnticipo: null,
  entregaEstimada: null, entregaReal: null, total: null, comision: null,
};

describe("editar proyectos importados", () => {
  it("guarda, anota en la bitácora y quita el aviso del campo corregido", () => {
    const db = preparar();
    expect(avisos(db, 1168).map((a) => a.tipo)).toContain("monto");
    const cambios = editarProyecto(db, id(db, 1168), { ...base1168, descripcion: "Cocina integral", total: 4_500_000, fechaCotizacion: "2026-11-20" }, leska);
    expect(cambios).toEqual(["Descripción: vacío → Cocina integral", "Solicitud: vacío → 2026-11-20", "Total: vacío → $45,000.00"]);
    const p = db.prepare("SELECT descripcion, total_centavos, fecha_cotizacion FROM proyectos WHERE numero = 1168").get() as Record<string, unknown>;
    expect(p).toEqual({ descripcion: "Cocina integral", total_centavos: 4_500_000, fecha_cotizacion: "2026-11-20" });
    expect(avisos(db, 1168).map((a) => a.tipo)).not.toContain("monto");
    expect(cambiosDe(db, id(db, 1168))[0]).toMatchObject({ evento: "editado", quien: "Leska" });
  });

  it("sin cambios no escribe nada", () => {
    const db = preparar();
    expect(editarProyecto(db, id(db, 1168), base1168, leska)).toEqual([]);
    expect(cambiosDe(db, id(db, 1168))).toHaveLength(0);
  });

  it("rechaza datos imposibles", () => {
    const db = preparar();
    expect(() => editarProyecto(db, id(db, 1168), { ...base1168, fechaAnticipo: "2026-02-30" }, leska)).toThrow(/fecha inválida/);
    expect(() => editarProyecto(db, id(db, 1168), { ...base1168, total: 1000, comision: 2000 }, leska)).toThrow(/comisión/);
    expect(() => editarProyecto(db, id(db, 1168), { ...base1168, cliente: "  " }, leska)).toThrow(/cliente/);
    expect(() => editarProyecto(db, id(db, 1168), { ...base1168, etapa: "inventada" }, leska)).toThrow(/Etapa/);
  });

  it("cambiar el nombre de un cliente compartido no renombra los otros proyectos", () => {
    const db = preparar();
    const a = db.prepare("SELECT descripcion, etapa, fecha_cotizacion, fecha_anticipo, total_centavos, comision_centavos FROM proyectos WHERE numero = 1171").get() as Record<string, never>;
    editarProyecto(db, id(db, 1171), {
      cliente: "Ana Demo Ruiz", descripcion: a.descripcion, etapa: a.etapa, fechaCotizacion: a.fecha_cotizacion, fechaAnticipo: a.fecha_anticipo,
      entregaEstimada: null, entregaReal: null, total: a.total_centavos, comision: a.comision_centavos,
    }, leska);
    const nombres = db.prepare("SELECT p.numero, c.nombre FROM proyectos p JOIN clientes c ON c.id = p.cliente_id ORDER BY p.numero").all();
    expect(nombres).toEqual([{ numero: 1168, nombre: "Ray Demo" }, { numero: 1170, nombre: "Ana Demo" }, { numero: 1171, nombre: "Ana Demo Ruiz" }]);
  });

  it("'Ya lo revisé' quita un aviso y deja constancia", () => {
    const db = preparar();
    const aviso = avisos(db, 1170).find((a) => a.tipo === "anticipo_mayor")!;
    descartarAviso(db, id(db, 1170), aviso.id, leska);
    expect(avisos(db, 1170).some((a) => a.tipo === "anticipo_mayor")).toBe(false);
    expect(cambiosDe(db, id(db, 1170))[0].evento).toBe("aviso_revisado");
  });

  it("volver a importar se niega si ya se editó algo en la app", () => {
    const db = preparar();
    editarProyecto(db, id(db, 1168), { ...base1168, descripcion: "Cocina" }, leska);
    const h = leerHojaMaestro([ENC, ["1168", "Ray Demo", null, null, null, null, null, null, null, null]], "2026", 2026);
    expect(() => guardarImportacion(db, [h])).toThrow(/borraría esos cambios/);
    expect((db.prepare("SELECT descripcion FROM proyectos WHERE numero = 1168").get() as { descripcion: string }).descripcion).toBe("Cocina");
  });

  it("en proyectos de la app solo se pausa o cancela, y el total no se toca", () => {
    const db = preparar();
    const pid = crearProspecto(db, { cliente: "Luis Demo", descripcion: "Mesa", canal: "whatsapp", responsableId: 2 }, leska);
    const d = { ...base1168, cliente: "Luis Demo", descripcion: "Mesa", etapa: "prospecto" };
    expect(() => editarProyecto(db, pid, { ...d, etapa: "entregado" }, leska)).toThrow(/pausar o cancelar/);
    editarProyecto(db, pid, { ...d, etapa: "pausado", total: 999 }, leska);
    expect(db.prepare("SELECT etapa, total_centavos FROM proyectos WHERE id = ?").get(pid)).toEqual({ etapa: "pausado", total_centavos: null });
  });
});

describe("descargar maestro", () => {
  it("genera una hoja por año con las columnas del maestro y el color de la etapa", async () => {
    const db = preparar();
    editarProyecto(db, id(db, 1168), { ...base1168, etapa: "cancelado", total: 4_500_000 }, leska);
    const libro = new ExcelJS.Workbook();
    const b = await exportarMaestro(db);
    await libro.xlsx.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    expect(libro.worksheets.map((w) => w.name)).toEqual(["2026", "Leyenda"]);
    const ws = libro.getWorksheet("2026")!;
    expect(ws.getRow(1).getCell(1).value).toBe("# CONTRATO");
    expect(ws.rowCount).toBe(4);
    const fila = ws.getRow(2);
    expect(fila.getCell(1).value).toBe("1168");
    expect(fila.getCell(6).value).toBe(45000);
    expect(fila.getCell(11).value).toBe("Cancelado");
    expect((fila.getCell(1).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFF0000");
  });
});
