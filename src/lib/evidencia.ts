/**
 * Evidencia y cierre. Candados:
 *  - Terminado en taller: al menos una foto del mueble terminado.
 *  - Entregado: se puede marcar, pero sin fotos o video de instalado queda "entregado, falta evidencia".
 *  - Cerrado: liquidado, con evidencia de instalado (o de entrega, si fue "solo entrega")
 *    y con el mínimo de fotos (5). Al cerrar se calcula la comisión (3 %).
 */
import type { DatabaseSync } from "node:sqlite";
import { parametro } from "./db/index.ts";
import { porcentaje, type Centavos } from "./dinero.ts";
import { hoyEnTaller } from "./fechas.ts";
import { ErrorDeFlujo } from "./cotizacion/documentos.ts";
import { estadoDeCuenta } from "./pagos/pagos.ts";
import type { Usuario } from "./sesion.ts";

export type TipoEvidencia = "terminado" | "instalado";

export interface Evidencia {
  id: number;
  tipo: "comprobante" | "espacio" | TipoEvidencia;
  ruta: string | null;
  enlace: string | null;
  es_video: number;
  creado_en: string;
}

export function evidenciasDe(db: DatabaseSync, proyectoId: number): Evidencia[] {
  return db.prepare("SELECT id, tipo, ruta, enlace, es_video, creado_en FROM evidencias WHERE proyecto_id = ? AND tipo IN ('terminado', 'instalado') ORDER BY id")
    .all(proyectoId) as unknown as Evidencia[];
}

function bitacora(db: DatabaseSync, proyectoId: number, evento: string, detalle: string, actor: Usuario) {
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, ?, ?, ?)").run(proyectoId, evento, detalle, actor.id);
}

export function agregarFotos(db: DatabaseSync, proyectoId: number, tipo: TipoEvidencia, rutas: string[], actor: Usuario) {
  if (rutas.length === 0) throw new ErrorDeFlujo("Agrega al menos una foto.");
  const ins = db.prepare("INSERT INTO evidencias (proyecto_id, tipo, ruta, subido_por) VALUES (?, ?, ?, ?)");
  for (const r of rutas) ins.run(proyectoId, tipo, r, actor.id);
  bitacora(db, proyectoId, "evidencia", `${rutas.length} foto(s) de ${tipo}`, actor);
}

/** Los videos pesan mucho: se suben al Drive y aquí solo se guarda el enlace. */
export function agregarVideo(db: DatabaseSync, proyectoId: number, tipo: TipoEvidencia, enlace: string, actor: Usuario) {
  const url = enlace.trim();
  if (!/^https:\/\/\S+$/.test(url)) throw new ErrorDeFlujo("Pega el enlace completo del video (empieza con https://).");
  db.prepare("INSERT INTO evidencias (proyecto_id, tipo, enlace, es_video, subido_por) VALUES (?, ?, ?, 1, ?)").run(proyectoId, tipo, url, actor.id);
  bitacora(db, proyectoId, "evidencia", `Video de ${tipo}`, actor);
}

export interface EstadoCierre {
  etapa: string;
  fotos: number;
  fotosMinimas: number;
  fotosTerminado: number;
  evidenciaInstalado: number;
  saldo: Centavos | null;
  faltaEvidencia: boolean;
  faltantesParaCerrar: string[];
  comision: Centavos | null;
}

export function estadoCierre(db: DatabaseSync, proyectoId: number): EstadoCierre {
  const p = db.prepare("SELECT etapa, total_centavos FROM proyectos WHERE id = ?").get(proyectoId) as { etapa: string; total_centavos: number | null };
  const ev = evidenciasDe(db, proyectoId);
  const fotos = ev.filter((e) => e.ruta).length;
  const fotosTerminado = ev.filter((e) => e.tipo === "terminado" && e.ruta).length;
  const evidenciaInstalado = ev.filter((e) => e.tipo === "instalado").length;
  const fotosMinimas = Number(parametro(db, "fotos_minimas_cierre"));
  const cuenta = estadoDeCuenta(db, proyectoId);
  const saldo = cuenta?.saldo ?? null;
  const faltan: string[] = [];
  if (p.etapa !== "entregado") faltan.push("Marcarlo como entregado.");
  if (saldo === null) faltan.push("Contrato aprobado.");
  else if (saldo > 0) faltan.push("Liquidación pagada (saldo en cero).");
  if (evidenciaInstalado === 0) faltan.push("Foto o video del mueble instalado o entregado.");
  if (fotos < fotosMinimas) faltan.push(`${fotosMinimas - fotos} foto(s) más (mínimo ${fotosMinimas}).`);
  return {
    etapa: p.etapa, fotos, fotosMinimas, fotosTerminado, evidenciaInstalado, saldo,
    faltaEvidencia: p.etapa === "entregado" && (evidenciaInstalado === 0 || fotos < fotosMinimas),
    faltantesParaCerrar: faltan,
    comision: p.total_centavos ? porcentaje(p.total_centavos, Number(parametro(db, "comision_pct"))) : null,
  };
}

