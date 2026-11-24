"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ArchivoInvalido, guardarFoto } from "@/lib/archivos";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import {
  agregarFotos, agregarVideo, cancelar, cerrarProyecto, marcarEntregado, marcarTerminado, pausar, reanudar, type TipoEvidencia,
} from "@/lib/evidencia";

async function hacer(proyectoId: number, fn: () => Promise<void> | void, ok = "") {
  try {
    await fn();
  } catch (e) {
    if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`/proyectos/${proyectoId}?error=${encodeURIComponent(e.message)}#entrega`);
    throw e;
  }
  redirect(`/proyectos/${proyectoId}${ok ? `?aviso=${encodeURIComponent(ok)}` : ""}#entrega`);
}

export async function subirEvidencia(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  const tipo = (String(f.get("tipo")) === "instalado" ? "instalado" : "terminado") as TipoEvidencia;
  const fotos = f.getAll("fotos").filter((x): x is File => x instanceof File && x.size > 0);
  const video = String(f.get("video") ?? "").trim();
  await hacer(proyectoId, async () => {
    if (fotos.length === 0 && !video) throw new ErrorDeFlujo("Agrega fotos o el enlace del video.");
    const numero = (base().prepare("SELECT numero FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number }).numero;
    const rutas: string[] = [];
    for (const foto of fotos) rutas.push(await guardarFoto(foto, `proyectos/${numero}/${tipo}`));
    if (rutas.length) agregarFotos(base(), proyectoId, tipo, rutas, u);
    if (video) agregarVideo(base(), proyectoId, tipo, video, u);
  }, "Evidencia guardada.");
}

export async function terminado(proyectoId: number) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => marcarTerminado(base(), proyectoId, u), "Marcado como terminado en taller.");
}

export async function entregado(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => marcarEntregado(base(), proyectoId, String(f.get("fecha") ?? ""), u), "Marcado como entregado.");
}

export async function cerrar(proyectoId: number) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => cerrarProyecto(base(), proyectoId, u), "Proyecto cerrado.");
}

export async function pausarProyecto(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => pausar(base(), proyectoId, String(f.get("motivo") ?? ""), u), "Proyecto pausado.");
}

export async function reanudarProyecto(proyectoId: number) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => reanudar(base(), proyectoId, u), "Proyecto reanudado.");
}

export async function cancelarProyecto(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  await hacer(proyectoId, () => cancelar(base(), proyectoId, String(f.get("motivo") ?? ""), u), "Proyecto cancelado.");
}
