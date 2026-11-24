import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Base de datos SQLite (la que trae Node, sin compilar nada).
 * Ruta: variable PACIFIC_DB o data/pacific.db. La carpeta data/ nunca va al repositorio.
 */

export const PARAMETROS_INICIALES: Array<[string, string, string]> = [
  ["consumibles_pct", "10", "Consumibles sobre materiales (Omar, 23 nov)"],
  ["administrativos_pct", "15", "Gastos administrativos sobre materiales (Omar, 23 nov)"],
  ["iva_pct", "16", "IVA; se cobra siempre (Omar, 23 nov)"],
  ["visita_tiendas", "50000", "Visita a tiendas, en centavos"],
  ["diseno", "100000", "Diseño, en centavos (casi nunca se cobra)"],
  ["vigencia_dias", "7", "Vigencia de la cotización"],
  ["plazo_estandar", "6 a 8 semanas", "Plazo en la cotización"],
  ["plazo_chico", "2 a 3 semanas", "Plazo en trabajos chicos"],
  ["esquema_normal", "60,40", "Anticipo y liquidación"],
  ["esquema_grande", "50,30,20", "Tres pagos en proyectos de 6 semanas o más"],
  ["apartado_pct", "20", "Apartado de fecha; cuenta dentro del anticipo"],
  ["comision_pct", "3", "Comisión al cerrar el proyecto"],
  ["minimo_prioridad", "2500000", "Proyectos desde este monto tienen prioridad (no es filtro)"],
  ["horas_semana", "55", "Horas de taller por semana (Omar, 18 nov)"],
  ["horas_chico", "11,7", "Armado y pintura de un trabajo chico (provisional)"],
  ["horas_mediano", "30,20", "Armado y pintura de un trabajo mediano (Omar, 23 nov)"],
  ["horas_grande", "66,44", "Armado y pintura de un trabajo grande (provisional)"],
  ["fotos_minimas_cierre", "5", "Fotos mínimas para cerrar un proyecto"],
  ["redaccion_tres_pagos_aprobada", "0", "Omar aprobó la cláusula de tres pagos (1 = sí)"],
  ["redaccion_apartado_aprobada", "0", "Omar aprobó la cláusula de apartado de fecha (1 = sí)"],
  // Datos de Pacific en los contratos. RFC y domicilio se capturan en Configuración (no van en el código).
  ["proveedor_nombre", "Pacific WoodWorks", "Nombre comercial en contratos"],
  ["proveedor_ciudad", "Puerto Vallarta, Jalisco", "Ciudad de firma y jurisdicción"],
  ["proveedor_representante", "", "Quien firma por Pacific"],
  ["proveedor_rfc", "", "RFC de Pacific"],
  ["proveedor_domicilio", "", "Domicilio de Pacific"],
  ["proveedor_telefono", "", "Teléfono de Pacific"],
  ["proveedor_correo", "", "Correo de Pacific"],
];

let instancia: DatabaseSync | null = null;

export function rutaBase(): string {
  return process.env.PACIFIC_DB ?? path.join(process.cwd(), "data", "pacific.db");
}

export function abrirBase(ruta = rutaBase()): DatabaseSync {
  if (ruta !== ":memory:") mkdirSync(path.dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const esquema = readFileSync(path.join(process.cwd(), "src", "lib", "db", "esquema.sql"), "utf8");
  db.exec(esquema);
  const insertar = db.prepare(
    "INSERT OR IGNORE INTO parametros (clave, valor, descripcion) VALUES (?, ?, ?)",
  );
  for (const [clave, valor, descripcion] of PARAMETROS_INICIALES) insertar.run(clave, valor, descripcion);
  return db;
}

/** Conexión compartida para la aplicación. */
export function base(): DatabaseSync {
  if (!instancia) instancia = abrirBase();
  return instancia;
}

export function parametro(db: DatabaseSync, clave: string): string {
  const fila = db.prepare("SELECT valor FROM parametros WHERE clave = ?").get(clave) as
    | { valor: string }
    | undefined;
  if (!fila) throw new Error(`Falta el parámetro ${clave}`);
  return fila.valor;
}
