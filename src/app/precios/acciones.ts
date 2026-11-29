"use server";

import { redirect } from "next/navigation";
import ExcelJS from "exceljs";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { aCentavos } from "@/lib/dinero";
import { guardarPrecio, importarLista, leerListaDePrecios, quitarPrecio } from "@/lib/precios";

const volver = (q: string) => redirect(`/configuracion?${q}#precios`);

export async function guardarPrecioAccion(f: FormData) {
  const u = await requerirUsuario();
  try {
    guardarPrecio(base(), {
      id: Number(f.get("id")) || undefined,
      categoria: String(f.get("categoria") ?? ""),
      nombre: String(f.get("nombre") ?? ""),
      precio: aCentavos(String(f.get("precio") ?? "")),
    }, u);
  } catch (e) {
    if (e instanceof ErrorDeFlujo) volver(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  volver("guardado=1");
}

export async function quitarPrecioAccion(id: number) {
  const u = await requerirUsuario();
  try { quitarPrecio(base(), id, u); } catch (e) { if (e instanceof ErrorDeFlujo) volver(`error=${encodeURIComponent(e.message)}`); throw e; }
  volver("guardado=1");
}

/** Omar descarga su hoja de Google como Excel y la sube aquí: reemplaza la lista completa. */
export async function importarPreciosAccion(f: FormData) {
  const u = await requerirUsuario();
  if (u.rol !== "dueno") volver(`error=${encodeURIComponent("Solo Omar cambia la lista de precios.")}`);
  const archivo = f.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) volver(`error=${encodeURIComponent("Elige el archivo de Excel.")}`);
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(await (archivo as File).arrayBuffer());
  } catch {
    volver(`error=${encodeURIComponent("No se pudo leer el archivo. Descárgalo de Google como Excel (.xlsx).")}`);
  }
  const filas: unknown[][] = [];
  libro.worksheets[0].eachRow({ includeEmpty: true }, (fila, n) => { filas[n - 1] = (fila.values as unknown[]).slice(1); });
  const r = leerListaDePrecios(filas);
  if (r.precios.length === 0) volver(`error=${encodeURIComponent("No encontré precios en ese archivo.")}`);
  importarLista(base(), r);
  volver(`guardado=1&importados=${r.precios.length}&avisos=${encodeURIComponent(r.avisos.join(" | "))}`);
}
