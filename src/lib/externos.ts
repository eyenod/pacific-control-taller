/**
 * Cotizaciones y contratos que ya se hicieron fuera de la app (dic 2026).
 * Proyectos que venían del Excel con su cotización en PDF/Excel y su contrato firmado en papel:
 * se suben tal cual, sin rehacerlos, para poder registrar pagos, recibos y fotos de entrega.
 *  - El archivo original es el documento: la app no lo vuelve a generar ni a firmar.
 *  - Quedan como aprobados (ya se mandaron al cliente), con quién los registró en la bitácora.
 *  - A la copia del Drive sube el archivo original, no un PDF generado.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorDeFlujo, cotizacionesDe, datosIniciales } from "./cotizacion/documentos.ts";
import { textoDocumento } from "./folios.ts";
import { contratosDe, partidasDisponibles, proyectoYCliente } from "./contratos/documentos.ts";
import { FORMAS_PAGO, totalContrato, type DatosContrato, type Esquema, type FormaPago } from "./contratos/redaccion.ts";
import { formatoPesos, type Centavos } from "./dinero.ts";
import { sumarDias, type Fecha } from "./fechas.ts";
import type { Usuario } from "./sesion.ts";

export interface Externo {
  archivo: string; // ruta relativa en PACIFIC_ARCHIVOS
  nombreOriginal: string;
  registradoPor: string;
}

export const esExterno = (datos: unknown): datos is { externo: Externo } =>
  typeof datos === "object" && datos !== null && "externo" in datos && Boolean((datos as { externo?: unknown }).externo);

function bitacora(db: DatabaseSync, proyectoId: number, evento: string, detalle: string, actor: Usuario) {
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, ?, ?, ?)").run(proyectoId, evento, detalle, actor.id);
}

/** Al registrar un total real se quitan los avisos de monto que traía el Excel. */
function quitarAvisosDeMonto(db: DatabaseSync, proyectoId: number) {
  db.prepare(`DELETE FROM avisos_importacion WHERE tipo IN ('monto', 'anticipo_mayor') AND (numero, hoja) IN
      (SELECT numero, hoja_origen FROM proyectos WHERE id = ? AND importado = 1)`).run(proyectoId);
}

function fecha(f: string | null | undefined, nombre: string): Fecha | null {
  if (!f) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(Date.parse(`${f}T12:00:00Z`))) throw new ErrorDeFlujo(`${nombre}: fecha inválida.`);
  return f;
}

/** ¿Se puede registrar algo hecho fuera? Solo si en la app no se empezó ya ese documento. */
export function puedeRegistrar(db: DatabaseSync, proyectoId: number) {
  const cot = cotizacionesDe(db, proyectoId);
  const con = contratosDe(db, proyectoId);
  return {
    cotizacion: cot.length === 0,
    contrato: con.length === 0,
  };
}

export interface CotizacionExterna {
  archivo: string;
  nombreOriginal: string;
  total: Centavos;
  descripcion: string;
}

