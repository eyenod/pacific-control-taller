import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

/** Claves con scrypt: "scrypt$sal$hash". */
export function cifrarClave(clave: string): string {
  const sal = randomBytes(16).toString("hex");
  const hash = scryptSync(clave, sal, 64).toString("hex");
  return `scrypt$${sal}$${hash}`;
}

export function claveCorrecta(clave: string, guardada: string): boolean {
  const [tipo, sal, hash] = guardada.split("$");
  if (tipo !== "scrypt" || !sal || !hash) return false;
  const calculado = scryptSync(clave, sal, 64);
  const esperado = Buffer.from(hash, "hex");
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

const DURACION_MS = 1000 * 60 * 60 * 24 * 14; // dos semanas

function secreto(): string {
  const s = process.env.SESION_SECRETO;
  if (s && s.length >= 24) return s;
  if (process.env.NODE_ENV === "production") throw new Error("Falta SESION_SECRETO (24 caracteres o más).");
  return "solo-desarrollo-no-usar-en-servidor";
}

function firmar(datos: string): string {
  return createHmac("sha256", secreto()).update(datos).digest("base64url");
}

/** Galleta "idUsuario.vence.firma". */
export function crearSesion(usuarioId: number, ahora = Date.now()): string {
  const datos = `${usuarioId}.${ahora + DURACION_MS}`;
  return `${datos}.${firmar(datos)}`;
}

export function leerSesion(valor: string | undefined, ahora = Date.now()): number | null {
  if (!valor) return null;
  const partes = valor.split(".");
  if (partes.length !== 3) return null;
  const [id, vence, firma] = partes;
  const esperada = firmar(`${id}.${vence}`);
  const a = Buffer.from(firma);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(vence) < ahora) return null;
  return Number(id);
}

export interface Usuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: "dueno" | "administracion";
}

export function asegurarUsuarios(db: DatabaseSync, claves: { omar?: string; leska?: string }) {
  const existe = db.prepare("SELECT 1 FROM usuarios WHERE usuario = ?");
  const crear = db.prepare("INSERT INTO usuarios (usuario, nombre, rol, clave_hash) VALUES (?, ?, ?, ?)");
  const lista: Array<[string, string, Usuario["rol"], string | undefined]> = [
    ["omar", "Omar", "dueno", claves.omar],
    ["leska", "Leska", "administracion", claves.leska],
  ];
  for (const [usuario, nombre, rol, clave] of lista) {
    if (existe.get(usuario) || !clave) continue;
    crear.run(usuario, nombre, rol, cifrarClave(clave));
  }
}
