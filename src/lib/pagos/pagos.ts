/**
 * Pagos y recibos. Candado: sin foto del comprobante no hay pago ni recibo.
 * El número de recibo, el concepto con porcentaje, la letra y el saldo salen solos.
 */
import type { DatabaseSync } from "node:sqlite";
import { porcentajeDe, type Centavos } from "../dinero.ts";
import { compararFechas, diasEntre, sumarDias, type Fecha } from "../fechas.ts";
import { textoRecibo } from "../folios.ts";
import { ErrorDeFlujo } from "../cotizacion/documentos.ts";
import { contratosDe, folioDeContrato } from "../contratos/documentos.ts";
import { calcularPagos, entregaComprometida, PORCENTAJE_APARTADO, type FormaPago, type Pago } from "../contratos/redaccion.ts";
import { porcentaje } from "../dinero.ts";
import type { Usuario } from "../sesion.ts";

export type Concepto = "apartado" | "anticipo" | "intermedio" | "liquidacion" | "otro";
export const CONCEPTOS: Record<Concepto, string> = {
  apartado: "Apartado de fecha", anticipo: "Anticipo", intermedio: "Pago intermedio", liquidacion: "Liquidación", otro: "Otro",
};

export interface PagoRegistrado {
  id: number;
  concepto: Concepto;
  monto_centavos: number;
  fecha: Fecha;
  forma: FormaPago;
  comprobante: string;
  recibo_documento_id: number | null;
}

export interface EstadoDeCuenta {
  contratoId: number;
  folioContrato: string;
  total: Centavos;
  programados: Pago[];
  apartado: Centavos | null;
  registrados: PagoRegistrado[];
  pagado: Centavos;
  saldo: Centavos;
  formaPago: FormaPago;
  fechaLimiteAnticipo: Fecha;
}

