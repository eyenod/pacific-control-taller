/**
 * Flujo de la cotización: Leska (u Omar) captura → manda a revisión → solo Omar aprueba.
 * Lo aprobado queda congelado (datos_json) y se marca como final (".F").
 * Para cambiar algo aprobado se abre una versión nueva.
 */
import type { DatabaseSync } from "node:sqlite";
import { calcularCotizacion } from "./motor.ts";
import { entradaDeOpcion, nombresOpciones, tieneOpciones, totalVigente, type ConOpciones } from "./opciones.ts";
import { parametro } from "../db/index.ts";
import { siguienteFolio, textoDocumento } from "../folios.ts";
import type { Usuario } from "../sesion.ts";

export interface DatosCotizacion extends ConOpciones {
  plazo: string;
  vigenciaDias: number;
  notas: string;
}

export interface Documento {
  id: number;
  proyecto_id: number;
  partida_indice: number;
  version: number;
  es_final: number;
  estado: "borrador" | "en_revision" | "aprobado" | "enviado" | "anulado";
  datos: DatosCotizacion;
  total_centavos: number | null;
  aprobado_en: string | null;
}

export class ErrorDeFlujo extends Error {}

export function datosIniciales(db: DatabaseSync): DatosCotizacion {
  return {
    materiales: [{ descripcion: "", cantidad: 1, precioUnitario: 0 }],
    consumiblesPct: Number(parametro(db, "consumibles_pct")),
    administrativosPct: Number(parametro(db, "administrativos_pct")),
    ivaPct: Number(parametro(db, "iva_pct")),
    diseno: 0,
    visitas: 0,
    instalacion: 0,
    manoDeObra: 0,
    descuento: 0,
    envio: 0,
    plazo: parametro(db, "plazo_estandar"),
    vigenciaDias: Number(parametro(db, "vigencia_dias")),
    notas: "",
  };
}

function leer(fila: Record<string, unknown> | undefined): Documento | null {
  if (!fila) return null;
  return { ...(fila as unknown as Documento), datos: JSON.parse(String(fila.datos_json)) };
}

export function documento(db: DatabaseSync, id: number): Documento | null {
  return leer(db.prepare("SELECT * FROM documentos WHERE id = ? AND tipo = 'cotizacion'").get(id) as Record<string, unknown> | undefined);
}

export function cotizacionesDe(db: DatabaseSync, proyectoId: number): Documento[] {
  return (db.prepare("SELECT * FROM documentos WHERE proyecto_id = ? AND tipo = 'cotizacion' ORDER BY partida_indice, version DESC")
    .all(proyectoId) as Record<string, unknown>[]).map((f) => leer(f)!);
}

export function folioDeCotizacion(numero: number, d: Pick<Documento, "partida_indice" | "version" | "es_final">): string {
  return textoDocumento({ proyecto: numero, partida: d.partida_indice, fase: null }, "cotizacion", d.es_final ? "F" : d.version);
}

function bitacora(db: DatabaseSync, proyectoId: number, evento: string, detalle: string, actor: Usuario) {
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, ?, ?, ?)").run(proyectoId, evento, detalle, actor.id);
}

/** Proyecto nuevo con el siguiente folio libre. */
export function crearProyecto(
  db: DatabaseSync,
  datos: { cliente: string; telefono?: string; descripcion: string; tipo?: "chico" | "mediano" | "grande" | null },
  actor: Usuario,
): number {
  const nombre = datos.cliente.trim();
  if (!nombre) throw new ErrorDeFlujo("Falta el nombre del cliente.");
  const usados = (db.prepare("SELECT numero FROM proyectos").all() as Array<{ numero: number }>).map((r) => r.numero);
  const numero = siguienteFolio(usados);
  const existente = db.prepare("SELECT id FROM clientes WHERE lower(nombre) = lower(?)").get(nombre) as { id: number } | undefined;
  const clienteId = existente?.id ??
    Number(db.prepare("INSERT INTO clientes (nombre, telefono) VALUES (?, ?)").run(nombre, datos.telefono?.trim() || null).lastInsertRowid);
  const id = Number(db.prepare("INSERT INTO proyectos (numero, cliente_id, descripcion, etapa, tipo, fecha_cotizacion) VALUES (?, ?, ?, 'prospecto', ?, date('now', 'localtime'))")
    .run(numero, clienteId, datos.descripcion.trim(), datos.tipo ?? null).lastInsertRowid);
  db.prepare("INSERT INTO partidas (proyecto_id, indice, nombre) VALUES (?, 1, ?)").run(id, datos.descripcion.trim());
  bitacora(db, id, "proyecto_creado", `Folio ${numero}`, actor);
  return id;
}

