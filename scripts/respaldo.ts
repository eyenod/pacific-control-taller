/**
 * Respaldo diario (lo corre cron en el servidor, ver DESPLIEGUE.md):
 *   PACIFIC_DB=... PACIFIC_ARCHIVOS=... PACIFIC_RESPALDOS=... node --experimental-strip-types scripts/respaldo.ts
 */
import path from "node:path";
import { abrirBase } from "../src/lib/db/index.ts";
import { respaldar } from "../src/lib/entrega/respaldo.ts";
import { hoyEnTaller } from "../src/lib/fechas.ts";

const destino = process.env.PACIFIC_RESPALDOS ?? path.join(process.cwd(), "data", "respaldos");
const db = abrirBase();
const r = respaldar(db, { destino, archivos: process.env.PACIFIC_ARCHIVOS ?? path.join(process.cwd(), "data", "archivos"), fecha: hoyEnTaller() });
db.prepare("INSERT INTO bitacora (evento, detalle) VALUES ('respaldo', ?)").run(JSON.stringify({ base: path.basename(r.base), proyectos: r.proyectos, borrados: r.borrados.length }));
console.log(`Respaldo listo: ${r.base} (${r.proyectos} proyectos, integridad ${r.integridad})${r.archivos ? ` + ${path.basename(r.archivos)}` : ""}. Borrados: ${r.borrados.length}.`);
