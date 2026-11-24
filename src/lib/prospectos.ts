/**
 * Prospectos: quien escribe o llama y todavía no tiene cotización aprobada.
 * Reglas (Omar y Eduardo, nov 2026):
 *  - Se captura en menos de un minuto desde el teléfono.
 *  - Siempre tiene siguiente paso, con fecha y responsable.
 *  - Si nadie lo atiende en 15 minutos de horario de taller, sale aviso interno.
 *  - Sin dos fotos del espacio no se cotiza.
 *  - "No contactar" apaga todos los mensajes.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorDeFlujo, crearProyecto } from "./cotizacion/documentos.ts";
import { hoyEnTaller, type Fecha } from "./fechas.ts";
import type { Usuario } from "./sesion.ts";

export type Canal = "whatsapp" | "instagram" | "llamada" | "en_persona" | "otro";
export const CANALES: Record<Canal, string> = {
  whatsapp: "WhatsApp", instagram: "Instagram", llamada: "Llamada", en_persona: "En persona", otro: "Otro",
};
export const PASOS_COMUNES = [
  "Pedir fotos y medidas", "Visita para medir", "Hacer cotización", "Mandar cotización", "Dar seguimiento", "Esperar respuesta del cliente",
];
export const FOTOS_PARA_COTIZAR = 2;

function bitacora(db: DatabaseSync, proyectoId: number, evento: string, detalle: string, actor: Usuario) {
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, ?, ?, ?)").run(proyectoId, evento, detalle, actor.id);
}

export interface NuevoProspecto {
  cliente: string;
  telefono?: string;
  descripcion: string;
  canal: Canal;
  tipo?: "chico" | "mediano" | "grande" | null;
  responsableId: number;
  siguientePaso?: string;
  siguienteFecha?: Fecha;
  /** Quien pide no siempre es quien aprueba ("llama la novia, aprueba el novio"). */
  apruebaOtro?: { nombre: string; telefono?: string } | null;
}

export function crearProspecto(db: DatabaseSync, p: NuevoProspecto, actor: Usuario): number {
  const id = crearProyecto(db, { cliente: p.cliente, telefono: p.telefono, descripcion: p.descripcion, tipo: p.tipo ?? null }, actor);
  db.prepare("UPDATE proyectos SET origen = ?, responsable_id = ?, siguiente_paso = ?, siguiente_fecha = ? WHERE id = ?")
    .run(p.canal, p.responsableId, p.siguientePaso?.trim() || PASOS_COMUNES[0], p.siguienteFecha || hoyEnTaller(), id);
  if (p.apruebaOtro?.nombre.trim()) {
    const clienteId = (db.prepare("SELECT cliente_id FROM proyectos WHERE id = ?").get(id) as { cliente_id: number }).cliente_id;
    db.prepare("INSERT INTO contactos (cliente_id, nombre, telefono, papel, canal) VALUES (?, ?, ?, 'aprueba', ?)")
      .run(clienteId, p.apruebaOtro.nombre.trim(), p.apruebaOtro.telefono?.trim() || null, p.canal);
  }
  return id;
}

/** Primer contacto hecho: apaga el aviso de 15 minutos. */
export function registrarContacto(db: DatabaseSync, proyectoId: number, actor: Usuario) {
  db.prepare("UPDATE proyectos SET contactado_en = datetime('now') WHERE id = ? AND contactado_en IS NULL").run(proyectoId);
  bitacora(db, proyectoId, "contactado", "Primer contacto", actor);
}

export function fijarSiguientePaso(db: DatabaseSync, proyectoId: number, paso: string, fecha: Fecha, responsableId: number, actor: Usuario) {
  if (!paso.trim()) throw new ErrorDeFlujo("Escribe cuál es el siguiente paso.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorDeFlujo("Elige la fecha del siguiente paso.");
  db.prepare("UPDATE proyectos SET siguiente_paso = ?, siguiente_fecha = ?, responsable_id = ? WHERE id = ?").run(paso.trim(), fecha, responsableId, proyectoId);
  bitacora(db, proyectoId, "siguiente_paso", `${paso.trim()} · ${fecha}`, actor);
}

export function agregarFotosEspacio(db: DatabaseSync, proyectoId: number, rutas: string[], actor: Usuario) {
  const ins = db.prepare("INSERT INTO evidencias (proyecto_id, tipo, ruta, subido_por) VALUES (?, 'espacio', ?, ?)");
  for (const r of rutas) ins.run(proyectoId, r, actor.id);
  bitacora(db, proyectoId, "fotos_espacio", `${rutas.length} foto(s)`, actor);
}

export function fotosEspacio(db: DatabaseSync, proyectoId: number): string[] {
  return (db.prepare("SELECT ruta FROM evidencias WHERE proyecto_id = ? AND tipo = 'espacio' AND ruta IS NOT NULL ORDER BY id").all(proyectoId) as Array<{ ruta: string }>).map((r) => r.ruta);
}

export function noContactar(db: DatabaseSync, proyectoId: number, valor: boolean, actor: Usuario) {
  db.prepare("UPDATE clientes SET no_contactar = ? WHERE id = (SELECT cliente_id FROM proyectos WHERE id = ?)").run(valor ? 1 : 0, proyectoId);
  bitacora(db, proyectoId, "no_contactar", valor ? "Sí" : "No", actor);
}

/** Cotización aprobada que ya se mandó al cliente: arranca los seguimientos del día 1, 4, 11 y 30. */
export function marcarCotizacionEnviada(db: DatabaseSync, documentoId: number, actor: Usuario) {
  const d = db.prepare("SELECT proyecto_id, estado FROM documentos WHERE id = ? AND tipo = 'cotizacion'").get(documentoId) as { proyecto_id: number; estado: string } | undefined;
  if (!d || d.estado !== "aprobado") throw new ErrorDeFlujo("Solo una cotización aprobada se manda al cliente.");
  db.prepare("UPDATE documentos SET estado = 'enviado', enviado_en = ? WHERE id = ?").run(hoyEnTaller(), documentoId);
  db.prepare("UPDATE proyectos SET siguiente_paso = 'Dar seguimiento a la cotización', siguiente_fecha = date(?, '+1 day') WHERE id = ?").run(hoyEnTaller(), d.proyecto_id);
  bitacora(db, d.proyecto_id, "cotizacion_enviada", String(documentoId), actor);
}

export function registrarSeguimiento(db: DatabaseSync, proyectoId: number, documentoId: number, dia: number, actor: Usuario) {
  bitacora(db, proyectoId, "seguimiento", `${documentoId}|${dia}`, actor);
}

/** El recordatorio de anticipo es diario: al mandarlo se oculta hasta mañana. */
export function registrarRecordatorioAnticipo(db: DatabaseSync, proyectoId: number, actor: Usuario) {
  bitacora(db, proyectoId, "recordatorio_anticipo", hoyEnTaller(), actor);
}
