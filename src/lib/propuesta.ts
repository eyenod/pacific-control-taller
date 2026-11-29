/**
 * Propuesta (concept board) básica, con el formato de la presentación de Pacific del 23 nov:
 * portada, una lámina por mueble (cantidad, medidas, materiales, imagen) y la lámina
 * "Inversión del proyecto", que se calcula sola (precio por pieza × cantidad + IVA + envío).
 * La versión de diseño en Canva sigue siendo manual; esta es la que sale del sistema.
 */
import type { DatabaseSync } from "node:sqlite";
import { calcularCotizacion, calcularInversion } from "./cotizacion/motor.ts";
import { entradaDeOpcion } from "./cotizacion/opciones.ts";
import { cotizacionesDe, ErrorDeFlujo, folioDeCotizacion } from "./cotizacion/documentos.ts";
import { parametro } from "./db/index.ts";
import type { Centavos } from "./dinero.ts";
import type { Usuario } from "./sesion.ts";

export interface Lamina {
  nombre: string;
  cantidad: number;
  medidas: string;
  materiales: string;
  descripcion: string;
  imagen: string | null; // ruta relativa en archivos
  precioUnitario: Centavos;
}

export interface DatosPropuesta {
  titulo: string;
  laminas: Lamina[];
  ivaPct: number;
  envio: Centavos;
}

export function totalesPropuesta(d: DatosPropuesta) {
  return calcularInversion(d.laminas.map((l) => ({ nombre: l.nombre, cantidad: l.cantidad, precioUnitario: l.precioUnitario })), d.ivaPct, d.envio);
}

export function propuestaDe(db: DatabaseSync, proyectoId: number): { id: number; datos: DatosPropuesta } | null {
  const f = db.prepare("SELECT id, datos_json FROM documentos WHERE proyecto_id = ? AND tipo = 'propuesta' ORDER BY version DESC LIMIT 1").get(proyectoId) as { id: number; datos_json: string } | undefined;
  return f ? { id: f.id, datos: JSON.parse(f.datos_json) } : null;
}

/** Crea la propuesta a partir de la cotización final (una lámina, precio sin IVA), o vacía si no hay. */
export function crearPropuesta(db: DatabaseSync, proyectoId: number, actor: Usuario): number {
  const existente = propuestaDe(db, proyectoId);
  if (existente) return existente.id;
  const p = db.prepare("SELECT numero, descripcion FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number; descripcion: string };
  const final = cotizacionesDe(db, proyectoId).find((c) => c.es_final && (c.estado === "aprobado" || c.estado === "enviado"));
  const ivaPct = final?.datos.ivaPct ?? Number(parametro(db, "iva_pct"));
  const envio = final?.datos.envio ?? 0;
  const sinIva = final ? calcularCotizacion(entradaDeOpcion(final.datos, final.datos.opcionElegida ?? 0)).baseIva : 0;
  const datos: DatosPropuesta = {
    titulo: final ? `Propuesta ${folioDeCotizacion(p.numero, final).replace(" cot", "")}` : `Propuesta ${p.numero}`,
    laminas: [{ nombre: p.descripcion, cantidad: 1, medidas: "", materiales: "", descripcion: final?.datos.notas ?? "", imagen: null, precioUnitario: sinIva }],
    ivaPct,
    envio,
  };
  return Number(db.prepare("INSERT INTO documentos (proyecto_id, tipo, version, estado, datos_json, total_centavos, creado_por) VALUES (?, 'propuesta', 1, 'borrador', ?, ?, ?)")
    .run(proyectoId, JSON.stringify(datos), totalesPropuesta(datos).total, actor.id).lastInsertRowid);
}

export function guardarPropuesta(db: DatabaseSync, id: number, datos: DatosPropuesta) {
  if (datos.laminas.length === 0) throw new ErrorDeFlujo("La propuesta necesita al menos un mueble.");
  for (const [i, l] of datos.laminas.entries()) {
    if (!l.nombre.trim()) throw new ErrorDeFlujo(`Lámina ${i + 1}: falta el nombre del mueble.`);
    if (!(l.cantidad > 0)) throw new ErrorDeFlujo(`Lámina ${i + 1}: la cantidad debe ser mayor que cero.`);
  }
  db.prepare("UPDATE documentos SET datos_json = ?, total_centavos = ? WHERE id = ? AND tipo = 'propuesta'").run(JSON.stringify(datos), totalesPropuesta(datos).total, id);
}

/** Aviso si la inversión de la propuesta no coincide con la cotización final. */
export function diferenciaConCotizacion(db: DatabaseSync, proyectoId: number, d: DatosPropuesta): Centavos | null {
  const final = cotizacionesDe(db, proyectoId).find((c) => c.es_final && (c.estado === "aprobado" || c.estado === "enviado"));
  if (!final) return null;
  const dif = totalesPropuesta(d).total - (final.total_centavos ?? 0);
  return Math.abs(dif) > 100 ? dif : null;
}
