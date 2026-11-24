/**
 * Tablero de "qué hay que hacer hoy". Junta en una sola lista lo que antes se escapaba:
 * prospectos sin respuesta, pasos vencidos, seguimientos de cotización, anticipos por vencer,
 * entregas cercanas y proyectos sin evidencia o sin liquidar.
 */
import type { DatabaseSync } from "node:sqlite";
import { diasEntre, fechaLarga, hoyEnTaller, sumarDias, type Fecha } from "./fechas.ts";
import { sumarMinutosHabiles } from "./horario.ts";
import { enlaceWhatsApp, mensajes } from "./whatsapp.ts";
import { estadoDeCuenta } from "./pagos/pagos.ts";
import { estadoCierre } from "./evidencia.ts";
import { folioDeCotizacion } from "./cotizacion/documentos.ts";
import { formatoPesos } from "./dinero.ts";

export type TipoPendiente =
  | "sin_respuesta" | "por_aprobar" | "anticipo" | "seguimiento" | "paso" | "entrega" | "liquidacion" | "evidencia";

export interface Pendiente {
  tipo: TipoPendiente;
  urgente: boolean;
  proyectoId: number;
  numero: number;
  cliente: string;
  titulo: string;
  detalle: string;
  responsable: string | null;
  enlace: string;
  whatsapp?: { texto: string; enlace: string | null };
  documentoId?: number;
  dia?: number;
}

export const DIAS_SEGUIMIENTO = [1, 4, 11, 30];

interface FilaProyecto {
  id: number;
  numero: number;
  etapa: string;
  descripcion: string;
  creado_en: string;
  contactado_en: string | null;
  siguiente_paso: string | null;
  siguiente_fecha: string | null;
  entrega_estimada: string | null;
  cliente: string | null;
  telefono: string | null;
  no_contactar: number | null;
  responsable: string | null;
}

