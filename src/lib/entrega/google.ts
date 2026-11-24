/**
 * Conexión real con Google Drive (OAuth, permiso drive.file).
 * Necesita GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y PACIFIC_URL; el token de Omar queda en la base.
 * Nota: no se ha podido probar contra Google hasta que exista el proyecto de Google Cloud.
 */
import type { DatabaseSync } from "node:sqlite";
import type { Destino } from "./drive.ts";

const ALCANCE = "https://www.googleapis.com/auth/drive.file";

export function configurado(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.PACIFIC_URL);
}

const regreso = () => `${process.env.PACIFIC_URL}/drive/regreso`;

export function urlAutorizacion(estado: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: regreso(), response_type: "code", scope: ALCANCE,
    access_type: "offline", prompt: "consent", state: estado,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function token(cuerpo: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...cuerpo }),
  });
  if (!r.ok) throw new Error(`Google respondió ${r.status}: ${await r.text()}`);
  return (await r.json()) as { access_token: string; refresh_token?: string; expires_in: number };
}

export async function guardarCodigo(db: DatabaseSync, codigo: string) {
  const t = await token({ code: codigo, grant_type: "authorization_code", redirect_uri: regreso() });
  if (!t.refresh_token) throw new Error("Google no entregó permiso permanente; vuelve a conectar.");
  db.prepare("INSERT INTO parametros (clave, valor, descripcion) VALUES ('drive_refresh_token', ?, 'Permiso de Drive (privado)') ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor")
    .run(t.refresh_token);
}

export function conectado(db: DatabaseSync): boolean {
  return Boolean((db.prepare("SELECT valor FROM parametros WHERE clave = 'drive_refresh_token'").get() as { valor: string } | undefined)?.valor);
}

export function destinoGoogle(db: DatabaseSync): Destino {
  let acceso: { valor: string; vence: number } | null = null;
  const carpetas = new Map<string, string>();
  const refresh = () => (db.prepare("SELECT valor FROM parametros WHERE clave = 'drive_refresh_token'").get() as { valor: string }).valor;

  async function api(url: string, init: RequestInit = {}) {
    if (!acceso || acceso.vence < Date.now() + 60_000) {
      const t = await token({ refresh_token: refresh(), grant_type: "refresh_token" });
      acceso = { valor: t.access_token, vence: Date.now() + t.expires_in * 1000 };
    }
    const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${acceso.valor}` } });
    if (!r.ok) throw new Error(`Drive respondió ${r.status}: ${await r.text()}`);
    return r.json() as Promise<{ id: string; files?: Array<{ id: string }> }>;
  }

  async function carpeta(nombre: string, padre: string | null): Promise<string> {
    const clave = `${padre ?? "raiz"}/${nombre}`;
    const guardada = carpetas.get(clave);
    if (guardada) return guardada;
    const q = [`name = '${nombre.replace(/'/g, "\\'")}'`, "mimeType = 'application/vnd.google-apps.folder'", "trashed = false", padre ? `'${padre}' in parents` : "'root' in parents"].join(" and ");
    const busqueda = await api(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`);
    const id = busqueda.files?.[0]?.id ?? (await api("https://www.googleapis.com/drive/v3/files", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nombre, mimeType: "application/vnd.google-apps.folder", ...(padre ? { parents: [padre] } : {}) }),
    })).id;
    carpetas.set(clave, id);
    return id;
  }

  return {
    nombre: "Google Drive",
    async subir(ruta, archivo, contenido, tipo) {
      let padre: string | null = null;
      for (const c of ruta) padre = await carpeta(c, padre);
      const limite = "pacific" + Date.now();
      const meta = JSON.stringify({ name: archivo, parents: [padre] });
      const cuerpo = Buffer.concat([
        Buffer.from(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\nContent-Type: ${tipo}\r\n\r\n`),
        Buffer.from(contenido),
        Buffer.from(`\r\n--${limite}--`),
      ]);
      const r = await api("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
        method: "POST", headers: { "Content-Type": `multipart/related; boundary=${limite}` }, body: cuerpo,
      });
      return r.id;
    },
  };
}
