/**
 * Importa el resumen maestro real a una base PRIVADA.
 * Uso: PACIFIC_DB=/ruta/privada/pacific.db npm run importar -- /ruta/al/maestro.xlsx
 * Solo imprime conteos y folios; nunca nombres de clientes.
 */
import { abrirBase } from "../src/lib/db/index.ts";
import { leerLibroMaestro, guardarImportacion } from "../src/lib/importacion/guardar.ts";

const ruta = process.argv[2];
if (!ruta) {
  console.error("Falta la ruta del Excel: npm run importar -- maestro.xlsx");
  process.exit(1);
}
if (!process.env.PACIFIC_DB) {
  console.error("Define PACIFIC_DB con una ruta fuera del repositorio: los datos reales no van al código.");
  process.exit(1);
}

const hojas = await leerLibroMaestro(ruta);
const db = abrirBase();
const resumen = guardarImportacion(db, hojas);

for (const h of hojas) {
  const nombre = h.proyectos[0]?.hoja ?? h.avisos[0]?.hoja ?? "?";
  console.log(`Hoja ${nombre}: ${h.proyectos.length} proyectos, ${h.filasLeidas} renglones leídos, ${h.filasOmitidas} omitidos`);
}
console.log("\nPor etapa:", resumen.porEtapa);
console.log("Avisos por tipo:", resumen.porTipoAviso);
console.log(`Clientes distintos: ${resumen.clientes}`);

const repetidos = db
  .prepare("SELECT hoja, group_concat(DISTINCT numero) AS folios FROM avisos_importacion WHERE tipo = 'folio_repetido' GROUP BY hoja")
  .all() as Array<{ hoja: string; folios: string }>;
for (const r of repetidos) console.log(`Folios repetidos ${r.hoja}: ${r.folios}`);
const otros = db
  .prepare(`SELECT tipo, hoja, group_concat(coalesce(folio_original, 'fila ' || fila), ', ') AS cuales
            FROM avisos_importacion WHERE tipo NOT IN ('folio_repetido', 'fecha') GROUP BY tipo, hoja`)
  .all() as Array<{ tipo: string; hoja: string; cuales: string }>;
for (const o of otros) console.log(`${o.tipo} (${o.hoja}): ${o.cuales}`);
