/** Importa la lista de precios de Omar desde un Excel (descargado de su hoja de Google). */
import ExcelJS from "exceljs";
import { abrirBase } from "../src/lib/db/index.ts";
import { importarLista, leerListaDePrecios } from "../src/lib/precios.ts";

const libro = new ExcelJS.Workbook();
await libro.xlsx.readFile(process.argv[2]);
const hoja = libro.worksheets[0];
const filas: unknown[][] = [];
hoja.eachRow({ includeEmpty: true }, (f, n) => { filas[n - 1] = (f.values as unknown[]).slice(1); });
const r = leerListaDePrecios(filas);
importarLista(abrirBase(), r);
console.log(`${r.precios.length} precios importados.`);
for (const p of r.precios) console.log(`  ${p.categoria} · ${p.nombre} · $${(p.precio / 100).toFixed(2)}`);
for (const a of r.avisos) console.log(`  Aviso: ${a}`);
