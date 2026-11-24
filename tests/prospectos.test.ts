import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import {
  agregarFotosEspacio, crearProspecto, fijarSiguientePaso, marcarCotizacionEnviada, noContactar, registrarContacto, registrarSeguimiento,
} from "@/lib/prospectos";
import { pendientes } from "@/lib/tablero";
import type { Usuario } from "@/lib/sesion";

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };
function preparar() {
  const db = abrirBase(":memory:");
  db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
  return db;
}
const fijarCreado = (db: ReturnType<typeof abrirBase>, id: number, utc: string) =>
  db.prepare("UPDATE proyectos SET creado_en = ? WHERE id = ?").run(utc, id);

describe("prospectos y tablero", () => {
  it("aviso a los 15 minutos de horario de taller; se apaga al contactar", () => {
    const db = preparar();
    const id = crearProspecto(db, { cliente: "Ana Ruiz", telefono: "322 111 2233", descripcion: "Clóset", canal: "whatsapp", responsableId: 2 }, leska);
    fijarCreado(db, id, "2026-11-24 16:00:00"); // martes 10:00 en Vallarta
    expect(pendientes(db, new Date("2026-11-24T16:10:00Z")).some((p) => p.tipo === "sin_respuesta")).toBe(false);
    const aviso = pendientes(db, new Date("2026-11-24T16:16:00Z")).find((p) => p.tipo === "sin_respuesta")!;
    expect(aviso.responsable).toBe("Leska");
    expect(aviso.whatsapp?.enlace).toMatch(/^https:\/\/wa\.me\/523221112233\?text=Hola%20Ana/);
    registrarContacto(db, id, leska);
    expect(pendientes(db, new Date("2026-11-24T16:16:00Z")).some((p) => p.tipo === "sin_respuesta")).toBe(false);
  });

  it("mensaje de domingo no avisa hasta el lunes 9:15", () => {
    const db = preparar();
    const id = crearProspecto(db, { cliente: "Beto", descripcion: "Mesa", canal: "instagram", responsableId: 1 }, omar);
    fijarCreado(db, id, "2026-11-29 18:00:00"); // domingo mediodía
    expect(pendientes(db, new Date("2026-11-30T15:14:00Z")).some((p) => p.tipo === "sin_respuesta")).toBe(false);
    expect(pendientes(db, new Date("2026-11-30T15:15:00Z")).some((p) => p.tipo === "sin_respuesta")).toBe(true);
  });

  it("no contactar: el aviso sigue pero sin mensaje de WhatsApp", () => {
    const db = preparar();
    const id = crearProspecto(db, { cliente: "Carla", telefono: "3221112233", descripcion: "Puerta", canal: "llamada", responsableId: 2 }, leska);
    fijarCreado(db, id, "2026-11-24 16:00:00");
    noContactar(db, id, true, omar);
    const aviso = pendientes(db, new Date("2026-11-24T17:00:00Z")).find((p) => p.tipo === "sin_respuesta")!;
    expect(aviso.whatsapp).toBeUndefined();
  });

  it("sin dos fotos no se cotiza", () => {
    const db = preparar();
    const id = crearProspecto(db, { cliente: "Dani", descripcion: "Repisa", canal: "whatsapp", responsableId: 2, tipo: "chico" }, leska);
    expect(() => abrirBorrador(db, id, leska)).toThrow(/dos fotos/);
    agregarFotosEspacio(db, id, ["a.jpg"], leska);
    expect(() => abrirBorrador(db, id, leska)).toThrow(/hay 1/);
    agregarFotosEspacio(db, id, ["b.jpg"], leska);
    expect(abrirBorrador(db, id, leska)).toBeGreaterThan(0);
  });

  it("siguiente paso vencido y seguimientos día 1, 4, 11 y 30", () => {
    const db = preparar();
    const id = crearProspecto(db, { cliente: "Eva Luna", telefono: "3221112233", descripcion: "Credenza", canal: "whatsapp", responsableId: 2 }, leska);
    registrarContacto(db, id, leska);
    fijarSiguientePaso(db, id, "Visita para medir", "2026-11-20", 1, leska);
    const paso = pendientes(db, new Date("2026-11-24T18:00:00Z")).find((p) => p.tipo === "paso")!;
    expect(paso.detalle).toBe("Vencido hace 4 días");
    expect(paso.responsable).toBe("Omar");

    agregarFotosEspacio(db, id, ["a.jpg", "b.jpg"], leska);
    const cot = abrirBorrador(db, id, leska);
    guardarBorrador(db, cot, { ...documento(db, cot)!.datos, materiales: [{ descripcion: "Parota", cantidad: 1, precioUnitario: 1000000 }] }, leska);
    aprobar(db, cot, omar);
    marcarCotizacionEnviada(db, cot, leska);
    const enviado = (db.prepare("SELECT enviado_en FROM documentos WHERE id = ?").get(cot) as { enviado_en: string }).enviado_en;
    const dia = (n: number) => new Date(`${enviado}T18:00:00Z`).getTime() + n * 86400000;
    const seg = (n: number) => pendientes(db, new Date(dia(n))).find((p) => p.tipo === "seguimiento");
    expect(seg(0)).toBeUndefined();
    expect(seg(1)?.dia).toBe(1);
    expect(seg(5)?.dia).toBe(4);
    registrarSeguimiento(db, id, cot, 4, leska);
    expect(seg(5)).toBeUndefined();
    expect(seg(30)?.dia).toBe(30);
    expect(seg(30)?.whatsapp?.texto).toContain("Eva");
  });
});
