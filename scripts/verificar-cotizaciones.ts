/**
 * Comprueba las hojas de cotización históricas contra el motor (en privado; no imprime clientes).
 * Uso: node --experimental-strip-types scripts/verificar-cotizaciones.ts carpeta/*.xlsx
 */
import ExcelJS from "exceljs";
import path from "node:path";
import { leerHojaCotizacion, verificarVariante, type ResultadoVerificacion } from "../src/lib/importacion/cotizaciones.ts";

const resultados: Array<ResultadoVerificacion & { archivo: string }> = [];
for (const archivo of process.argv.slice(2)) {
  const libro = new ExcelJS.Workbook();
  try { await libro.xlsx.readFile(archivo); } catch { continue; }
  libro.eachSheet((h) => {
    const filas: unknown[][] = [];
    h.eachRow({ includeEmpty: true }, (f, n) => { filas[n - 1] = (f.values as unknown[]).slice(1); });
    for (let i = 0; i < filas.length; i++) filas[i] ??= [];
    for (const v of leerHojaCotizacion(filas, h.name)) resultados.push({ ...verificarVariante(v), archivo: path.basename(archivo) });
  });
}
const n = resultados.length;
const sub = resultados.filter((r) => r.cuadraSubtotal).length;
const tot = resultados.filter((r) => r.cuadraTotal).length;
const conLineas = resultados.filter((r) => r.lineasQueNoCuadran > 0).length;
console.log(`Variantes leídas: ${n} en ${new Set(resultados.map((r) => r.archivo)).size} archivos`);
console.log(`Subtotal al centavo: ${sub}/${n} · Total al centavo: ${tot}/${n} · Con renglones donde cantidad × precio no da el importe: ${conLineas}`);
const iva = new Map<number, number>();
for (const r of resultados) iva.set(r.ivaPct, (iva.get(r.ivaPct) ?? 0) + 1);
console.log("IVA usado:", Object.fromEntries(iva));
for (const r of resultados.filter((x) => !x.cuadraSubtotal || !x.cuadraTotal)) console.log(`  ${r.archivo} [${r.hoja}]: ${r.diferencias.join("; ")}`);
