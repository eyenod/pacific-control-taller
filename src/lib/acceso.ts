import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { base } from "./db/index.ts";
import { leerSesion, type Usuario } from "./sesion.ts";

export const GALLETA = "pacific_sesion";

export async function usuarioActual(): Promise<Usuario | null> {
  const id = leerSesion((await cookies()).get(GALLETA)?.value);
  if (id === null) return null;
  const u = base()
    .prepare("SELECT id, usuario, nombre, rol FROM usuarios WHERE id = ? AND activo = 1")
    .get(id) as Usuario | undefined;
  return u ?? null;
}

export async function requerirUsuario(): Promise<Usuario> {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  return u;
}
