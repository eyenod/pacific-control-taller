import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/acceso";
import { configurado, urlAutorizacion } from "@/lib/entrega/google";

/** Omar entra con la cuenta de Google dueña del Drive de Pacific y pulsa "Permitir". */
export async function GET(req: Request) {
  const u = await usuarioActual();
  if (!u || u.rol !== "dueno") return NextResponse.redirect(new URL("/configuracion?error=Solo%20Omar%20conecta%20el%20Drive", req.url));
  if (!configurado()) return NextResponse.redirect(new URL("/configuracion?error=Falta%20configurar%20Google%20en%20el%20servidor#drive", req.url));
  const estado = `${u.id}.${Date.now()}`;
  const firma = createHmac("sha256", process.env.SESION_SECRETO ?? "").update(estado).digest("base64url");
  return NextResponse.redirect(urlAutorizacion(`${estado}.${firma}`));
}
