import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { base } from "@/lib/db";
import { usuarioActual } from "@/lib/acceso";
import { guardarCodigo } from "@/lib/entrega/google";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const volver = (q: string) => NextResponse.redirect(new URL(`/configuracion?${q}#drive`, process.env.PACIFIC_URL ?? req.url));
  const u = await usuarioActual();
  const [id, momento, firma] = (url.searchParams.get("state") ?? "").split(".");
  const esperada = createHmac("sha256", process.env.SESION_SECRETO ?? "").update(`${id}.${momento}`).digest("base64url");
  const valida = firma && firma.length === esperada.length && timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
  if (!u || u.rol !== "dueno" || !valida || String(u.id) !== id || Date.now() - Number(momento) > 15 * 60_000)
    return volver("error=No%20se%20pudo%20verificar%20la%20conexi%C3%B3n");
  const codigo = url.searchParams.get("code");
  if (!codigo) return volver("error=Google%20no%20dio%20permiso");
  try {
    await guardarCodigo(base(), codigo);
  } catch (e) {
    return volver(`error=${encodeURIComponent(e instanceof Error ? e.message : "Error con Google")}`);
  }
  base().prepare("INSERT INTO bitacora (evento, detalle, actor_id) VALUES ('drive_conectado', '', ?)").run(u.id);
  return volver("guardado=1");
}
