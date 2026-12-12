/**
 * Flujo del contrato: igual que la cotización (borrador → con Omar → aprobado .F),
 * pero solo se puede abrir sobre cotizaciones ya aprobadas, y no se genera mientras
 * quede algún candado en rojo. La firma de Omar se agrega sola al aprobar.
 */
import type { DatabaseSync } from "node:sqlite";
import { parametro } from "../db/index.ts";
import { sumarDias, hoyEnTaller } from "../fechas.ts";
import { textoDocumento } from "../folios.ts";
import { cotizacionesDe, folioDeCotizacion, ErrorDeFlujo } from "../cotizacion/documentos.ts";
import type { Usuario } from "../sesion.ts";
import { entregaCalculada, totalContrato, type DatosContrato, type Proveedor } from "./redaccion.ts";

export interface Contrato {
  id: number;
  proyecto_id: number;
  version: number;
  es_final: number;
  fase: number | null;
  estado: "borrador" | "en_revision" | "aprobado" | "enviado" | "anulado";
  datos: DatosContrato;
  total_centavos: number | null;
  aprobado_en: string | null;
}

export { revisar, bloqueos, type Revision } from "./revision.ts";
import { revisar, bloqueos, type Revision } from "./revision.ts";

export function redaccionesAprobadas(db: DatabaseSync) {
  return { tresPagos: redaccionAprobada(db, "tres_pagos"), apartado: redaccionAprobada(db, "apartado") };
}

const CLAVES_PROVEEDOR = ["nombre", "representante", "rfc", "domicilio", "telefono", "correo", "ciudad"] as const;

export function proveedor(db: DatabaseSync): Proveedor {
  const p = {} as Record<string, string>;
  for (const k of CLAVES_PROVEEDOR) {
    const fila = db.prepare("SELECT valor FROM parametros WHERE clave = ?").get(`proveedor_${k}`) as { valor: string } | undefined;
    p[k] = fila?.valor ?? "";
  }
  return p as unknown as Proveedor;
}

export function guardarProveedor(db: DatabaseSync, datos: Partial<Proveedor>, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar cambia los datos de Pacific.");
  const up = db.prepare("INSERT INTO parametros (clave, valor, descripcion) VALUES (?, ?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor");
  for (const k of CLAVES_PROVEEDOR) if (datos[k] !== undefined) up.run(`proveedor_${k}`, String(datos[k]).trim(), `Dato de Pacific en contratos: ${k}`);
}

export function redaccionAprobada(db: DatabaseSync, clave: "tres_pagos" | "apartado"): boolean {
  return parametro(db, `redaccion_${clave}_aprobada`) === "1";
}

export function aprobarRedaccion(db: DatabaseSync, clave: "tres_pagos" | "apartado", actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar aprueba la redacción de cláusulas.");
  db.prepare("UPDATE parametros SET valor = '1' WHERE clave = ?").run(`redaccion_${clave}_aprobada`);
  db.prepare("INSERT INTO bitacora (evento, detalle, actor_id) VALUES ('redaccion_aprobada', ?, ?)").run(clave, actor.id);
}

function leer(fila: Record<string, unknown> | undefined): Contrato | null {
  if (!fila) return null;
  return { ...(fila as unknown as Contrato), datos: JSON.parse(String(fila.datos_json)) };
}

export function contrato(db: DatabaseSync, id: number): Contrato | null {
  return leer(db.prepare("SELECT * FROM documentos WHERE id = ? AND tipo = 'contrato'").get(id) as Record<string, unknown> | undefined);
}

export function contratosDe(db: DatabaseSync, proyectoId: number): Contrato[] {
  return (db.prepare("SELECT * FROM documentos WHERE proyecto_id = ? AND tipo = 'contrato' ORDER BY version DESC").all(proyectoId) as Record<string, unknown>[])
    .map((f) => leer(f)!);
}

export function folioDeContrato(numero: number, c: Pick<Contrato, "version" | "es_final" | "datos">): string {
  return textoDocumento({ proyecto: numero, partida: 1, fase: c.datos.fase }, "contrato", c.es_final ? "F" : c.version);
}

interface ProyectoCliente {
  id: number;
  numero: number;
  tipo: string | null;
  cliente_id: number | null;
  cliente: string | null;
  domicilio: string | null;
}

