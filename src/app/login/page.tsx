import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { base } from "@/lib/db";
import { claveCorrecta, crearSesion } from "@/lib/sesion";
import { GALLETA, usuarioActual } from "@/lib/acceso";

export const dynamic = "force-dynamic";

async function entrar(formulario: FormData) {
  "use server";
  const usuario = String(formulario.get("usuario") ?? "").trim().toLowerCase();
  const clave = String(formulario.get("clave") ?? "");
  const fila = base()
    .prepare("SELECT id, clave_hash FROM usuarios WHERE usuario = ? AND activo = 1")
    .get(usuario) as { id: number; clave_hash: string } | undefined;
  if (!fila || !claveCorrecta(clave, fila.clave_hash)) redirect("/login?error=1");
  (await cookies()).set(GALLETA, crearSesion(fila.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  base().prepare("INSERT INTO bitacora (evento, actor_id) VALUES ('entrada', ?)").run(fila.id);
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await usuarioActual()) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/pacific-logo-horizontal-rojo.svg" alt="Pacific Woodworks" className="mx-auto mb-8 h-10" />
        <h1 className="mb-6 text-center text-lg font-medium">Control del taller</h1>
        <form action={entrar} className="space-y-4 rounded-xl border border-linea bg-white p-6 shadow-sm">
          <label className="block text-sm">
            <span className="mb-1 block text-veta">Usuario</span>
            <select name="usuario" className="w-full rounded-md border border-linea bg-white px-3 py-3 text-base">
              <option value="omar">Omar</option>
              <option value="leska">Leska</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-veta">Clave</span>
            <input name="clave" type="password" required autoComplete="current-password"
              className="w-full rounded-md border border-linea px-3 py-3 text-base" />
          </label>
          {error && <p role="alert" className="text-sm text-pacific">Usuario o clave incorrectos.</p>}
          <button className="w-full rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro">
            Entrar
          </button>
        </form>
      </div>
    </main>
  );
}
