import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, elegirOpcion, faltantes, guardarBorrador } from "@/lib/cotizacion/documentos";
import { abrirBorradorContrato } from "@/lib/contratos/documentos";
import { agregarFotosEspacio } from "@/lib/prospectos";
import { resultadosPorOpcion } from "@/lib/cotizacion/opciones";
import type { Usuario } from "@/lib/sesion";

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };

describe("opciones de material en una cotización", () => {
  it("calcula cada opción, pide elegir antes del contrato y la elegida manda en el total", () => {
    const db = abrirBase(":memory:");
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x')");
    const pid = crearProyecto(db, { cliente: "C", descripcion: "Mesa" }, omar);
    agregarFotosEspacio(db, pid, ["a.jpg", "b.jpg"], omar);
    const id = abrirBorrador(db, pid, omar);
    const base = documento(db, id)!.datos;
    const datos = {
      ...base, consumiblesPct: 0, administrativosPct: 0, ivaPct: 0, manoDeObra: 100000,
      nombreOpcion: "Parota", materiales: [{ descripcion: "Parota", cantidad: 1, precioUnitario: 500000 }],
      opciones: [{ nombre: "Encino", materiales: [{ descripcion: "Encino", cantidad: 1, precioUnitario: 300000 }] },
                 { nombre: "Pino", materiales: [{ descripcion: "", cantidad: 1, precioUnitario: 0 }] }],
    };
    expect(faltantes(datos)).toContain("Pino: agrega al menos un material.");
    datos.opciones[1].materiales = [{ descripcion: "Pino", cantidad: 1, precioUnitario: 100000 }];
    expect(resultadosPorOpcion(datos).map((r) => r.total)).toEqual([600000, 400000, 200000]);
    guardarBorrador(db, id, datos, omar);
    aprobar(db, id, omar);
    expect(documento(db, id)!.total_centavos).toBe(600000);
    expect(() => abrirBorradorContrato(db, pid, omar)).toThrow(/eligió el cliente/);
    elegirOpcion(db, id, 1, omar);
    expect(documento(db, id)!.total_centavos).toBe(400000);
    expect((db.prepare("SELECT total_centavos AS t FROM proyectos WHERE id = ?").get(pid) as { t: number }).t).toBe(400000);
  });
});