export function pendientes(db: DatabaseSync, ahora = new Date()): Pendiente[] {
  const hoy: Fecha = hoyEnTaller(ahora);
  const lista: Pendiente[] = [];
  const proyectos = db.prepare(`
    SELECT p.id, p.numero, p.etapa, p.descripcion, p.creado_en, p.contactado_en, p.siguiente_paso, p.siguiente_fecha,
           p.entrega_estimada, c.nombre AS cliente, c.telefono, c.no_contactar, u.nombre AS responsable
    FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id LEFT JOIN usuarios u ON u.id = p.responsable_id
    WHERE p.importado = 0 AND p.etapa NOT IN ('cerrado', 'cancelado')`).all() as unknown as FilaProyecto[];

  const base = (p: FilaProyecto) => ({
    proyectoId: p.id, numero: p.numero, cliente: p.cliente ?? "Sin nombre", responsable: p.responsable, enlace: `/proyectos/${p.id}`,
  });
  const wa = (p: FilaProyecto, texto: string) =>
    p.no_contactar ? undefined : { texto, enlace: enlaceWhatsApp(p.telefono, texto) };

  for (const p of proyectos) {
    // 1. Nadie le ha contestado: aviso a los 15 minutos de horario de taller.
    if (p.etapa === "prospecto" && !p.contactado_en) {
      const llego = new Date(`${p.creado_en.replace(" ", "T")}Z`);
      const vence = sumarMinutosHabiles(llego, 15);
      if (ahora >= vence) {
        const minutos = Math.round((ahora.getTime() - llego.getTime()) / 60_000);
        lista.push({
          ...base(p), tipo: "sin_respuesta", urgente: true, titulo: "Sin respuesta",
          detalle: `${p.descripcion} · llegó hace ${minutos < 120 ? `${minutos} min` : `${Math.round(minutos / 60)} h`}`,
          whatsapp: wa(p, mensajes.primerContacto(p.cliente ?? "", p.descripcion)),
        });
      }
    }

    // 2. Siguiente paso vencido o de hoy.
    if (["prospecto", "cotizado", "apartado", "contratado"].includes(p.etapa) && p.siguiente_fecha && p.siguiente_fecha <= hoy) {
      const atraso = diasEntre(p.siguiente_fecha, hoy);
      lista.push({
        ...base(p), tipo: "paso", urgente: atraso > 0, titulo: p.siguiente_paso ?? "Siguiente paso",
        detalle: atraso > 0 ? `Vencido hace ${atraso} día${atraso === 1 ? "" : "s"}` : "Para hoy",
      });
    }

    // 3. Anticipo: recordatorio diario desde 5 días antes de la fecha límite.
    const cuenta = estadoDeCuenta(db, p.id);
    if (cuenta && cuenta.registrados.length >= 0) {
      const anticipo = cuenta.programados[0]?.monto ?? 0;
      const recordadoHoy = db.prepare("SELECT 1 FROM bitacora WHERE proyecto_id = ? AND evento = 'recordatorio_anticipo' AND detalle = ?").get(p.id, hoy);
      if (cuenta.pagado < anticipo && hoy >= sumarDias(cuenta.fechaLimiteAnticipo, -5) && !recordadoHoy) {
        const vencido = hoy > cuenta.fechaLimiteAnticipo;
        lista.push({
          ...base(p), tipo: "anticipo", urgente: vencido,
          titulo: vencido ? "Anticipo vencido" : "Anticipo por vencer",
          detalle: vencido
            ? `Venció el ${fechaLarga(cuenta.fechaLimiteAnticipo)}. Omar decide si libera la fecha.`
            : `Vence el ${fechaLarga(cuenta.fechaLimiteAnticipo)} · faltan ${formatoPesos(anticipo - cuenta.pagado)}`,
          whatsapp: wa(p, mensajes.anticipo(p.cliente ?? "", cuenta.fechaLimiteAnticipo, anticipo - cuenta.pagado)),
        });
      }
      // 4. Liquidación pendiente en un mueble ya terminado.
      if (["terminado", "entregado"].includes(p.etapa) && cuenta.saldo > 0) {
        lista.push({ ...base(p), tipo: "liquidacion", urgente: p.etapa === "entregado", titulo: "Cobrar liquidación", detalle: `Saldo ${formatoPesos(cuenta.saldo)}` });
      }
    }

    // 5. Entrega en los próximos 7 días o atrasada.
    if (["en_produccion", "terminado"].includes(p.etapa) && p.entrega_estimada) {
      const faltan = diasEntre(hoy, p.entrega_estimada);
      if (faltan <= 7) {
        lista.push({
          ...base(p), tipo: "entrega", urgente: faltan < 0, titulo: faltan < 0 ? "Entrega atrasada" : "Entrega cercana",
          detalle: `${p.descripcion} · ${fechaLarga(p.entrega_estimada)}${faltan < 0 ? ` (hace ${-faltan} días)` : faltan === 0 ? " (hoy)" : ` (en ${faltan} días)`}`,
        });
      }
    }

    // 6. Entregado sin evidencia completa.
    if (p.etapa === "entregado") {
      const e = estadoCierre(db, p.id);
      if (e.faltaEvidencia) lista.push({ ...base(p), tipo: "evidencia", urgente: false, titulo: "Falta evidencia", detalle: `${e.fotos} de ${e.fotosMinimas} fotos · sin fotos de instalado` });
    }
  }

  // 7. Documentos esperando a Omar.
  const enRevision = db.prepare(`
    SELECT d.id, d.tipo, d.proyecto_id, p.numero, c.nombre AS cliente FROM documentos d
    JOIN proyectos p ON p.id = d.proyecto_id LEFT JOIN clientes c ON c.id = p.cliente_id
    WHERE d.estado = 'en_revision'`).all() as Array<{ id: number; tipo: string; proyecto_id: number; numero: number; cliente: string | null }>;
  for (const d of enRevision) {
    lista.push({
      tipo: "por_aprobar", urgente: false, proyectoId: d.proyecto_id, numero: d.numero, cliente: d.cliente ?? "", responsable: "Omar",
      titulo: d.tipo === "contrato" ? "Contrato por aprobar" : "Cotización por aprobar", detalle: "Esperando a Omar",
      enlace: d.tipo === "contrato" ? `/contratos/${d.id}` : `/cotizaciones/${d.id}`, documentoId: d.id,
    });
  }

  // 8. Seguimiento de cotizaciones enviadas: día 1, 4, 11 y 30, mientras no haya contrato.
  const enviadas = db.prepare(`
    SELECT d.id, d.proyecto_id, d.partida_indice, d.version, d.es_final, d.enviado_en, p.numero, p.etapa, p.descripcion,
           c.nombre AS cliente, c.telefono, c.no_contactar, u.nombre AS responsable
    FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id LEFT JOIN clientes c ON c.id = p.cliente_id
    LEFT JOIN usuarios u ON u.id = p.responsable_id
    WHERE d.tipo = 'cotizacion' AND d.estado = 'enviado' AND d.enviado_en IS NOT NULL AND p.etapa IN ('prospecto', 'cotizado')`)
    .all() as unknown as Array<FilaProyecto & { proyecto_id: number; partida_indice: number; version: number; es_final: number; enviado_en: string }>;
  for (const d of enviadas) {
    const hechos = new Set((db.prepare("SELECT detalle FROM bitacora WHERE proyecto_id = ? AND evento = 'seguimiento'").all(d.proyecto_id) as Array<{ detalle: string }>)
      .map((x) => x.detalle));
    const transcurridos = diasEntre(d.enviado_en, hoy);
    // Solo cuenta el seguimiento más reciente que ya tocó: si se hizo el del día 4, el del día 1 ya no aplica.
    const dia = DIAS_SEGUIMIENTO.filter((n) => transcurridos >= n).at(-1);
    if (dia === undefined || hechos.has(`${d.id}|${dia}`)) continue;
    const folio = folioDeCotizacion(d.numero, d);
    lista.push({
      tipo: "seguimiento", urgente: false, proyectoId: d.proyecto_id, numero: d.numero, cliente: d.cliente ?? "", responsable: d.responsable,
      titulo: `Seguimiento día ${dia}`, detalle: `Cotización ${folio} enviada el ${fechaLarga(d.enviado_en)}`,
      enlace: `/proyectos/${d.proyecto_id}`, documentoId: d.id, dia,
      whatsapp: d.no_contactar ? undefined : { texto: mensajes.seguimiento(dia, d.cliente ?? "", folio, d.descripcion), enlace: enlaceWhatsApp(d.telefono, mensajes.seguimiento(dia, d.cliente ?? "", folio, d.descripcion)) },
    });
  }

  const orden: TipoPendiente[] = ["sin_respuesta", "por_aprobar", "anticipo", "seguimiento", "paso", "entrega", "liquidacion", "evidencia"];
  return lista.sort((a, b) => Number(b.urgente) - Number(a.urgente) || orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
}
