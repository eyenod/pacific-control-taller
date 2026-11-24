/**
 * Respaldo diario: copia consistente de la base (VACUUM INTO, sirve con la app encendida)
 * y de la carpeta de fotos. Se guardan los últimos N días. Cada respaldo se verifica al crearlo.
 */
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

export interface ResultadoRespaldo {
  base: string;
  archivos: string | null;
  proyectos: number;
  integridad: string;
  borrados: string[];
}

export function verificarRespaldo(ruta: string): { integridad: string; proyectos: number } {
  const db = new DatabaseSync(ruta, { readOnly: true });
  try {
    const integridad = (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check;
    const proyectos = (db.prepare("SELECT count(*) AS n FROM proyectos").get() as { n: number }).n;
    return { integridad, proyectos };
  } finally {
    db.close();
  }
}

export function respaldar(db: DatabaseSync, opciones: { destino: string; archivos?: string; fecha: string; conservar?: number }): ResultadoRespaldo {
  mkdirSync(opciones.destino, { recursive: true });
  const base = path.join(opciones.destino, `pacific-${opciones.fecha}.db`);
  if (existsSync(base)) rmSync(base);
  db.exec(`VACUUM INTO '${base.replace(/'/g, "''")}'`);
  const { integridad, proyectos } = verificarRespaldo(base);
  if (integridad !== "ok") throw new Error(`El respaldo salió dañado: ${integridad}`);

  let archivos: string | null = null;
  if (opciones.archivos && existsSync(opciones.archivos)) {
    archivos = path.join(opciones.destino, `archivos-${opciones.fecha}.tar.gz`);
    execFileSync("tar", ["-czf", archivos, "-C", path.dirname(opciones.archivos), path.basename(opciones.archivos)]);
  }

  // Conserva los últimos N días (por fecha en el nombre).
  const conservar = opciones.conservar ?? 30;
  const fechas = [...new Set(readdirSync(opciones.destino).map((n) => /(\d{4}-\d{2}-\d{2})/.exec(n)?.[1]).filter(Boolean) as string[])].sort();
  const viejas = fechas.slice(0, Math.max(0, fechas.length - conservar));
  const borrados: string[] = [];
  for (const n of readdirSync(opciones.destino)) {
    if (viejas.some((f) => n.includes(f)) && statSync(path.join(opciones.destino, n)).isFile()) {
      rmSync(path.join(opciones.destino, n));
      borrados.push(n);
    }
  }
  return { base, archivos, proyectos, integridad, borrados };
}
