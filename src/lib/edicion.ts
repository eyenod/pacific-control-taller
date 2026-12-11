/**
 * Edición de los datos generales de un proyecto (dic 2026).
 * La app es la fuente oficial: el Excel maestro quedó como histórico y no se sincroniza.
 *  - Cada cambio queda en la bitácora: quién, cuándo, antes → después.
 *  - Al corregir un campo se quitan los avisos de importación de ese tipo.
 *  - En proyectos creados en la app, etapa y total los mueven cotización, contrato y pagos.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorDeFlujo } from "./cotizacion/documentos.ts";
import { ETAPAS } from "./etapas.ts";
import { formatoPesos } from "./dinero.ts";
import { claveCliente } from "./importacion/maestro.ts";
import type { Usuario } from "./sesion.ts";

export interface DatosEditables {
  cliente: string;
  descripcion: string;
  etapa: string;
  fechaCotizacion: string | null;
  fechaAnticipo: string | null;
  entregaEstimada: string | null;
  entregaReal: string | null;
  total: number | null; // centavos
  comision: number | null; // centavos
}

interface Fila {
  id: number; numero: number; hoja_origen: string | null; importado: number; cliente_id: number | null; cliente: string | null;
  descripcion: string; etapa: string; fecha_cotizacion: string | null; fecha_anticipo: string | null;
  entrega_estimada: string | null; entrega_real: string | null; total_centavos: number | null; comision_centavos: number | null;
}

/** Qué avisos de importación quedan resueltos al corregir cada campo. */
const AVISOS_POR_CAMPO: Record<string, string[]> = {
  cliente: ["sin_cliente"],
  descripcion: ["continuacion"],
  etapa: ["color_sin_leyenda"],
  fechaCotizacion: ["fecha"],
  fechaAnticipo: ["fecha", "fechas"],
  entregaEstimada: ["fecha", "fechas"],
  entregaReal: ["fecha"],
  total: ["monto", "anticipo_mayor", "comision"],
  comision: ["monto", "comision"],
};

const NOMBRES: Record<keyof DatosEditables, string> = {
  cliente: "Cliente", descripcion: "Descripción", etapa: "Etapa", fechaCotizacion: "Solicitud",
  fechaAnticipo: "Anticipo", entregaEstimada: "Entrega estimada", entregaReal: "Entrega final",
  total: "Total", comision: "Comisión",
};

function fechaValida(f: string | null, nombre: string): string | null {
  if (!f) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  if (!m || !d || d.getUTCMonth() !== +m[2] - 1 || +m[1] < 2015 || +m[1] > 2040) throw new ErrorDeFlujo(`${nombre}: fecha inválida.`);
  return f;
}

function mostrar(campo: keyof DatosEditables, v: string | number | null): string {
  if (v === null || v === "") return "vacío";
  if (campo === "total" || campo === "comision") return formatoPesos(Number(v));
  if (campo === "etapa") return ETAPAS[String(v)]?.nombre ?? String(v);
  return String(v);
}

export function datosDe(db: DatabaseSync, proyectoId: number): Fila {
  const p = db.prepare(`SELECT p.id, p.numero, p.hoja_origen, p.importado, p.cliente_id, c.nombre AS cliente, p.descripcion, p.etapa,
      p.fecha_cotizacion, p.fecha_anticipo, p.entrega_estimada, p.entrega_real, p.total_centavos, p.comision_centavos
    FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?`).get(proyectoId) as Fila | undefined;
  if (!p) throw new ErrorDeFlujo("El proyecto no existe.");
  return p;
}