export function proyectoYCliente(db: DatabaseSync, proyectoId: number): ProyectoCliente {
  return db.prepare(`SELECT p.id, p.numero, p.tipo, p.cliente_id, c.nombre AS cliente, c.domicilio
                     FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?`).get(proyectoId) as unknown as ProyectoCliente;
}

/** Cotizaciones finales del proyecto, listas para entrar al contrato. */
export function partidasDisponibles(db: DatabaseSync, proyectoId: number) {
  const p = proyectoYCliente(db, proyectoId);
  const descripcion = db.prepare("SELECT descripcion FROM proyectos WHERE id = ?").get(proyectoId) as { descripcion: string };
  return cotizacionesDe(db, proyectoId)
    .filter((c) => (c.estado === "aprobado" || c.estado === "enviado") && c.es_final)
    .map((c) => ({
      folioCotizacion: folioDeCotizacion(p.numero, c),
      titulo: (db.prepare("SELECT nombre FROM partidas WHERE proyecto_id = ? AND indice = ?").get(proyectoId, c.partida_indice) as { nombre: string } | undefined)?.nombre || descripcion.descripcion,
      descripcion: c.datos.notas,
      total: c.total_centavos ?? 0,
    }));
}

const PLAZO_POR_TIPO: Record<string, number> = { chico: 3, mediano: 5, grande: 8 };

export function datosInicialesContrato(db: DatabaseSync, proyectoId: number): DatosContrato {
  const p = proyectoYCliente(db, proyectoId);
  const hoy = hoyEnTaller();
  return {
    partidas: partidasDisponibles(db, proyectoId),
    esquema: "60/40",
    porcentajes: [60, 40],
    apartado: false,
    formaPago: "transferencia",
    plazo: { semanas: PLAZO_POR_TIPO[p.tipo ?? ""] ?? 6, dias: 0 },
    fechaFirma: hoy,
    fechaLimiteAnticipo: sumarDias(hoy, 2),
    entregaManual: null,
    entrega: "con_instalacion",
    materialCliente: false,
    fase: null,
  };
}


function bitacora(db: DatabaseSync, proyectoId: number, evento: string, detalle: string, actor: Usuario) {
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, ?, ?, ?)").run(proyectoId, evento, detalle, actor.id);
}

export function abrirBorradorContrato(db: DatabaseSync, proyectoId: number, actor: Usuario): number {
  const abierto = db.prepare("SELECT id FROM documentos WHERE proyecto_id = ? AND tipo = 'contrato' AND estado IN ('borrador', 'en_revision')").get(proyectoId) as { id: number } | undefined;
  if (abierto) return abierto.id;
  if (partidasDisponibles(db, proyectoId).length === 0) throw new ErrorDeFlujo("Primero Omar tiene que aprobar la cotización.");
  const sinElegir = cotizacionesDe(db, proyectoId).find((c) => c.es_final && (c.datos.opciones?.length ?? 0) > 0 && (c.datos.opcionElegida ?? null) === null);
  if (sinElegir) throw new ErrorDeFlujo("La cotización tiene varias opciones: marca cuál eligió el cliente antes de hacer el contrato.");
  const ultimo = contratosDe(db, proyectoId)[0];
  const previos = ultimo ? (({ externo: _archivo, ...resto }) => resto)(ultimo.datos as DatosContrato & { externo?: unknown }) : null;
  const datos = previos ? { ...previos, partidas: partidasDisponibles(db, proyectoId) } : datosInicialesContrato(db, proyectoId);
  const version = (ultimo?.version ?? 0) + 1;
  const id = Number(db.prepare("INSERT INTO documentos (proyecto_id, tipo, version, fase, estado, datos_json, total_centavos, creado_por) VALUES (?, 'contrato', ?, ?, 'borrador', ?, ?, ?)")
    .run(proyectoId, version, datos.fase, JSON.stringify(datos), totalContrato(datos), actor.id).lastInsertRowid);
  bitacora(db, proyectoId, "contrato_abierto", `Versión ${version}`, actor);
  return id;
}