/** Abre una cotización en borrador (versión siguiente, copiando la última si existe). */
export function abrirBorrador(db: DatabaseSync, proyectoId: number, actor: Usuario, partida = 1): number {
  const abierto = db.prepare("SELECT id FROM documentos WHERE proyecto_id = ? AND partida_indice = ? AND tipo = 'cotizacion' AND estado IN ('borrador', 'en_revision')")
    .get(proyectoId, partida) as { id: number } | undefined;
  if (abierto) return abierto.id;
  const fotos = (db.prepare("SELECT count(*) AS n FROM evidencias WHERE proyecto_id = ? AND tipo = 'espacio' AND ruta IS NOT NULL").get(proyectoId) as { n: number }).n;
  // La regla de las dos fotos es para clientes nuevos; los proyectos del histórico ya estaban cotizados sin ella.
  const importado = (db.prepare("SELECT importado FROM proyectos WHERE id = ?").get(proyectoId) as { importado: number } | undefined)?.importado === 1;
  if (fotos < 2 && !importado) throw new ErrorDeFlujo(`Sin dos fotos del espacio no se cotiza (hay ${fotos}). Súbelas en la ficha del proyecto.`);
  const ultima = leer(db.prepare("SELECT * FROM documentos WHERE proyecto_id = ? AND partida_indice = ? AND tipo = 'cotizacion' ORDER BY version DESC LIMIT 1")
    .get(proyectoId, partida) as Record<string, unknown> | undefined);
  const version = (ultima?.version ?? 0) + 1;
  // Una versión nueva de una cotización hecha fuera empieza en blanco (con su descripción): el archivo no se copia.
  const externa = ultima && "externo" in ultima.datos;
  const datos = !ultima ? datosIniciales(db) : externa ? { ...datosIniciales(db), notas: ultima.datos.notas } : ultima.datos;
  const id = Number(db.prepare("INSERT INTO documentos (proyecto_id, partida_indice, tipo, version, estado, datos_json, total_centavos, creado_por) VALUES (?, ?, 'cotizacion', ?, 'borrador', ?, ?, ?)")
    .run(proyectoId, partida, version, JSON.stringify(datos), totalVigente(datos), actor.id).lastInsertRowid);
  bitacora(db, proyectoId, "cotizacion_abierta", `Versión ${version}`, actor);
  return id;
}

export function guardarBorrador(db: DatabaseSync, id: number, datos: DatosCotizacion, actor: Usuario) {
  const d = documento(db, id);
  if (!d) throw new ErrorDeFlujo("No existe la cotización.");
  if (d.estado === "aprobado" || d.estado === "anulado") throw new ErrorDeFlujo("Una cotización aprobada no se edita: abre una versión nueva.");
  // Si Leska cambia algo que ya estaba en revisión, regresa a borrador.
  const estado = d.estado === "en_revision" && actor.rol !== "dueno" ? "borrador" : d.estado;
  db.prepare("UPDATE documentos SET datos_json = ?, total_centavos = ?, estado = ? WHERE id = ?")
    .run(JSON.stringify(datos), totalVigente(datos), estado, id);
}

/** Lo que impide aprobar. Vacío = se puede aprobar. */
export function faltantes(datos: DatosCotizacion): string[] {
  const f: string[] = [];
  const nombres = nombresOpciones(datos);
  nombres.forEach((nombre, k) => {
    const prefijo = tieneOpciones(datos) ? `${nombre}, material` : "Material";
    const lineas = entradaDeOpcion(datos, k).materiales.filter((l) => l.descripcion.trim() || l.precioUnitario);
    if (lineas.length === 0) f.push(tieneOpciones(datos) ? `${nombre}: agrega al menos un material.` : "Agrega al menos un material.");
    lineas.forEach((l, i) => {
      if (!l.descripcion.trim()) f.push(`${prefijo} ${i + 1}: falta la descripción.`);
      if (!(l.cantidad > 0)) f.push(`${prefijo} ${i + 1}: la cantidad debe ser mayor que cero.`);
      if (!(l.precioUnitario > 0)) f.push(`${prefijo} ${i + 1}: falta el precio.`);
    });
    const r = calcularCotizacion({ ...entradaDeOpcion(datos, k), materiales: lineas });
    if (r.total <= 0) f.push(tieneOpciones(datos) ? `${nombre}: el total está en cero.` : "El total está en cero.");
    f.push(...r.avisos);
  });
  if (!datos.plazo.trim()) f.push("Falta el plazo.");
  return f;
}

