/**
 * Fichas técnicas básicas: "cómo se ve" (imagen, medidas, acabado) y "cómo se construye"
 * (método del catálogo: pasos, materiales y herrajes). El catálogo lo dicta Omar.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorDeFlujo } from "./cotizacion/documentos.ts";
import type { Usuario } from "./sesion.ts";

export interface Metodo {
  id: number;
  nombre: string;
  pasos: string;
  materiales: string;
  herrajes: string;
  acabado: string;
}

export interface DatosFicha {
  mueble: string;
  metodoId: number | null;
  medidas: string;
  acabado: string;
  notas: string;
  imagen: string | null;
}

export function metodos(db: DatabaseSync): Metodo[] {
  return db.prepare("SELECT id, nombre, pasos, materiales, herrajes, acabado FROM metodos WHERE activo = 1 ORDER BY nombre").all() as unknown as Metodo[];
}

export function guardarMetodo(db: DatabaseSync, m: Omit<Metodo, "id"> & { id?: number }, actor: Usuario): number {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar cambia el catálogo de métodos.");
  if (!m.nombre.trim()) throw new ErrorDeFlujo("El método necesita nombre.");
  if (m.id) {
    db.prepare("UPDATE metodos SET nombre = ?, pasos = ?, materiales = ?, herrajes = ?, acabado = ?, actualizado_en = datetime('now') WHERE id = ?")
      .run(m.nombre.trim(), m.pasos.trim(), m.materiales.trim(), m.herrajes.trim(), m.acabado.trim(), m.id);
    return m.id;
  }
  return Number(db.prepare("INSERT INTO metodos (nombre, pasos, materiales, herrajes, acabado) VALUES (?, ?, ?, ?, ?)")
    .run(m.nombre.trim(), m.pasos.trim(), m.materiales.trim(), m.herrajes.trim(), m.acabado.trim()).lastInsertRowid);
}

export function fichaDe(db: DatabaseSync, proyectoId: number): { id: number; datos: DatosFicha } | null {
  const f = db.prepare("SELECT id, datos_json FROM documentos WHERE proyecto_id = ? AND tipo = 'ficha' ORDER BY version DESC LIMIT 1").get(proyectoId) as { id: number; datos_json: string } | undefined;
  return f ? { id: f.id, datos: JSON.parse(f.datos_json) } : null;
}

export function crearFicha(db: DatabaseSync, proyectoId: number, actor: Usuario): number {
  const existente = fichaDe(db, proyectoId);
  if (existente) return existente.id;
  const p = db.prepare("SELECT descripcion FROM proyectos WHERE id = ?").get(proyectoId) as { descripcion: string };
  const datos: DatosFicha = { mueble: p.descripcion, metodoId: null, medidas: "", acabado: "", notas: "", imagen: null };
  return Number(db.prepare("INSERT INTO documentos (proyecto_id, tipo, version, estado, datos_json, creado_por) VALUES (?, 'ficha', 1, 'borrador', ?, ?)")
    .run(proyectoId, JSON.stringify(datos), actor.id).lastInsertRowid);
}

export function guardarFicha(db: DatabaseSync, id: number, datos: DatosFicha) {
  if (!datos.mueble.trim()) throw new ErrorDeFlujo("Falta el nombre del mueble.");
  db.prepare("UPDATE documentos SET datos_json = ? WHERE id = ? AND tipo = 'ficha'").run(JSON.stringify(datos), id);
}