export function registrarCotizacionExterna(db: DatabaseSync, proyectoId: number, c: CotizacionExterna, actor: Usuario): number {
  if (!puedeRegistrar(db, proyectoId).cotizacion) throw new ErrorDeFlujo("Este proyecto ya tiene cotización en la app.");
  if (!(c.total > 0)) throw new ErrorDeFlujo("Escribe el total de la cotización.");
  if (!c.archivo) throw new ErrorDeFlujo("Sube el archivo de la cotización.");
  const p = proyectoYCliente(db, proyectoId);
  const datos = {
    ...datosIniciales(db),
    materiales: [],
    notas: c.descripcion.trim(),
    externo: { archivo: c.archivo, nombreOriginal: c.nombreOriginal, registradoPor: actor.nombre } satisfies Externo,
  };
  db.exec("BEGIN");
  try {
    const id = Number(db.prepare(`INSERT INTO documentos (proyecto_id, partida_indice, tipo, version, es_final, estado, datos_json, total_centavos, creado_por, aprobado_en)
        VALUES (?, 1, 'cotizacion', 1, 1, 'aprobado', ?, ?, ?, datetime('now', 'localtime'))`)
      .run(proyectoId, JSON.stringify(datos), c.total, actor.id).lastInsertRowid);
    db.prepare(`UPDATE proyectos SET total_centavos = coalesce(total_centavos, ?),
        etapa = CASE WHEN etapa = 'prospecto' THEN 'cotizado' ELSE etapa END WHERE id = ?`).run(c.total, proyectoId);
    quitarAvisosDeMonto(db, proyectoId);
    bitacora(db, proyectoId, "cotizacion_externa", `${textoDocumento({ proyecto: p.numero, partida: 1, fase: null }, "cotizacion", "F")} hecha fuera de la app (${c.nombreOriginal}), ${formatoPesos(c.total)}`, actor);
    db.exec("COMMIT");
    return id;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export interface ContratoExterno {
  archivo: string;
  nombreOriginal: string;
  /** Solo si no hay cotización: con cotización, el total sale de ella. */
  total: Centavos | null;
  esquema: Extract<Esquema, "60/40" | "50/30/20">;
  apartado: boolean;
  formaPago: FormaPago;
  fechaFirma: string;
  entrega: string | null; // fecha comprometida en el contrato
}

export function registrarContratoExterno(db: DatabaseSync, proyectoId: number, c: ContratoExterno, actor: Usuario): number {
  if (!puedeRegistrar(db, proyectoId).contrato) throw new ErrorDeFlujo("Este proyecto ya tiene contrato en la app.");
  if (!c.archivo) throw new ErrorDeFlujo("Sube el archivo del contrato firmado.");
  if (!(c.formaPago in FORMAS_PAGO)) throw new ErrorDeFlujo("Forma de pago no válida.");
  if (!["60/40", "50/30/20"].includes(c.esquema)) throw new ErrorDeFlujo("Elige cómo se paga: 60/40 o 50/30/20.");
  const firma = fecha(c.fechaFirma, "Fecha de firma");
  if (!firma) throw new ErrorDeFlujo("Escribe la fecha en que se firmó el contrato.");
  const entrega = fecha(c.entrega, "Entrega");
  if (entrega && entrega < firma) throw new ErrorDeFlujo("La entrega no puede ser antes de la firma.");

  const p = proyectoYCliente(db, proyectoId);
  const descripcion = (db.prepare("SELECT descripcion FROM proyectos WHERE id = ?").get(proyectoId) as { descripcion: string }).descripcion;
  let partidas = partidasDisponibles(db, proyectoId);
  if (partidas.length === 0) {
    if (!(c.total && c.total > 0)) throw new ErrorDeFlujo("Escribe el total del contrato.");
    partidas = [{ folioCotizacion: `${p.numero} cot`, titulo: descripcion || "Proyecto", descripcion: "", total: c.total }];
  }
  const datos: DatosContrato & { externo: Externo } = {
    partidas,
    esquema: c.esquema,
    porcentajes: c.esquema === "60/40" ? [60, 40] : [50, 30, 20],
    apartado: c.apartado,
    formaPago: c.formaPago,
    plazo: { semanas: 6, dias: 0 },
    fechaFirma: firma,
    fechaLimiteAnticipo: firma,
    entregaManual: { fecha: entrega ?? sumarDias(firma, 42), motivo: entrega ? "Fecha del contrato firmado fuera de la app" : "Sin fecha en el contrato: 6 semanas desde la firma" },
    entrega: "con_instalacion",
    materialCliente: false,
    fase: null,
    externo: { archivo: c.archivo, nombreOriginal: c.nombreOriginal, registradoPor: actor.nombre },
  };
  const total = totalContrato(datos);
  db.exec("BEGIN");
  try {
    const id = Number(db.prepare(`INSERT INTO documentos (proyecto_id, tipo, version, es_final, estado, datos_json, total_centavos, creado_por, aprobado_en)
        VALUES (?, 'contrato', 1, 1, 'aprobado', ?, ?, ?, datetime('now', 'localtime'))`)
      .run(proyectoId, JSON.stringify(datos), total, actor.id).lastInsertRowid);
    db.prepare(`UPDATE proyectos SET total_centavos = ?, entrega_estimada = coalesce(entrega_estimada, ?),
        etapa = CASE WHEN etapa IN ('prospecto', 'cotizado') THEN ? ELSE etapa END WHERE id = ?`)
      .run(total, datos.entregaManual!.fecha, c.apartado ? "apartado" : "contratado", proyectoId);
    quitarAvisosDeMonto(db, proyectoId);
    bitacora(db, proyectoId, "contrato_externo",
      `${textoDocumento({ proyecto: p.numero, partida: 1, fase: null }, "contrato", "F")} firmado fuera de la app (${c.nombreOriginal}), ${formatoPesos(total)}, ${c.esquema}${c.apartado ? " con apartado" : ""}`, actor);
    db.exec("COMMIT");
    return id;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** Nombre del archivo en el Drive: folio + extensión original ("1168.F cot.pdf"). */
export function nombreEnDrive(numero: number, tipo: "cotizacion" | "contrato", ext: string): string {
  return `${textoDocumento({ proyecto: numero, partida: 1, fase: null }, tipo, "F")}${ext}`;
}