export function enviarARevision(db: DatabaseSync, id: number, actor: Usuario) {
  const d = documento(db, id);
  if (!d || d.estado !== "borrador") throw new ErrorDeFlujo("Solo un borrador se manda a revisión.");
  const f = faltantes(d.datos);
  if (f.length) throw new ErrorDeFlujo(f.join(" "));
  db.prepare("UPDATE documentos SET estado = 'en_revision' WHERE id = ?").run(id);
  bitacora(db, d.proyecto_id, "cotizacion_en_revision", `Versión ${d.version}`, actor);
}

export function aprobar(db: DatabaseSync, id: number, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar aprueba cotizaciones.");
  const d = documento(db, id);
  if (!d || (d.estado !== "borrador" && d.estado !== "en_revision")) throw new ErrorDeFlujo("Esta cotización no está pendiente.");
  const f = faltantes(d.datos);
  if (f.length) throw new ErrorDeFlujo(f.join(" "));
  // Se guarda solo lo capturado (sin renglones vacíos) para que el documento quede limpio.
  const soloCapturados = (m: DatosCotizacion["materiales"]) => m.filter((l) => l.descripcion.trim());
  const limpio: DatosCotizacion = {
    ...d.datos,
    materiales: soloCapturados(d.datos.materiales),
    opciones: d.datos.opciones?.map((o) => ({ ...o, materiales: soloCapturados(o.materiales) })),
  };
  const total = totalVigente(limpio);
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE documentos SET es_final = 0 WHERE proyecto_id = ? AND partida_indice = ? AND tipo = 'cotizacion'").run(d.proyecto_id, d.partida_indice);
    db.prepare("UPDATE documentos SET estado = 'aprobado', es_final = 1, datos_json = ?, total_centavos = ?, aprobado_por = ?, aprobado_en = datetime('now', 'localtime') WHERE id = ?")
      .run(JSON.stringify(limpio), total, actor.id, id);
    const suma = db.prepare("SELECT sum(total_centavos) AS t FROM documentos WHERE proyecto_id = ? AND tipo = 'cotizacion' AND es_final = 1").get(d.proyecto_id) as { t: number };
    db.prepare("UPDATE proyectos SET total_centavos = ?, etapa = CASE WHEN etapa = 'prospecto' THEN 'cotizado' ELSE etapa END WHERE id = ?").run(suma.t, d.proyecto_id);
    bitacora(db, d.proyecto_id, "cotizacion_aprobada", `Versión ${d.version}, total ${total}`, actor);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** Omar regresa la cotización a Leska con un comentario. */
export function regresar(db: DatabaseSync, id: number, comentario: string, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar regresa cotizaciones.");
  const d = documento(db, id);
  if (!d || d.estado !== "en_revision") throw new ErrorDeFlujo("Esta cotización no está en revisión.");
  db.prepare("UPDATE documentos SET estado = 'borrador' WHERE id = ?").run(id);
  bitacora(db, d.proyecto_id, "cotizacion_regresada", comentario.trim() || "Sin comentario", actor);
}

/** El cliente eligió una de las opciones: ese total es el que cuenta para el proyecto y el contrato. */
export function elegirOpcion(db: DatabaseSync, id: number, indice: number, actor: Usuario) {
  const d = documento(db, id);
  if (!d || (d.estado !== "aprobado" && d.estado !== "enviado")) throw new ErrorDeFlujo("Primero se aprueba la cotización.");
  if (indice < 0 || indice >= nombresOpciones(d.datos).length) throw new ErrorDeFlujo("Esa opción no existe.");
  const datos = { ...d.datos, opcionElegida: indice };
  const total = totalVigente(datos);
  db.prepare("UPDATE documentos SET datos_json = ?, total_centavos = ? WHERE id = ?").run(JSON.stringify(datos), total, id);
  if (d.es_final) {
    const suma = db.prepare("SELECT sum(total_centavos) AS t FROM documentos WHERE proyecto_id = ? AND tipo = 'cotizacion' AND es_final = 1").get(d.proyecto_id) as { t: number };
    db.prepare("UPDATE proyectos SET total_centavos = ? WHERE id = ?").run(suma.t, d.proyecto_id);
  }
  bitacora(db, d.proyecto_id, "opcion_elegida", `${nombresOpciones(d.datos)[indice]} · ${total}`, actor);
}
