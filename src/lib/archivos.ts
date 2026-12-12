/**
 * Fotos de comprobantes y evidencia. Viven fuera del repositorio (PACIFIC_ARCHIVOS o data/archivos)
 * y se sirven solo a usuarios dentro del sistema. Más adelante se copian al Drive de Pacific.
 */
import { mkdir, writeFile, rename } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

export const TIPOS_IMAGEN: Record<string, string> = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "image/heif": ".heic",
};
export const MAXIMO_BYTES = 15 * 1024 * 1024;

export function carpetaArchivos(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.PACIFIC_ARCHIVOS ?? path.join(process.cwd(), "data", "archivos"));
}

/** Ruta absoluta a partir de una ruta relativa guardada en la base, sin permitir salir de la carpeta. */
export function rutaSegura(relativa: string): string | null {
  const base = carpetaArchivos();
  const completa = path.resolve(base, relativa);
  return completa.startsWith(base + path.sep) ? completa : null;
}

export class ArchivoInvalido extends Error {}

/** Guarda una foto subida. Devuelve la ruta relativa (lo que va en la base). */
export async function guardarFoto(archivo: File, carpeta: string): Promise<string> {
  if (!archivo || archivo.size === 0) throw new ArchivoInvalido("Falta la foto del comprobante.");
  const ext = TIPOS_IMAGEN[archivo.type];
  if (!ext) throw new ArchivoInvalido("El archivo debe ser una foto (JPG, PNG, WEBP o HEIC).");
  if (archivo.size > MAXIMO_BYTES) throw new ArchivoInvalido("La foto pesa más de 15 MB.");
  const relativa = path.join(carpeta, `${Date.now()}-${randomBytes(4).toString("hex")}${ext}`);
  const destino = rutaSegura(relativa);
  if (!destino) throw new ArchivoInvalido("Ruta inválida.");
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, Buffer.from(await archivo.arrayBuffer()));
  return relativa;
}

/** Documentos hechos fuera de la app (cotización en PDF o Excel, contrato escaneado). */
export const TIPOS_DOCUMENTO: Record<string, string> = {
  ".pdf": "application/pdf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".heic": "image/heic",
};

/** Guarda un documento subido conservando su extensión. Devuelve la ruta relativa. */
export async function guardarDocumento(archivo: File, carpeta: string): Promise<string> {
  if (!archivo || archivo.size === 0) throw new ArchivoInvalido("Falta el archivo.");
  const ext = path.extname(archivo.name).toLowerCase();
  if (!TIPOS_DOCUMENTO[ext]) throw new ArchivoInvalido("El archivo debe ser PDF, Excel, Word o foto.");
  if (archivo.size > MAXIMO_BYTES) throw new ArchivoInvalido("El archivo pesa más de 15 MB.");
  const contenido = Buffer.from(await archivo.arrayBuffer());
  if (ext === ".pdf" && contenido.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ArchivoInvalido("Ese archivo no es un PDF válido.");
  const relativa = path.join(carpeta, `${Date.now()}-${randomBytes(4).toString("hex")}${ext === ".jpeg" ? ".jpg" : ext}`);
  const destino = rutaSegura(relativa);
  if (!destino) throw new ArchivoInvalido("Ruta inválida.");
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, contenido);
  return relativa;
}

/** Mueve una foto pendiente a la carpeta del proyecto cuando se confirma el pago. */
export async function moverFoto(relativa: string, carpeta: string): Promise<string> {
  const origen = rutaSegura(relativa);
  const nueva = path.join(carpeta, path.basename(relativa));
  const destino = rutaSegura(nueva);
  if (!origen || !destino) throw new ArchivoInvalido("Ruta inválida.");
  await mkdir(path.dirname(destino), { recursive: true });
  await rename(origen, destino);
  return nueva;
}
