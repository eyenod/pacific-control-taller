import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import {
  abrirBorrador, aprobar, crearProyecto, documento, enviarARevision, faltantes, folioDeCotizacion,
  guardarBorrador, regresar,
} from "@/lib/cotizacion/documentos";
import type { Usuario } from "@/lib/sesion";
import { agregarFotosEspacio } from "@/lib/prospectos";
const fotos = (db: Parameters<typeof agregarFotosEspacio>[0], id: number) =>
  agregarFotosEspacio(db, id, ["espacio-1.jpg", "espacio-2.jpg"], { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" });

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };

function preparar() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  db.exec("INSERT INTO proyectos (numero, importado) VALUES (1169, 1)");
  return db;
}

describe("flujo de la cotización", () => {
  it("crea el proyecto con el siguiente folio", () => {
    const db = preparar();
    const id = crearProyecto(db, { cliente: "Cliente Prueba", descripcion: "Credenza" }, leska);
    const p = db.prepare("SELECT numero, etapa FROM proyectos WHERE id = ?").get(id) as { numero: number; etapa: string };
    expect(p).toEqual({ numero: 1170, etapa: "prospecto" });
  });

  it("Leska captura y manda; solo Omar aprueba; lo aprobado queda congelado", () => {
    const db = preparar();
    const pid = crearProyecto(db, { cliente: "Cliente Prueba", descripcion: "Credenza" }, leska); fotos(db, pid);
    const id = abrirBorrador(db, pid, leska);
    const d = documento(db, id)!;
    expect(d.datos.ivaPct).toBe(16);
    expect(() => enviarARevision(db, id, leska)).toThrow(/material/i);

    guardarBorrador(db, id, { ...d.datos, materiales: [
      { descripcion: "Triplay de parota", cantidad: 3, precioUnitario: 185000 },
      { descripcion: "", cantidad: 1, precioUnitario: 0 },
    ], manoDeObra: 600000 }, leska);
    enviarARevision(db, id, leska);
    expect(() => aprobar(db, id, leska)).toThrow(/Solo Omar/);

    regresar(db, id, "Sube la mano de obra", omar);
    expect(documento(db, id)!.estado).toBe("borrador");
    enviarARevision(db, id, leska);
    aprobar(db, id, omar);

    const final = documento(db, id)!;
    expect(final.estado).toBe("aprobado");
    expect(final.datos.materiales).toHaveLength(1);
    expect(folioDeCotizacion(1170, final)).toBe("1170.F cot");
    const p = db.prepare("SELECT etapa, total_centavos FROM proyectos WHERE id = ?").get(pid) as { etapa: string; total_centavos: number };
    expect(p.etapa).toBe("cotizado");
    expect(p.total_centavos).toBe(final.total_centavos);
    expect(() => guardarBorrador(db, id, final.datos, omar)).toThrow(/versión nueva/);
  });

  it("una versión nueva copia la anterior y al aprobarse toma el lugar de la final", () => {
    const db = preparar();
    const pid = crearProyecto(db, { cliente: "Cliente Prueba", descripcion: "Mesa" }, omar); fotos(db, pid);
    const v1 = abrirBorrador(db, pid, omar);
    guardarBorrador(db, v1, { ...documento(db, v1)!.datos, materiales: [{ descripcion: "Parota", cantidad: 1, precioUnitario: 1000000 }] }, omar);
    aprobar(db, v1, omar);
    const v2 = abrirBorrador(db, pid, leska);
    expect(documento(db, v2)!.version).toBe(2);
    expect(documento(db, v2)!.datos.materiales[0].descripcion).toBe("Parota");
    expect(folioDeCotizacion(1170, documento(db, v2)!)).toBe("1170.2 cot");
    aprobar(db, v2, omar);
    expect(documento(db, v1)!.es_final).toBe(0);
    expect(documento(db, v2)!.es_final).toBe(1);
  });

  it("explica lo que falta en palabras sencillas", () => {
    const db = preparar();
    const pid = crearProyecto(db, { cliente: "X", descripcion: "Y" }, omar); fotos(db, pid);
    const d = documento(db, abrirBorrador(db, pid, omar))!.datos;
    expect(faltantes({ ...d, materiales: [{ descripcion: "Bisagras", cantidad: 0, precioUnitario: 0 }] }))
      .toEqual(expect.arrayContaining(["Material 1: la cantidad debe ser mayor que cero.", "Material 1: falta el precio."]));
  });
});
