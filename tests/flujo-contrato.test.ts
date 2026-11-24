import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import {
  abrirBorradorContrato, aprobarContrato, aprobarRedaccion, bloqueos, contrato, enviarContrato, folioDeContrato,
  guardarContrato, guardarProveedor, proveedor, revisar,
} from "@/lib/contratos/documentos";
import type { Usuario } from "@/lib/sesion";
import { agregarFotosEspacio } from "@/lib/prospectos";
const fotos = (db: Parameters<typeof agregarFotosEspacio>[0], id: number) =>
  agregarFotosEspacio(db, id, ["espacio-1.jpg", "espacio-2.jpg"], { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" });
import { entregaCalculada } from "@/lib/contratos/redaccion";

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };

function preparar() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  const pid = crearProyecto(db, { cliente: "Cliente Prueba", descripcion: "Cocina", tipo: "grande" }, leska); fotos(db, pid);
  return { db, pid };
}
function cotizar(db: ReturnType<typeof abrirBase>, pid: number) {
  const id = abrirBorrador(db, pid, leska);
  guardarBorrador(db, id, { ...documento(db, id)!.datos, materiales: [{ descripcion: "Parota", cantidad: 1, precioUnitario: 5000000 }] }, leska);
  aprobar(db, id, omar);
}

describe("flujo del contrato", () => {
  it("no se abre sin cotización aprobada", () => {
    const { db, pid } = preparar();
    expect(() => abrirBorradorContrato(db, pid, leska)).toThrow(/cotización/);
  });

  it("candados: domicilio, datos de Pacific y redacción de tres pagos", () => {
    const { db, pid } = preparar();
    cotizar(db, pid);
    const id = abrirBorradorContrato(db, pid, leska);
    const c = contrato(db, id)!;
    expect(c.datos.plazo.semanas).toBe(8); // grande
    expect(c.datos.partidas[0].folioCotizacion).toBe("1.F cot");
    expect(() => enviarContrato(db, id, leska)).toThrow(/domicilio/);

    guardarContrato(db, id, { ...c.datos, esquema: "50/30/20" }, "Calle Falsa 123", leska);
    expect(() => enviarContrato(db, id, leska)).toThrow(/Datos de Pacific/);
    expect(() => guardarProveedor(db, { rfc: "X" }, leska)).toThrow(/Solo Omar/);
    guardarProveedor(db, { representante: "Representante", rfc: "XAXX010101000", domicilio: "Domicilio" }, omar);
    expect(() => enviarContrato(db, id, leska)).toThrow(/tres pagos/);
    aprobarRedaccion(db, "tres_pagos", omar);
    enviarContrato(db, id, leska);
    expect(() => aprobarContrato(db, id, leska)).toThrow(/Solo Omar/);
    aprobarContrato(db, id, omar);

    const final = contrato(db, id)!;
    expect(folioDeContrato(1, final)).toBe("1.F con");
    const p = db.prepare("SELECT etapa, entrega_estimada FROM proyectos WHERE id = ?").get(pid) as { etapa: string; entrega_estimada: string };
    expect(p.etapa).toBe("contratado");
    expect(p.entrega_estimada).toBe(entregaCalculada(final.datos));
  });

  it("Leska no puede mover la fecha de entrega; el total no se puede inflar desde el formulario", () => {
    const { db, pid } = preparar();
    cotizar(db, pid);
    const id = abrirBorradorContrato(db, pid, leska);
    const c = contrato(db, id)!;
    guardarContrato(db, id, {
      ...c.datos,
      entregaManual: { fecha: "2030-01-01", motivo: "x" },
      partidas: [{ ...c.datos.partidas[0], total: 1 }],
    }, "Calle", leska);
    const g = contrato(db, id)!;
    expect(g.datos.entregaManual).toBeNull();
    expect(g.total_centavos).toBe(c.total_centavos);
  });

  it("sugiere 50/30/20 sin bloquear", () => {
    const { db, pid } = preparar();
    cotizar(db, pid);
    const c = contrato(db, abrirBorradorContrato(db, pid, leska))!;
    const r = revisar(c.datos, { nombre: "A", domicilio: "B" }, { ...proveedor(db), representante: "R", rfc: "X", domicilio: "D" }, { tresPagos: false, apartado: false });
    expect(r.find((x) => x.texto.includes("50/30/20"))?.bloquea).toBe(false);
    expect(bloqueos(r)).toEqual([]);
  });
});
