"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import {
  abrirBorrador, aprobar, crearProyecto, elegirOpcion, enviarARevision, ErrorDeFlujo, guardarBorrador, regresar,
  type DatosCotizacion,
} from "@/lib/cotizacion/documentos";

function conError(ruta: string, e: unknown): never {
  if (e instanceof ErrorDeFlujo) redirect(`${ruta}?error=${encodeURIComponent(e.message)}`);
  throw e;
}

export async function nuevoProyecto(formulario: FormData) {
  const u = await requerirUsuario();
  let id: number;
  try {
    const tipo = String(formulario.get("tipo") ?? "");
    id = crearProyecto(base(), {
      cliente: String(formulario.get("cliente") ?? ""),
      telefono: String(formulario.get("telefono") ?? ""),
      descripcion: String(formulario.get("descripcion") ?? ""),
      tipo: tipo === "chico" || tipo === "mediano" || tipo === "grande" ? tipo : null,
    }, u);
  } catch (e) {
    conError("/proyectos/nuevo", e);
  }
  redirect(`/proyectos/${id}`);
}

export async function abrirCotizacion(proyectoId: number) {
  const u = await requerirUsuario();
  let id: number;
  try {
    id = abrirBorrador(base(), proyectoId, u);
  } catch (e) {
    conError(`/proyectos/${proyectoId}`, e);
  }
  redirect(`/cotizaciones/${id}`);
}

export async function guardar(id: number, formulario: FormData) {
  const u = await requerirUsuario();
  const datos = JSON.parse(String(formulario.get("datos"))) as DatosCotizacion;
  try {
    guardarBorrador(base(), id, datos, u);
  } catch (e) {
    conError(`/cotizaciones/${id}`, e);
  }
  revalidatePath(`/cotizaciones/${id}`);
  redirect(`/cotizaciones/${id}?guardado=1`);
}

export async function mandarARevision(id: number) {
  const u = await requerirUsuario();
  try {
    enviarARevision(base(), id, u);
  } catch (e) {
    conError(`/cotizaciones/${id}`, e);
  }
  redirect(`/cotizaciones/${id}`);
}

export async function aprobarCotizacion(id: number) {
  const u = await requerirUsuario();
  try {
    aprobar(base(), id, u);
  } catch (e) {
    conError(`/cotizaciones/${id}`, e);
  }
  redirect(`/cotizaciones/${id}`);
}

export async function regresarCotizacion(id: number, formulario: FormData) {
  const u = await requerirUsuario();
  try {
    regresar(base(), id, String(formulario.get("comentario") ?? ""), u);
  } catch (e) {
    conError(`/cotizaciones/${id}`, e);
  }
  redirect(`/cotizaciones/${id}`);
}

export async function elegirOpcionAccion(id: number, indice: number) {
  const u = await requerirUsuario();
  try {
    elegirOpcion(base(), id, indice, u);
  } catch (e) {
    conError(`/cotizaciones/${id}`, e);
  }
  redirect(`/cotizaciones/${id}`);
}
