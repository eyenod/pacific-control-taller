import { readFile } from "node:fs/promises";
import path from "node:path";
import { usuarioActual } from "@/lib/acceso";
import { rutaSegura, TIPOS_DOCUMENTO } from "@/lib/archivos";


/** Fotos y documentos subidos: solo para usuarios dentro del sistema. */
export async function GET(_: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  if (!(await usuarioActual())) return new Response("No autorizado", { status: 401 });
  const { ruta } = await params;
  const completa = rutaSegura(ruta.map(decodeURIComponent).join("/"));
  if (!completa) return new Response("No encontrado", { status: 404 });
  try {
    const datos = await readFile(completa);
    const ext = path.extname(completa).toLowerCase();
    const enLinea = ext === ".pdf" || ext in { ".jpg": 1, ".png": 1, ".webp": 1, ".heic": 1 };
    return new Response(new Uint8Array(datos), {
      headers: {
        "Content-Type": TIPOS_DOCUMENTO[ext] ?? "application/octet-stream",
        "Content-Disposition": enLinea ? "inline" : `attachment; filename="${path.basename(completa)}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