/** Guarda los cambios y devuelve la lista de lo que cambió (vacía si nada). */
export function editarProyecto(db: DatabaseSync, proyectoId: number, d: DatosEditables, actor: Usuario): string[] {
  const p = datosDe(db, proyectoId);
  const nuevo: DatosEditables = {
    cliente: d.cliente.trim().replace(/\s+/g, " "),
    descripcion: d.descripcion.trim(),
    etapa: d.etapa,
    fechaCotizacion: fechaValida(d.fechaCotizacion, "Solicitud"),
    fechaAnticipo: fechaValida(d.fechaAnticipo, "Anticipo"),
    entregaEstimada: fechaValida(d.entregaEstimada, "Entrega estimada"),
    entregaReal: fechaValida(d.entregaReal, "Entrega final"),
    total: d.total,
    comision: d.comision,
  };
  if (!nuevo.cliente) throw new ErrorDeFlujo("Escribe el nombre del cliente.");
  if (!(nuevo.etapa in ETAPAS)) throw new ErrorDeFlujo("Etapa no válida.");
  if (nuevo.total !== null && nuevo.total < 0) throw new ErrorDeFlujo("El total no puede ser negativo.");
  if (nuevo.comision !== null && nuevo.comision < 0) throw new ErrorDeFlujo("La comisión no puede ser negativa.");
  if (nuevo.total !== null && nuevo.comision !== null && nuevo.comision > nuevo.total)
    throw new ErrorDeFlujo("La comisión no puede ser mayor que el total.");
  if (p.importado === 0) {
    // En la app, etapa y total los mueve el flujo (cotización aprobada, contrato, pagos).
    if (nuevo.etapa !== p.etapa && !["pausado", "cancelado"].includes(nuevo.etapa) && !["pausado", "cancelado"].includes(p.etapa))
      throw new ErrorDeFlujo("En proyectos de la app la etapa avanza sola; aquí solo se puede pausar o cancelar.");
    nuevo.total = p.total_centavos;
  }

  const antes: DatosEditables = {
    cliente: p.cliente ?? "", descripcion: p.descripcion, etapa: p.etapa, fechaCotizacion: p.fecha_cotizacion,
    fechaAnticipo: p.fecha_anticipo, entregaEstimada: p.entrega_estimada, entregaReal: p.entrega_real,
    total: p.total_centavos, comision: p.comision_centavos,
  };
  const cambios = (Object.keys(NOMBRES) as Array<keyof DatosEditables>).filter((k) => (antes[k] ?? null) !== (nuevo[k] ?? null));
  if (cambios.length === 0) return [];

  db.exec("BEGIN");
  try {
    if (cambios.includes("cliente")) {
      const compartido = p.cliente_id !== null &&
        (db.prepare("SELECT count(*) AS n FROM proyectos WHERE cliente_id = ?").get(p.cliente_id) as { n: number }).n > 1;
      if (p.cliente_id !== null && !compartido) {
        db.prepare("UPDATE clientes SET nombre = ? WHERE id = ?").run(nuevo.cliente, p.cliente_id);
      } else {
        // El cliente se comparte con otros proyectos: este pasa a otro cliente (existente si se llama igual).
        const clave = claveCliente(nuevo.cliente);
        const existente = (db.prepare("SELECT id, nombre FROM clientes").all() as Array<{ id: number; nombre: string }>)
          .find((c) => claveCliente(c.nombre) === clave);
        const id = existente?.id ?? Number(db.prepare("INSERT INTO clientes (nombre) VALUES (?)").run(nuevo.cliente).lastInsertRowid);
        db.prepare("UPDATE proyectos SET cliente_id = ? WHERE id = ?").run(id, p.id);
      }
    }
    db.prepare(`UPDATE proyectos SET descripcion = ?, etapa = ?, fecha_cotizacion = ?, fecha_anticipo = ?, entrega_estimada = ?,
        entrega_real = ?, total_centavos = ?, comision_centavos = ? WHERE id = ?`)
      .run(nuevo.descripcion, nuevo.etapa, nuevo.fechaCotizacion, nuevo.fechaAnticipo, nuevo.entregaEstimada,
        nuevo.entregaReal, nuevo.total, nuevo.comision, p.id);

    const detalle = cambios.map((k) => `${NOMBRES[k]}: ${mostrar(k, antes[k])} → ${mostrar(k, nuevo[k])}`);
    db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, 'editado', ?, ?)")
      .run(p.id, detalle.join("; "), actor.id);

    if (p.importado === 1 && p.hoja_origen) {
      const tipos = [...new Set(cambios.flatMap((k) => AVISOS_POR_CAMPO[k] ?? []))];
      const quitar = db.prepare("DELETE FROM avisos_importacion WHERE numero = ? AND hoja = ? AND tipo = ?");
      for (const t of tipos) quitar.run(p.numero, p.hoja_origen, t);
    }
    db.exec("COMMIT");
    return detalle;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** "Ya lo revisé": quita un aviso que no se arregla editando (folio repetido, folio escrito distinto). */
export function descartarAviso(db: DatabaseSync, proyectoId: number, avisoId: number, actor: Usuario) {
  const p = datosDe(db, proyectoId);
  const a = db.prepare("SELECT detalle FROM avisos_importacion WHERE id = ? AND numero = ? AND hoja = ?")
    .get(avisoId, p.numero, p.hoja_origen) as { detalle: string } | undefined;
  if (!a) return;
  db.prepare("DELETE FROM avisos_importacion WHERE id = ?").run(avisoId);
  db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, 'aviso_revisado', ?, ?)")
    .run(p.id, a.detalle, actor.id);
}

/** Historial de cambios del proyecto, del más reciente al más viejo. */
export function cambiosDe(db: DatabaseSync, proyectoId: number) {
  return db.prepare(`SELECT b.evento, b.detalle, b.creado_en, u.nombre AS quien FROM bitacora b
      LEFT JOIN usuarios u ON u.id = b.actor_id
      WHERE b.proyecto_id = ? AND b.evento IN ('editado', 'aviso_revisado') ORDER BY b.id DESC`)
    .all(proyectoId) as Array<{ evento: string; detalle: string; creado_en: string; quien: string | null }>;
}
