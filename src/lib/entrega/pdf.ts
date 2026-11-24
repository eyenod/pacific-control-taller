/**
 * Convierte una página de la app en PDF con Chrome sin pantalla (el mismo resultado que "Guardar PDF").
 * En el servidor necesita google-chrome o chromium (CHROME_PATH). Se usa para la copia al Drive.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { crearSesion } from "../sesion.ts";

export interface Impresora {
  pdf(ruta: string): Promise<Uint8Array>;
  cerrar(): void;
}

export async function abrirImpresora(baseUrl: string, usuarioId: number, puerto = 9400): Promise<Impresora> {
  const chrome: ChildProcess = spawn(process.env.CHROME_PATH ?? "google-chrome", [
    "--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${puerto}`, `--user-data-dir=/tmp/pacific-pdf-${puerto}`, "about:blank",
  ], { stdio: "ignore" });
  let lista: Array<{ type: string; webSocketDebuggerUrl: string }> = [];
  for (let i = 0; i < 40 && lista.length === 0; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try { lista = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json(); } catch { /* todavía arrancando */ }
  }
  const pagina = lista.find((t) => t.type === "page");
  if (!pagina) { chrome.kill(); throw new Error("No arrancó Chrome para generar PDF."); }
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.addEventListener("open", r); ws.addEventListener("error", x); });
  let n = 0;
  const pend = new Map<number, (v: Record<string, unknown>) => void>();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data));
    if (pend.has(m.id)) { pend.get(m.id)!(m.result ?? {}); pend.delete(m.id); }
  });
  const cmd = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const host = new URL(baseUrl).hostname;
  await cmd("Network.enable");
  await cmd("Page.enable");
  await cmd("Network.setCookie", { name: "pacific_sesion", value: crearSesion(usuarioId), domain: host, path: "/", httpOnly: true });
  return {
    async pdf(ruta) {
      const cargada = new Promise<void>((r) => {
        const f = (e: MessageEvent) => { if (JSON.parse(String(e.data)).method === "Page.loadEventFired") { ws.removeEventListener("message", f); r(); } };
        ws.addEventListener("message", f);
      });
      await cmd("Page.navigate", { url: `${baseUrl}${ruta}` });
      await cargada;
      await new Promise((r) => setTimeout(r, 400)); // imágenes
      const { data } = await cmd("Page.printToPDF", { preferCSSPageSize: true, printBackground: false }) as { data: string };
      return Buffer.from(data, "base64");
    },
    cerrar() { ws.close(); chrome.kill(); },
  };
}
