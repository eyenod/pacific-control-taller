"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { aCentavos } from "@/lib/dinero";
import { descartarAviso, editarProyecto } from "@/lib/edicion";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fechaO = (f: FormData, k: string) => texto(f, k) || null;

function monto(f: FormData, k: string, nombre: string): number | null {
  const v = texto(f, k);
  if (!v) return null;
  const c = aCentavos(v);
  if (c === null) throw new ErrorDeFlujo(`${nombre}: escribe solo la cantidad, por ejemplo 45,000.`);
  return c;
}

export async function guardarEdicion(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  const ruta = `/proyectos/${proyectoId}/editar`;
  let cambios: string[] = [];
  try {
    cambios = editarProyecto(base(), proyectoId, {
      cliente: texto(f, "cliente"),
      descripcion: texto(f, "descripcion"),
      etapa: texto(f, "etapa"),
      fechaCotizacion: fechaO(f, "fecha_cotizacion"),
      fechaAnticipo: fechaO(f, "fecha_anticipo"),
      entregaEstimada: fechaO(f, "entrega_estimada"),
      entregaReal: fechaO(f, "entrega_real"),
      total: monto(f, "total", "Total"),
      comision: monto(f, "comision", "Comisión"),
    }, u);
  } catch (e) {
    if (e instanceof ErrorDeFlujo) redirect(`${ruta}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  const aviso = cambios.length ? `Guardado (${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}).` : "No había nada que cambiar.";
  redirect(`/proyectos/${proyectoId}?aviso=${encodeURIComponent(aviso)}`);
}

export async function avisoRevisado(proyectoId: number, avisoId: number) {
  const u = await requerirUsuario();
  descartarAviso(base(), proyectoId, avisoId, u);
  redirect(`/proyectos/${proyectoId}`);
}