export function marcarTerminado(db: DatabaseSync, proyectoId: number, actor: Usuario) {
  const e = estadoCierre(db, proyectoId);
  if (e.etapa !== "en_produccion") throw new ErrorDeFlujo("Solo un proyecto en producción pasa a terminado.");
  if (e.fotosTerminado === 0) throw new ErrorDeFlujo("Sube al menos una foto del mueble terminado en el taller.");
  db.prepare("UPDATE proyectos SET etapa = 'terminado' WHERE id = ?").run(proyectoId);
  bitacora(db, proyectoId, "terminado", "Terminado en taller", actor);
}

export function marcarEntregado(db: DatabaseSync, proyectoId: number, fecha: string, actor: Usuario) {
  const e = estadoCierre(db, proyectoId);
  if (e.etapa !== "terminado") throw new ErrorDeFlujo("Primero se marca como terminado en taller.");
  db.prepare("UPDATE proyectos SET etapa = 'entregado', entrega_real = ? WHERE id = ?").run(fecha || hoyEnTaller(), proyectoId);
  bitacora(db, proyectoId, "entregado", fecha, actor);
}

export function cerrarProyecto(db: DatabaseSync, proyectoId: number, actor: Usuario) {
  const e = estadoCierre(db, proyectoId);
  if (e.faltantesParaCerrar.length) throw new ErrorDeFlujo(`Para cerrar falta: ${e.faltantesParaCerrar.join(" ")}`);
  db.prepare("UPDATE proyectos SET etapa = 'cerrado', comision_centavos = ? WHERE id = ?").run(e.comision, proyectoId);
  bitacora(db, proyectoId, "cerrado", `Comisión ${e.comision}`, actor);
}

/** Pausar o reanudar (cláusula de pausa). Solo Omar. */
export function pausar(db: DatabaseSync, proyectoId: number, motivo: string, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar pausa proyectos.");
  const p = db.prepare("SELECT etapa FROM proyectos WHERE id = ?").get(proyectoId) as { etapa: string };
  if (["cerrado", "cancelado", "pausado"].includes(p.etapa)) throw new ErrorDeFlujo("Este proyecto no se puede pausar.");
  db.prepare("UPDATE proyectos SET etapa = 'pausado' WHERE id = ?").run(proyectoId);
  bitacora(db, proyectoId, "pausado", `${p.etapa}|${motivo.trim() || "Sin motivo"}`, actor);
}

export function reanudar(db: DatabaseSync, proyectoId: number, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar reanuda proyectos.");
  const ultimo = db.prepare("SELECT detalle FROM bitacora WHERE proyecto_id = ? AND evento = 'pausado' ORDER BY id DESC LIMIT 1").get(proyectoId) as { detalle: string } | undefined;
  const anterior = ultimo?.detalle.split("|")[0] || "en_produccion";
  db.prepare("UPDATE proyectos SET etapa = ? WHERE id = ? AND etapa = 'pausado'").run(anterior, proyectoId);
  bitacora(db, proyectoId, "reanudado", anterior, actor);
}

export function cancelar(db: DatabaseSync, proyectoId: number, motivo: string, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar cancela proyectos.");
  db.prepare("UPDATE proyectos SET etapa = 'cancelado' WHERE id = ?").run(proyectoId);
  bitacora(db, proyectoId, "cancelado", motivo.trim() || "Sin motivo", actor);
}
