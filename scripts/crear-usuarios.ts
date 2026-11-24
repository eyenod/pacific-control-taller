/** Crea a Omar y Leska con las claves de PACIFIC_CLAVE_OMAR y PACIFIC_CLAVE_LESKA (solo si no existen). */
import { abrirBase } from "../src/lib/db/index.ts";
import { asegurarUsuarios } from "../src/lib/sesion.ts";

const omar = process.env.PACIFIC_CLAVE_OMAR;
const leska = process.env.PACIFIC_CLAVE_LESKA;
if (!omar || !leska || omar.length < 10 || leska.length < 10) {
  console.error("Define PACIFIC_CLAVE_OMAR y PACIFIC_CLAVE_LESKA (10 caracteres o más).");
  process.exit(1);
}
const db = abrirBase();
asegurarUsuarios(db, { omar, leska });
console.log(db.prepare("SELECT usuario, rol FROM usuarios").all());
