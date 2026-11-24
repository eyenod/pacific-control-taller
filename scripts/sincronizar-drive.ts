/**
 * Copia al Drive lo pendiente (lo corre cron cada 15 min; ver DESPLIEGUE.md).
 * Sin conexión con Google no sube nada; con PACIFIC_DRIVE_LOCAL=/carpeta escribe ahí (pruebas).
 */
import { abrirBase } from "../src/lib/db/index.ts";
import { destinoLocal, pendientesDeSubir, sincronizar } from "../src/lib/entrega/drive.ts";
import { conectado, configurado, destinoGoogle } from "../src/lib/entrega/google.ts";
import { abrirImpresora } from "../src/lib/entrega/pdf.ts";

const db = abrirBase();
const local = process.env.PACIFIC_DRIVE_LOCAL;
const destino = local ? destinoLocal(local) : configurado() && conectado(db) ? destinoGoogle(db) : null;
const pendientes = pendientesDeSubir(db).length;
if (!destino) {
  console.log(`Drive sin conectar: ${pendientes} archivo(s) esperando. Omar conecta su cuenta en Configuración.`);
  process.exit(0);
}
if (pendientes === 0) process.exit(0);
const omar = db.prepare("SELECT id FROM usuarios WHERE rol = 'dueno' AND activo = 1 LIMIT 1").get() as { id: number };
const impresora = await abrirImpresora(process.env.PACIFIC_URL_INTERNA ?? "http://127.0.0.1:3000", omar.id);
try {
  const r = await sincronizar(db, destino, (url) => impresora.pdf(url));
  db.prepare("INSERT INTO bitacora (evento, detalle) VALUES ('drive', ?)").run(JSON.stringify({ subidos: r.subidos, errores: r.errores.length }));
  console.log(`${destino.nombre}: ${r.subidos} subido(s), ${r.errores.length} error(es).`);
  for (const e of r.errores) console.log(`  ${e.clave}: ${e.error}`);
} finally {
  impresora.cerrar();
}
