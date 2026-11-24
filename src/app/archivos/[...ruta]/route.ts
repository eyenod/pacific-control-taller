import { readFile } from "node:fs/promises";
import path from "node:path";
import { usuarioActual } from "@/lib/acceso";
import { rutaSegura } from "@/lib/archivos";

const TIPOS: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".heic": "image/heic" };

/** Fotos de comprobantes y evidencia: solo para usuarios dentro del sistema. */
export async function GET(_: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  if (!(await usuarioActual())) return new Response("No autorizado", { status: 401 });
  const { ruta } = await params;
  const completa = rutaSegura(ruta.map(decodeURIComponent).join("/"));
  if (!completa) return new Response("No encontrado", { status: 404 });
  try {
    const datos = await readFile(completa);
    return new Response(new Uint8Array(datos), {
      headers: { "Content-Type": TIPOS[path.extname(completa).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
