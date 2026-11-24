import { readFile } from "node:fs/promises";
import { usuarioActual } from "@/lib/acceso";

/** La firma de Omar vive fuera del repositorio (PACIFIC_FIRMA) y solo se sirve a usuarios dentro del sistema. */
export async function GET() {
  if (!(await usuarioActual())) return new Response("No autorizado", { status: 401 });
  const ruta = process.env.PACIFIC_FIRMA;
  if (!ruta) return new Response("Sin firma configurada", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(ruta)), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
  } catch {
    return new Response("Sin firma", { status: 404 });
  }
}
