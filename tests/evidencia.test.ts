import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import { abrirBorradorContrato, aprobarContrato, contrato, guardarContrato, guardarProveedor } from "@/lib/contratos/documentos";
import { registrarPago } from "@/lib/pagos/pagos";
import { agregarFotos, agregarVideo, cerrarProyecto, estadoCierre, marcarEntregado, marcarTerminado, pausar, reanudar } from "@/lib/evidencia";
import type { Usuario } from "@/lib/sesion";
import { agregarFotosEspacio } from "@/lib/prospectos";
const fotos = (db: Parameters<typeof agregarFotosEspacio>[0], id: number) =>
  agregarFotosEspacio(db, id, ["espacio-1.jpg", "espacio-2.jpg"], { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" });

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };

function enProduccion() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  guardarProveedor(db, { representante: "R", rfc: "X", domicilio: "D" }, omar);
  const pid = crearProyecto(db, { cliente: "C", descripcion: "Mesa", tipo: "chico" }, leska); fotos(db, pid);
  const cot = abrirBorrador(db, pid, leska);
  guardarBorrador(db, cot, { ...documento(db, cot)!.datos, consumiblesPct: 0, administrativosPct: 0, ivaPct: 0,
    materiales: [{ descripcion: "Todo", cantidad: 1, precioUnitario: 7187750 }] }, leska);
  aprobar(db, cot, omar);
  const cid = abrirBorradorContrato(db, pid, leska);
  guardarContrato(db, cid, contrato(db, cid)!.datos, "Dom", leska);
  aprobarContrato(db, cid, omar);
  registrarPago(db, { proyectoId: pid, monto: 4312650, fecha: "2026-11-24", forma: "transferencia", comprobante: "c1.jpg" }, leska);
  return { db, pid };
}

describe("evidencia y cierre", () => {
  it("terminado pide foto; cierre pide liquidación, instalado y 5 fotos; comisión 3 %", () => {
    const { db, pid } = enProduccion();
    expect(() => marcarTerminado(db, pid, leska)).toThrow(/foto/);
    agregarFotos(db, pid, "terminado", ["t1.jpg", "t2.jpg"], leska);
    marcarTerminado(db, pid, leska);
    marcarEntregado(db, pid, "2026-12-16", leska);
    expect(estadoCierre(db, pid).faltaEvidencia).toBe(true);
    expect(() => cerrarProyecto(db, pid, leska)).toThrow(/Liquidación/);
    registrarPago(db, { proyectoId: pid, monto: 2875100, fecha: "2026-12-16", forma: "efectivo", comprobante: "c2.jpg" }, leska);
    agregarVideo(db, pid, "instalado", "https://drive.google.com/file/d/abc/view", leska);
    expect(() => cerrarProyecto(db, pid, leska)).toThrow(/3 foto/);
    agregarFotos(db, pid, "instalado", ["i1.jpg", "i2.jpg", "i3.jpg"], leska);
    cerrarProyecto(db, pid, leska);
    const p = db.prepare("SELECT etapa, comision_centavos FROM proyectos WHERE id = ?").get(pid) as { etapa: string; comision_centavos: number };
    expect(p).toEqual({ etapa: "cerrado", comision_centavos: 215633 }); // 3 % de $71,877.50 = $2,156.325 → $2,156.33
  });

  it("los comprobantes de pago no cuentan como fotos del mueble", () => {
    const { db, pid } = enProduccion();
    expect(estadoCierre(db, pid).fotos).toBe(0);
  });

  it("solo Omar pausa y al reanudar regresa a la etapa anterior", () => {
    const { db, pid } = enProduccion();
    expect(() => pausar(db, pid, "Viaje del cliente", leska)).toThrow(/Omar/);
    pausar(db, pid, "Viaje del cliente", omar);
    reanudar(db, pid, omar);
    expect((db.prepare("SELECT etapa FROM proyectos WHERE id = ?").get(pid) as { etapa: string }).etapa).toBe("en_produccion");
  });
});
