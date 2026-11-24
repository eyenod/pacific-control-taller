/** Reporte del mes: cuánto entró, cuánto se cotizó, contrató, cobró, entregó y qué tan rápido se contestó. */
import type { DatabaseSync } from "node:sqlite";
import type { Centavos } from "./dinero.ts";

export interface Reporte {
  mes: string; // AAAA-MM
  prospectos: number;
  porCanal: Record<string, number>;
  respuestaMinutos: number | null; // mediana, solo prospectos contactados
  cotizacionesAprobadas: number;
  montoCotizado: Centavos;
  contratos: number;
  montoContratado: Centavos;
  cobrado: Centavos;
  pagos: number;
  entregados: number;
  cerrados: number;
  comisiones: Centavos;
  cancelados: number;
}

const mediana = (xs: number[]) => {
  if (xs.length === 0) return null;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : Math.round((o[m - 1] + o[m]) / 2);
};

export function reporteDelMes(db: DatabaseSync, mes: string): Reporte {
  const uno = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).get(...(args as never[])) as T;
  const prospectos = db.prepare("SELECT origen, creado_en, contactado_en FROM proyectos WHERE importado = 0 AND substr(datetime(creado_en, '-6 hours'), 1, 7) = ?").all(mes) as Array<{ origen: string | null; creado_en: string; contactado_en: string | null }>;
  const porCanal: Record<string, number> = {};
  for (const p of prospectos) porCanal[p.origen ?? "sin dato"] = (porCanal[p.origen ?? "sin dato"] ?? 0) + 1;
  const tiempos = prospectos.filter((p) => p.contactado_en).map((p) => Math.round((Date.parse(`${p.contactado_en!.replace(" ", "T")}Z`) - Date.parse(`${p.creado_en.replace(" ", "T")}Z`)) / 60000));
  const cot = uno<{ n: number; t: number | null }>("SELECT count(*) AS n, sum(total_centavos) AS t FROM documentos WHERE tipo = 'cotizacion' AND es_final = 1 AND substr(aprobado_en, 1, 7) = ?", mes);
  const con = uno<{ n: number; t: number | null }>("SELECT count(*) AS n, sum(total_centavos) AS t FROM documentos WHERE tipo = 'contrato' AND es_final = 1 AND substr(aprobado_en, 1, 7) = ?", mes);
  const pag = uno<{ n: number; t: number | null }>("SELECT count(*) AS n, sum(monto_centavos) AS t FROM pagos WHERE substr(fecha, 1, 7) = ?", mes);
  const evento = (e: string) => uno<{ n: number }>("SELECT count(DISTINCT proyecto_id) AS n FROM bitacora WHERE evento = ? AND substr(datetime(creado_en, '-6 hours'), 1, 7) = ?", e, mes).n;
  const com = uno<{ t: number | null }>(`SELECT sum(p.comision_centavos) AS t FROM proyectos p WHERE p.importado = 0 AND p.etapa = 'cerrado'
    AND p.id IN (SELECT proyecto_id FROM bitacora WHERE evento = 'cerrado' AND substr(datetime(creado_en, '-6 hours'), 1, 7) = ?)`, mes);
  return {
    mes, prospectos: prospectos.length, porCanal, respuestaMinutos: mediana(tiempos),
    cotizacionesAprobadas: cot.n, montoCotizado: cot.t ?? 0, contratos: con.n, montoContratado: con.t ?? 0,
    cobrado: pag.t ?? 0, pagos: pag.n, entregados: evento("entregado"), cerrados: evento("cerrado"), comisiones: com.t ?? 0, cancelados: evento("cancelado"),
  };
}
