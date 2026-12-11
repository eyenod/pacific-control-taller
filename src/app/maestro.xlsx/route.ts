import { base } from "@/lib/db";
import { usuarioActual } from "@/lib/acceso";
import { exportarMaestro } from "@/lib/exportar-maestro";
import { hoyEnTaller } from "@/lib/fechas";

export const dynamic = "force-dynamic";

/** Excel con el estado actual de todos los proyectos (la app es la fuente; esto es solo una copia). */
export async function GET() {
  if (!(await usuarioActual())) return new Response("Inicia sesión", { status: 401 });
  const archivo = await exportarMaestro(base());
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="maestro-pacific-${hoyEnTaller()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
