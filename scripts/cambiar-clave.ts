/** Cambia la clave de un usuario. Uso: PACIFIC_USUARIO=omar PACIFIC_CLAVE_NUEVA=... node --experimental-strip-types scripts/cambiar-clave.ts */
import { abrirBase } from "../src/lib/db/index.ts";
import { cifrarClave } from "../src/lib/sesion.ts";

const usuario = process.env.PACIFIC_USUARIO?.trim().toLowerCase();
const clave = process.env.PACIFIC_CLAVE_NUEVA;
if (!usuario || !clave || clave.length < 10) {
  console.error("Define PACIFIC_USUARIO y PACIFIC_CLAVE_NUEVA (10 caracteres o más).");
  process.exit(1);
}
const r = abrirBase().prepare("UPDATE usuarios SET clave_hash = ? WHERE usuario = ?").run(cifrarClave(clave), usuario);
if (r.changes === 0) {
  console.error(`No existe el usuario "${usuario}".`);
  process.exit(1);
}
console.log(`Clave de ${usuario} cambiada.`);
