import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import { abrirBorradorContrato, aprobarContrato, aprobarRedaccion, contrato, guardarContrato, guardarProveedor } from "@/lib/contratos/documentos";
import { conceptoConPorcentaje, estadoDeCuenta, recibo, registrarPago, siguientePago } from "@/lib/pagos/pagos";
import { elegirMonto, extraerMontos } from "@/lib/pagos/lectura";
import type { Usuario } from "@/lib/sesion";
import { agregarFotosEspacio } from "@/lib/prospectos";
const fotos = (db: Parameters<typeof agregarFotosEspacio>[0], id: number) =>
  agregarFotosEspacio(db, id, ["espacio-1.jpg", "espacio-2.jpg"], { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" });

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };

function proyectoContratado(cambios: Record<string, unknown> = {}) {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  guardarProveedor(db, { representante: "R", rfc: "XAXX010101000", domicilio: "D" }, omar);
  aprobarRedaccion(db, "apartado", omar);
  aprobarRedaccion(db, "tres_pagos", omar);
  const pid = crearProyecto(db, { cliente: "Cliente", descripcion: "Cocina", tipo: "mediano" }, leska); fotos(db, pid);
  const cot = abrirBorrador(db, pid, leska);
  guardarBorrador(db, cot, { ...documento(db, cot)!.datos, consumiblesPct: 0, administrativosPct: 0, ivaPct: 0,
    materiales: [{ descripcion: "Todo", cantidad: 1, precioUnitario: 10000000 }] }, leska); // $100,000 exactos
  aprobar(db, cot, omar);
  const cid = abrirBorradorContrato(db, pid, leska);
  guardarContrato(db, cid, { ...contrato(db, cid)!.datos, fechaFirma: "2026-11-23", fechaLimiteAnticipo: "2026-11-25", ...cambios }, "Domicilio", leska);
  aprobarContrato(db, cid, omar);
  return { db, pid };
}
const etapa = (db: ReturnType<typeof abrirBase>, pid: number) =>
  db.prepare("SELECT etapa, entrega_estimada, fecha_anticipo FROM proyectos WHERE id = ?").get(pid) as { etapa: string; entrega_estimada: string; fecha_anticipo: string };

describe("pagos y recibos", () => {
  it("sin foto no hay pago; sin contrato tampoco", () => {
    const { db, pid } = proyectoContratado();
    expect(() => registrarPago(db, { proyectoId: pid, monto: 6000000, fecha: "2026-11-24", forma: "transferencia", comprobante: "" }, leska)).toThrow(/foto/);
    const otro = crearProyecto(db, { cliente: "X", descripcion: "Y" }, leska); fotos(db, otro);
    expect(() => registrarPago(db, { proyectoId: otro, monto: 1, fecha: "2026-11-24", forma: "efectivo", comprobante: "x.jpg" }, leska)).toThrow(/contrato/);
  });

  it("60/40: anticipo arranca producción, liquidación deja saldo en cero; recibos 0000N-01, -02", () => {
    const { db, pid } = proyectoContratado();
    let e = estadoDeCuenta(db, pid)!;
    expect(siguientePago(e)).toEqual({ monto: 6000000, concepto: "anticipo" });
    const r1 = registrarPago(db, { proyectoId: pid, monto: 6000000, fecha: "2026-11-24", forma: "transferencia", comprobante: "a.jpg" }, leska);
    expect(etapa(db, pid).etapa).toBe("en_produccion");
    const rec1 = recibo(db, r1.reciboId)!;
    expect(rec1.numero).toBe("00001-01");
    expect(conceptoConPorcentaje(rec1)).toBe("Anticipo (60 % del total)");
    expect(rec1.saldo).toBe(4000000);

    e = estadoDeCuenta(db, pid)!;
    expect(siguientePago(e)).toEqual({ monto: 4000000, concepto: "liquidacion" });
    expect(() => registrarPago(db, { proyectoId: pid, monto: 4000001, fecha: "2026-12-20", forma: "efectivo", comprobante: "b.jpg" }, leska)).toThrow(/saldo/);
    const r2 = registrarPago(db, { proyectoId: pid, monto: 4000000, fecha: "2026-12-20", forma: "efectivo", comprobante: "b.jpg" }, leska);
    expect(recibo(db, r2.reciboId)!.numero).toBe("00001-02");
    expect(recibo(db, r2.reciboId)!.saldo).toBe(0);
    expect(estadoDeCuenta(db, pid)!.saldo).toBe(0);
  });

  it("apartado: primero 20 % (etapa apartado), luego completa el anticipo", () => {
    const { db, pid } = proyectoContratado({ apartado: true });
    expect(siguientePago(estadoDeCuenta(db, pid)!)).toEqual({ monto: 2000000, concepto: "apartado" });
    registrarPago(db, { proyectoId: pid, monto: 2000000, fecha: "2026-11-23", forma: "transferencia", comprobante: "a.jpg" }, leska);
    expect(etapa(db, pid).etapa).toBe("apartado");
    expect(siguientePago(estadoDeCuenta(db, pid)!)).toEqual({ monto: 4000000, concepto: "anticipo" });
    registrarPago(db, { proyectoId: pid, monto: 4000000, fecha: "2026-11-25", forma: "transferencia", comprobante: "b.jpg" }, leska);
    expect(etapa(db, pid).etapa).toBe("en_produccion");
  });

  it("anticipo tarde: la entrega se recorre los mismos días", () => {
    const { db, pid } = proyectoContratado();
    const antes = etapa(db, pid).entrega_estimada;
    registrarPago(db, { proyectoId: pid, monto: 6000000, fecha: "2026-11-28", forma: "transferencia", comprobante: "a.jpg" }, leska);
    const despues = etapa(db, pid);
    expect(despues.fecha_anticipo).toBe("2026-11-28");
    expect(despues.entrega_estimada).not.toBe(antes);
    expect(new Date(despues.entrega_estimada).getTime() - new Date(antes).getTime()).toBe(3 * 86400000);
  });

  it("tres pagos: intermedio en medio", () => {
    const { db, pid } = proyectoContratado({ esquema: "50/30/20" });
    registrarPago(db, { proyectoId: pid, monto: 5000000, fecha: "2026-11-24", forma: "transferencia", comprobante: "a.jpg" }, leska);
    expect(siguientePago(estadoDeCuenta(db, pid)!)).toEqual({ monto: 3000000, concepto: "intermedio" });
  });
});

describe("lectura del comprobante", () => {
  it("encuentra montos en el texto de una transferencia", () => {
    const texto = "Transferencia SPEI\nMonto: $14,971.25\nComisión $0.00\nReferencia 123456\nFecha 23/11/2026";
    expect(extraerMontos(texto)).toEqual([1497125]);
    expect(elegirMonto(extraerMontos("Total $ 6 000.00 MXN y saldo $120,000.00"), 600000)).toBe(600000);
    expect(extraerMontos("sin dinero aquí 2026")).toEqual([]);
  });
});

describe("anticipo incompleto sin apartado", () => {
  it("no marca el proyecto como apartado si el contrato no lo tiene", () => {
    const { db, pid } = proyectoContratado();
    registrarPago(db, { proyectoId: pid, monto: 1000000, fecha: "2026-11-24", forma: "transferencia", comprobante: "a.jpg" }, leska);
    expect(etapa(db, pid).etapa).toBe("contratado");
  });
});
