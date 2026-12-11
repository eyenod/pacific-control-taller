/**
 * "Descargar maestro": un Excel con las mismas columnas que el resumen maestro de Pacific,
 * generado desde la app (la fuente oficial). Una hoja por año, colores con la leyenda de Omar.
 */
import type { DatabaseSync } from "node:sqlite";
import ExcelJS from "exceljs";
import { ETAPAS } from "./etapas.ts";

interface Fila {
  numero: number; folio_original: string | null; cliente: string | null; descripcion: string; etapa: string;
  fecha_cotizacion: string | null; fecha_anticipo: string | null; entrega_estimada: string | null; entrega_real: string | null;
  total_centavos: number | null; comision_centavos: number | null; hoja_origen: string | null; creado_en: string;
  notas_originales: string | null; pagado: number;
}

/** Leyenda de Omar (nov 2026): rojo cancelado, verde terminado, amarillo en proceso; sin color, recién solicitado. */
const COLOR: Record<string, string | null> = {
  cancelado: "FFFF0000",
  entregado: "FF00FF00", cerrado: "FF00FF00",
  apartado: "FFFFFF00", contratado: "FFFFFF00", en_produccion: "FFFFFF00", terminado: "FFFFFF00", pausado: "FFFFFF00",
  prospecto: null, cotizado: null,
};

const COLUMNAS: Array<{ header: string; key: string; width: number; style?: Partial<ExcelJS.Style> }> = [
  { header: "# CONTRATO", key: "folio", width: 12 },
  { header: "NOMBRE", key: "cliente", width: 28 },
  { header: "FECHA DE SOLICITUD", key: "solicitud", width: 14, style: { numFmt: "dd/mm/yyyy" } },
  { header: "DESCRIPCIÓN", key: "descripcion", width: 44 },
  { header: "FECHA DE ANTICIPO", key: "anticipo", width: 14, style: { numFmt: "dd/mm/yyyy" } },
  { header: "TOTAL", key: "total", width: 14, style: { numFmt: '"$"#,##0.00' } },
  { header: "PAGADO EN LA APP", key: "pagado", width: 14, style: { numFmt: '"$"#,##0.00' } },
  { header: "ENTREGA ESTIMADA", key: "estimada", width: 14, style: { numFmt: "dd/mm/yyyy" } },
  { header: "ENTREGA FINAL", key: "final", width: 14, style: { numFmt: "dd/mm/yyyy" } },
  { header: "COMISIÓN", key: "comision", width: 12, style: { numFmt: '"$"#,##0.00' } },
  { header: "ETAPA", key: "etapa", width: 18 },
  { header: "NOTAS", key: "notas", width: 40 },
];

const aFecha = (f: string | null) => (f ? new Date(`${f}T12:00:00Z`) : null);
const aPesos = (c: number | null) => (c === null ? null : c / 100);

export async function exportarMaestro(db: DatabaseSync): Promise<Buffer> {
  const filas = db.prepare(`
      SELECT p.numero, p.folio_original, c.nombre AS cliente, p.descripcion, p.etapa, p.fecha_cotizacion, p.fecha_anticipo,
             p.entrega_estimada, p.entrega_real, p.total_centavos, p.comision_centavos, p.hoja_origen, p.creado_en, p.notas_originales,
             coalesce((SELECT sum(monto_centavos) FROM pagos g WHERE g.proyecto_id = p.id), 0) AS pagado
      FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id
      ORDER BY p.numero, p.id`).all() as unknown as Fila[];

  const porHoja = new Map<string, Fila[]>();
  for (const f of filas) {
    const hoja = f.hoja_origen ?? (f.fecha_cotizacion ?? f.creado_en).slice(0, 4);
    if (!porHoja.has(hoja)) porHoja.set(hoja, []);
    porHoja.get(hoja)!.push(f);
  }

  const libro = new ExcelJS.Workbook();
  libro.creator = "Control del taller · Pacific Woodworks";
  libro.created = new Date();
  for (const hoja of [...porHoja.keys()].sort().reverse()) {
    const ws = libro.addWorksheet(hoja, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = COLUMNAS;
    ws.getRow(1).font = { bold: true };
    ws.autoFilter = { from: "A1", to: { row: 1, column: COLUMNAS.length } };
    for (const f of porHoja.get(hoja)!) {
      const r = ws.addRow({
        folio: f.folio_original ?? String(f.numero),
        cliente: f.cliente ?? "",
        solicitud: aFecha(f.fecha_cotizacion),
        descripcion: f.descripcion,
        anticipo: aFecha(f.fecha_anticipo),
        total: aPesos(f.total_centavos),
        pagado: f.pagado ? f.pagado / 100 : null,
        estimada: aFecha(f.entrega_estimada),
        final: aFecha(f.entrega_real),
        comision: aPesos(f.comision_centavos),
        etapa: ETAPAS[f.etapa]?.nombre ?? f.etapa,
        notas: f.notas_originales ?? "",
      });
      const color = COLOR[f.etapa];
      if (color) r.eachCell({ includeEmpty: true }, (c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } }; });
    }
  }
  const leyenda = libro.addWorksheet("Leyenda");
  leyenda.addRows([
    ["Generado desde Control del taller", new Date().toISOString().slice(0, 10)],
    ["La app es la fuente oficial: cambios hechos en este Excel no regresan a la app."],
    [],
    ["Rojo", "Cancelado"], ["Verde", "Entregado o cerrado"], ["Amarillo", "En proceso (apartado, contratado, producción, pausado)"],
    ["Sin color", "Recién solicitado o cotizado"],
  ]);
  leyenda.getColumn(1).width = 14;
  leyenda.getColumn(2).width = 60;
  return Buffer.from(await libro.xlsx.writeBuffer());
}
