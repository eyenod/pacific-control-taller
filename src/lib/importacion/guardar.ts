import type { DatabaseSync } from "node:sqlite";
import ExcelJS from "exceljs";
import { leerHojaMaestro, claveCliente, type ResultadoHoja } from "./maestro.ts";

/** Lee todas las hojas con año en el nombre ("2025", "2026") de un libro de Excel. */
export async function leerLibroMaestro(ruta: string): Promise<ResultadoHoja[]> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(ruta);
  const resultados: ResultadoHoja[] = [];
  libro.eachSheet((hoja) => {
    const anio = /(20\d{2})/.exec(hoja.name);
    if (!anio) return;
    const filas: unknown[][] = [];
    const colores: Array<string | null> = [];
    hoja.eachRow({ includeEmpty: true }, (fila, n) => {
      filas[n - 1] = (fila.values as unknown[]).slice(1); // exceljs empieza en 1
      const relleno = fila.getCell(1).fill as { fgColor?: { argb?: string } } | undefined;
      colores[n - 1] = relleno?.fgColor?.argb ?? null;
    });
    for (let i = 0; i < filas.length; i++) filas[i] ??= [];
    resultados.push(leerHojaMaestro(filas, hoja.name, Number(anio[1]), colores));
  });
  return resultados;
}

export interface ResumenImportacion {
  proyectos: number;
  clientes: number;
  avisos: number;
  porEtapa: Record<string, number>;
  porTipoAviso: Record<string, number>;
}

/** Guarda lo leído. Borra la importación anterior (solo lo importado) para poder repetirla. */
export function guardarImportacion(db: DatabaseSync, hojas: ResultadoHoja[]): ResumenImportacion {
  const tocados = (db.prepare(`
      SELECT count(*) AS n FROM proyectos p WHERE p.importado = 1 AND (
        EXISTS (SELECT 1 FROM bitacora b WHERE b.proyecto_id = p.id) OR
        EXISTS (SELECT 1 FROM documentos d WHERE d.proyecto_id = p.id) OR
        EXISTS (SELECT 1 FROM pagos g WHERE g.proyecto_id = p.id) OR
        EXISTS (SELECT 1 FROM evidencias e WHERE e.proyecto_id = p.id))`).get() as { n: number }).n;
  if (tocados > 0)
    throw new Error(`${tocados} proyectos importados ya se editaron o se usan en la app. Volver a importar borraría esos cambios; no se hizo nada.`);
  db.exec("BEGIN");
  try {
    db.exec(`
      DELETE FROM partidas WHERE proyecto_id IN (SELECT id FROM proyectos WHERE importado = 1);
      DELETE FROM proyectos WHERE importado = 1;
      DELETE FROM clientes WHERE id NOT IN (SELECT cliente_id FROM proyectos WHERE cliente_id IS NOT NULL);
      DELETE FROM avisos_importacion;
    `);
    const clientes = new Map<string, number>();
    const insCliente = db.prepare("INSERT INTO clientes (nombre) VALUES (?)");
    const insProyecto = db.prepare(`
      INSERT INTO proyectos (numero, cliente_id, descripcion, etapa, fecha_cotizacion, fecha_anticipo,
        entrega_estimada, entrega_real, total_centavos, comision_centavos, importado, folio_original, hoja_origen, color_original, notas_originales)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`);
    const insPartida = db.prepare("INSERT OR IGNORE INTO partidas (proyecto_id, indice, nombre) VALUES (?, ?, '')");
    const insAviso = db.prepare(
      "INSERT INTO avisos_importacion (hoja, fila, folio_original, numero, tipo, detalle) VALUES (?, ?, ?, ?, ?, ?)",
    );

    const resumen: ResumenImportacion = { proyectos: 0, clientes: 0, avisos: 0, porEtapa: {}, porTipoAviso: {} };
    for (const hoja of hojas) {
      for (const p of hoja.proyectos) {
        let clienteId: number | null = null;
        const clave = claveCliente(p.cliente);
        if (clave) {
          clienteId = clientes.get(clave) ?? null;
          if (clienteId === null) {
            clienteId = Number(insCliente.run(p.cliente).lastInsertRowid);
            clientes.set(clave, clienteId);
          }
        }
        const id = Number(
          insProyecto.run(
            p.folio.proyecto, clienteId, p.descripcion, p.etapa, p.fechaCotizacion, p.fechaAnticipo,
            p.entregaEstimada, p.entregaReal, p.total, p.comision, p.folio.textoOriginal, p.hoja, p.color, p.notas,
          ).lastInsertRowid,
        );
        const partidas = p.folio.partidas.length ? p.folio.partidas : [1];
        for (const n of partidas) insPartida.run(id, n);
        resumen.proyectos++;
        resumen.porEtapa[p.etapa] = (resumen.porEtapa[p.etapa] ?? 0) + 1;
      }
      for (const a of hoja.avisos) {
        insAviso.run(a.hoja, a.fila, a.folioOriginal, a.numero, a.tipo, a.detalle);
        resumen.avisos++;
        resumen.porTipoAviso[a.tipo] = (resumen.porTipoAviso[a.tipo] ?? 0) + 1;
      }
    }
    resumen.clientes = clientes.size;
    db.prepare("INSERT INTO bitacora (evento, detalle) VALUES ('importacion', ?)").run(JSON.stringify(resumen));
    db.exec("COMMIT");
    return resumen;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