/** Estado de cuenta según el contrato final. null si todavía no hay contrato aprobado. */
export function estadoDeCuenta(db: DatabaseSync, proyectoId: number): EstadoDeCuenta | null {
  const numero = (db.prepare("SELECT numero FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number } | undefined)?.numero;
  const c = contratosDe(db, proyectoId).find((x) => x.estado === "aprobado" && x.es_final);
  if (!c || numero === undefined) return null;
  const registrados = db.prepare("SELECT id, concepto, monto_centavos, fecha, forma, comprobante, recibo_documento_id FROM pagos WHERE proyecto_id = ? ORDER BY fecha, id")
    .all(proyectoId) as unknown as PagoRegistrado[];
  const total = c.total_centavos ?? 0;
  const pagado = registrados.reduce((s, p) => s + p.monto_centavos, 0);
  return {
    contratoId: c.id,
    folioContrato: folioDeContrato(numero, c),
    total,
    programados: calcularPagos(c.datos),
    apartado: c.datos.apartado ? porcentaje(total, PORCENTAJE_APARTADO) : null,
    registrados,
    pagado,
    saldo: total - pagado,
    formaPago: c.datos.formaPago,
    fechaLimiteAnticipo: c.datos.fechaLimiteAnticipo,
  };
}

/** Lo que toca cobrar ahora: el siguiente pago programado menos lo ya abonado. */
export function siguientePago(e: EstadoDeCuenta): { monto: Centavos; concepto: Concepto } {
  if (e.saldo <= 0) return { monto: 0, concepto: "otro" };
  if (e.apartado !== null && e.pagado === 0) return { monto: e.apartado, concepto: "apartado" };
  let acumulado = 0;
  for (const p of e.programados) {
    acumulado += p.monto;
    if (e.pagado < acumulado) return { monto: acumulado - e.pagado, concepto: conceptoPara(e, e.pagado + (acumulado - e.pagado)) };
  }
  return { monto: e.saldo, concepto: "liquidacion" };
}

/** Concepto según cuánto queda pagado después de este pago. */
export function conceptoPara(e: EstadoDeCuenta, pagadoDespues: Centavos): Concepto {
  const anticipo = e.programados[0]?.monto ?? 0;
  if (pagadoDespues >= e.total) return "liquidacion";
  if (e.apartado !== null && e.pagado === 0 && pagadoDespues < anticipo) return "apartado";
  if (pagadoDespues <= anticipo) return "anticipo";
  return "intermedio";
}

export interface NuevoPago {
  proyectoId: number;
  monto: Centavos;
  fecha: Fecha;
  forma: FormaPago;
  comprobante: string; // ruta relativa de la foto
}

export function registrarPago(db: DatabaseSync, p: NuevoPago, actor: Usuario): { pagoId: number; reciboId: number } {
  const e = estadoDeCuenta(db, p.proyectoId);
  if (!e) throw new ErrorDeFlujo("Primero tiene que estar aprobado el contrato.");
  if (!p.comprobante) throw new ErrorDeFlujo("Sin foto del comprobante no se registra el pago.");
  if (!(p.monto > 0)) throw new ErrorDeFlujo("El monto debe ser mayor que cero.");
  if (p.monto > e.saldo) throw new ErrorDeFlujo(`El monto es mayor que el saldo pendiente (${(e.saldo / 100).toFixed(2)}).`);

  const proyecto = db.prepare("SELECT numero, etapa, fecha_anticipo FROM proyectos WHERE id = ?").get(p.proyectoId) as { numero: number; etapa: string; fecha_anticipo: string | null };
  const numeroPago = e.registrados.length + 1;
  const pagadoDespues = e.pagado + p.monto;
  const concepto = conceptoPara(e, pagadoDespues);
  const saldoDespues = e.total - pagadoDespues;
  const anticipo = e.programados[0].monto;

  db.exec("BEGIN");
  try {
    const datos = {
      numero: textoRecibo(proyecto.numero, numeroPago),
      contrato: e.folioContrato,
      concepto,
      monto: p.monto,
      pctDelTotal: porcentajeDe(p.monto, e.total),
      total: e.total,
      pagadoAntes: e.pagado,
      pagadoDespues,
      saldo: saldoDespues,
      fecha: p.fecha,
      forma: p.forma,
    };
    const reciboId = Number(db.prepare(`INSERT INTO documentos (proyecto_id, tipo, version, es_final, numero_pago, estado, datos_json, total_centavos, creado_por, aprobado_en)
      VALUES (?, 'recibo', 1, 1, ?, 'aprobado', ?, ?, ?, datetime('now', 'localtime'))`)
      .run(p.proyectoId, numeroPago, JSON.stringify(datos), p.monto, actor.id).lastInsertRowid);
    const pagoId = Number(db.prepare(`INSERT INTO pagos (proyecto_id, concepto, monto_centavos, fecha, forma, comprobante, recibo_documento_id, registrado_por)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(p.proyectoId, concepto, p.monto, p.fecha, p.forma, p.comprobante, reciboId, actor.id).lastInsertRowid);
    db.prepare("INSERT INTO evidencias (proyecto_id, tipo, ruta, subido_por) VALUES (?, 'comprobante', ?, ?)").run(p.proyectoId, p.comprobante, actor.id);

    // Etapa del proyecto según lo pagado.
    if (pagadoDespues >= anticipo && ["prospecto", "cotizado", "apartado", "contratado"].includes(proyecto.etapa)) {
      // El anticipo quedó completo: arranca producción. Si llegó tarde, la entrega se recorre igual que dice el contrato.
      const c = contratosDe(db, p.proyectoId).find((x) => x.id === e.contratoId)!;
      const retraso = Math.max(0, diasEntre(e.fechaLimiteAnticipo, p.fecha));
      const entrega = sumarDias(entregaComprometida(c.datos), retraso);
      db.prepare("UPDATE proyectos SET etapa = 'en_produccion', fecha_anticipo = ?, entrega_estimada = ? WHERE id = ?").run(p.fecha, entrega, p.proyectoId);
      if (retraso > 0) {
        db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, 'entrega_recorrida', ?, ?)")
          .run(p.proyectoId, `Anticipo completo ${retraso} días después de la fecha límite; entrega pasa a ${entrega}`, actor.id);
      }
    } else if (e.apartado !== null && pagadoDespues < anticipo && ["prospecto", "cotizado", "contratado"].includes(proyecto.etapa)) {
      db.prepare("UPDATE proyectos SET etapa = 'apartado' WHERE id = ?").run(p.proyectoId);
    }
    db.prepare("INSERT INTO bitacora (proyecto_id, evento, detalle, actor_id) VALUES (?, 'pago_registrado', ?, ?)")
      .run(p.proyectoId, `${datos.numero}: ${CONCEPTOS[concepto]} ${p.monto}`, actor.id);
    db.exec("COMMIT");
    return { pagoId, reciboId };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export interface DatosRecibo {
  numero: string;
  contrato: string;
  concepto: Concepto;
  monto: Centavos;
  pctDelTotal: number;
  total: Centavos;
  pagadoAntes: Centavos;
  pagadoDespues: Centavos;
  saldo: Centavos;
  fecha: Fecha;
  forma: FormaPago;
}

export function recibo(db: DatabaseSync, id: number): (DatosRecibo & { proyecto_id: number }) | null {
  const f = db.prepare("SELECT proyecto_id, datos_json FROM documentos WHERE id = ? AND tipo = 'recibo'").get(id) as { proyecto_id: number; datos_json: string } | undefined;
  return f ? { ...JSON.parse(f.datos_json), proyecto_id: f.proyecto_id } : null;
}

/** "Anticipo (60 % del total)" */
export function conceptoConPorcentaje(r: Pick<DatosRecibo, "concepto" | "pctDelTotal">): string {
  return `${CONCEPTOS[r.concepto]} (${String(r.pctDelTotal).replace(/\.0$/, "")} % del total)`;
}

export { compararFechas };