export function guardarContrato(db: DatabaseSync, id: number, datos: DatosContrato, domicilioCliente: string, actor: Usuario) {
  const c = contrato(db, id);
  if (!c) throw new ErrorDeFlujo("No existe el contrato.");
  if (c.estado !== "borrador" && c.estado !== "en_revision") throw new ErrorDeFlujo("Un contrato aprobado no se edita: abre una versión nueva.");
  // El total y las partidas salen de las cotizaciones aprobadas, nunca del formulario.
  const disponibles = partidasDisponibles(db, c.proyecto_id);
  const elegidas = disponibles.filter((p) => datos.partidas.some((x) => x.folioCotizacion === p.folioCotizacion))
    .map((p) => ({ ...p, descripcion: datos.partidas.find((x) => x.folioCotizacion === p.folioCotizacion)?.descripcion ?? p.descripcion }));
  // Solo Omar mueve la fecha de entrega.
  const entregaManual = actor.rol === "dueno" ? datos.entregaManual : c.datos.entregaManual;
  const limpio: DatosContrato = { ...datos, partidas: elegidas, entregaManual };
  const estado = c.estado === "en_revision" && actor.rol !== "dueno" ? "borrador" : c.estado;
  db.prepare("UPDATE documentos SET datos_json = ?, total_centavos = ?, fase = ?, estado = ? WHERE id = ?")
    .run(JSON.stringify(limpio), totalContrato(limpio), limpio.fase, estado, id);
  const p = proyectoYCliente(db, c.proyecto_id);
  if (p.cliente_id) db.prepare("UPDATE clientes SET domicilio = ? WHERE id = ?").run(domicilioCliente.trim() || null, p.cliente_id);
}

function revisarGuardado(db: DatabaseSync, c: Contrato): Revision[] {
  const p = proyectoYCliente(db, c.proyecto_id);
  return revisar(c.datos, { nombre: p.cliente ?? "", domicilio: p.domicilio ?? "" }, proveedor(db), redaccionesAprobadas(db));
}

export function enviarContrato(db: DatabaseSync, id: number, actor: Usuario) {
  const c = contrato(db, id);
  if (!c || c.estado !== "borrador") throw new ErrorDeFlujo("Solo un borrador se manda a revisión.");
  const b = bloqueos(revisarGuardado(db, c));
  if (b.length) throw new ErrorDeFlujo(`Falta: ${b.join("; ")}.`);
  db.prepare("UPDATE documentos SET estado = 'en_revision' WHERE id = ?").run(id);
  bitacora(db, c.proyecto_id, "contrato_en_revision", `Versión ${c.version}`, actor);
}

export function aprobarContrato(db: DatabaseSync, id: number, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar aprueba contratos.");
  const c = contrato(db, id);
  if (!c || (c.estado !== "borrador" && c.estado !== "en_revision")) throw new ErrorDeFlujo("Este contrato no está pendiente.");
  const b = bloqueos(revisarGuardado(db, c));
  if (b.length) throw new ErrorDeFlujo(`Falta: ${b.join("; ")}.`);
  const entrega = c.datos.entregaManual?.fecha ?? entregaCalculada(c.datos);
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE documentos SET es_final = 0 WHERE proyecto_id = ? AND tipo = 'contrato'").run(c.proyecto_id);
    db.prepare("UPDATE documentos SET estado = 'aprobado', es_final = 1, aprobado_por = ?, aprobado_en = datetime('now', 'localtime') WHERE id = ?").run(actor.id, id);
    db.prepare(`UPDATE proyectos SET entrega_estimada = ?, total_centavos = ?,
                etapa = CASE WHEN etapa IN ('prospecto', 'cotizado') THEN ? ELSE etapa END WHERE id = ?`)
      .run(entrega, c.total_centavos, c.datos.apartado ? "apartado" : "contratado", c.proyecto_id);
    bitacora(db, c.proyecto_id, "contrato_aprobado", `Versión ${c.version}, entrega ${entrega}`, actor);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function regresarContrato(db: DatabaseSync, id: number, comentario: string, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar regresa contratos.");
  const c = contrato(db, id);
  if (!c || c.estado !== "en_revision") throw new ErrorDeFlujo("Este contrato no está en revisión.");
  db.prepare("UPDATE documentos SET estado = 'borrador' WHERE id = ?").run(id);
  bitacora(db, c.proyecto_id, "contrato_regresado", comentario.trim() || "Sin comentario", actor);
}
