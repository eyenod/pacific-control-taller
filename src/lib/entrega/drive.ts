/**
 * Copia ordenada al Drive de Pacific (decidido 23 nov): carpeta "Control del taller",
 * una subcarpeta por folio, PDF aprobados y fotos. La app es la fuente oficial; el Drive es la copia.
 * Permiso mínimo de Google: drive.file (la app solo ve lo que ella misma crea).
 *
 * Es idempotente: lo ya subido queda en drive_sincronizado y no se repite.
 */
import type { DatabaseSync } from "node:sqlite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { folioDeCotizacion } from "../cotizacion/documentos.ts";
import { textoDocumento } from "../folios.ts";
import { rutaSegura, TIPOS_DOCUMENTO } from "../archivos.ts";
import { esExterno, nombreEnDrive } from "../externos.ts";

export interface Destino {
  nombre: string;
  subir(carpetas: string[], archivo: string, contenido: Uint8Array, tipo: string): Promise<string | null>;
}

export interface Elemento {
  clave: string;
  carpetas: string[];
  archivo: string;
  tipo: string;
  /** Documento: se pide el PDF a la propia app. Foto: se lee del disco. */
  documentoUrl?: string;
  ruta?: string;
}

const RAIZ = "Control del taller";
const limpiar = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();

export function pendientesDeSubir(db: DatabaseSync): Elemento[] {
  const hechos = new Set((db.prepare("SELECT clave FROM drive_sincronizado").all() as Array<{ clave: string }>).map((r) => r.clave));
  const lista: Elemento[] = [];
  const docs = db.prepare(`
    SELECT d.id, d.tipo, d.partida_indice, d.version, d.es_final, d.fase, d.numero_pago, d.datos_json, p.numero, c.nombre AS cliente
    FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id LEFT JOIN clientes c ON c.id = p.cliente_id
    WHERE (d.tipo IN ('cotizacion', 'contrato') AND d.estado IN ('aprobado', 'enviado')) OR d.tipo = 'recibo'`).all() as Array<{
      id: number; tipo: string; partida_indice: number; version: number; es_final: number; fase: number | null; numero_pago: number | null;
      datos_json: string; numero: number; cliente: string | null;
    }>;
  for (const d of docs) {
    const clave = `doc:${d.id}`;
    if (hechos.has(clave)) continue;
    const carpeta = limpiar(`${d.numero} ${d.cliente ?? ""}`);
    const version = d.es_final ? "F" : d.version;
    const nombre = d.tipo === "cotizacion"
      ? folioDeCotizacion(d.numero, d)
      : d.tipo === "contrato"
        ? textoDocumento({ proyecto: d.numero, partida: 1, fase: d.fase }, "contrato", version)
        : `rec ${JSON.parse(d.datos_json).numero}`;
    const datos = JSON.parse(d.datos_json);
    if (esExterno(datos)) {
      // Hecho fuera de la app: sube el archivo original tal cual.
      const ext = path.extname(datos.externo.archivo).toLowerCase();
      lista.push({ clave, carpetas: [RAIZ, carpeta], archivo: limpiar(nombreEnDrive(d.numero, d.tipo as "cotizacion" | "contrato", ext)),
        tipo: TIPOS_DOCUMENTO[ext] ?? "application/octet-stream", ruta: datos.externo.archivo });
      continue;
    }
    const ruta = d.tipo === "cotizacion" ? `/cotizaciones/${d.id}/documento` : d.tipo === "contrato" ? `/contratos/${d.id}/documento` : `/recibos/${d.id}`;
    lista.push({ clave, carpetas: [RAIZ, carpeta], archivo: `${limpiar(nombre)}.pdf`, tipo: "application/pdf", documentoUrl: ruta });
  }
  const fotos = db.prepare(`
    SELECT e.id, e.tipo, e.ruta, p.numero, c.nombre AS cliente FROM evidencias e JOIN proyectos p ON p.id = e.proyecto_id
    LEFT JOIN clientes c ON c.id = p.cliente_id WHERE e.ruta IS NOT NULL`).all() as Array<{ id: number; tipo: string; ruta: string; numero: number; cliente: string | null }>;
  const SUB: Record<string, string> = { comprobante: "Comprobantes", espacio: "Espacio", terminado: "Terminado en taller", instalado: "Instalado" };
  for (const f of fotos) {
    const clave = `ev:${f.id}`;
    if (hechos.has(clave) || f.ruta.startsWith("muestra/")) continue;
    lista.push({
      clave, carpetas: [RAIZ, limpiar(`${f.numero} ${f.cliente ?? ""}`), SUB[f.tipo] ?? f.tipo],
      archivo: path.basename(f.ruta), tipo: f.ruta.endsWith(".png") ? "image/png" : "image/jpeg", ruta: f.ruta,
    });
  }
  return lista;
}

export interface ResultadoSync {
  subidos: number;
  errores: Array<{ clave: string; error: string }>;
}

export async function sincronizar(
  db: DatabaseSync, destino: Destino, pdf: (url: string) => Promise<Uint8Array>, limite = 50,
): Promise<ResultadoSync> {
  const r: ResultadoSync = { subidos: 0, errores: [] };
  for (const e of pendientesDeSubir(db).slice(0, limite)) {
    try {
      let contenido: Uint8Array;
      if (e.documentoUrl) contenido = await pdf(e.documentoUrl);
      else {
        const completa = rutaSegura(e.ruta!);
        if (!completa) throw new Error("Ruta inválida");
        contenido = await readFile(completa);
      }
      const id = await destino.subir(e.carpetas, e.archivo, contenido, e.tipo);
      db.prepare("INSERT INTO drive_sincronizado (clave, ruta_drive, id_drive) VALUES (?, ?, ?)").run(e.clave, [...e.carpetas, e.archivo].join("/"), id);
      r.subidos++;
    } catch (err) {
      r.errores.push({ clave: e.clave, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return r;
}

/** Para pruebas y para el ambiente de desarrollo: escribe en una carpeta local con la misma estructura. */
export function destinoLocal(raiz: string): Destino {
  return {
    nombre: "carpeta local",
    async subir(carpetas, archivo, contenido) {
      const dir = path.join(raiz, ...carpetas);
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, archivo), contenido);
      return null;
    },
  };
}
