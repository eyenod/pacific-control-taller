"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ArchivoInvalido, guardarFoto } from "@/lib/archivos";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { crearFicha, guardarFicha, guardarMetodo, type DatosFicha } from "@/lib/fichas";

export async function abrirFicha(proyectoId: number) {
  const u = await requerirUsuario();
  redirect(`/fichas/${crearFicha(base(), proyectoId, u)}`);
}

export async function guardar(id: number, f: FormData) {
  await requerirUsuario();
  const db = base();
  const actual = JSON.parse((db.prepare("SELECT datos_json FROM documentos WHERE id = ?").get(id) as { datos_json: string }).datos_json) as DatosFicha;
  try {
    const datos: DatosFicha = {
      mueble: String(f.get("mueble") ?? ""),
      metodoId: Number(f.get("metodo")) || null,
      medidas: String(f.get("medidas") ?? ""),
      acabado: String(f.get("acabado") ?? ""),
      notas: String(f.get("notas") ?? ""),
      imagen: actual.imagen,
    };
    const imagen = f.get("imagen");
    if (imagen instanceof File && imagen.size > 0) {
      const numero = (db.prepare("SELECT p.numero FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id WHERE d.id = ?").get(id) as { numero: number }).numero;
      datos.imagen = await guardarFoto(imagen, `proyectos/${numero}/ficha`);
    }
    guardarFicha(db, id, datos);
  } catch (e) {
    if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`/fichas/${id}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/fichas/${id}?guardado=1`);
}

export async function guardarMetodoAccion(f: FormData) {
  const u = await requerirUsuario();
  try {
    guardarMetodo(base(), {
      id: Number(f.get("id")) || undefined,
      nombre: String(f.get("nombre") ?? ""), pasos: String(f.get("pasos") ?? ""), materiales: String(f.get("materiales") ?? ""),
      herrajes: String(f.get("herrajes") ?? ""), acabado: String(f.get("acabado") ?? ""),
    }, u);
  } catch (e) {
    if (e instanceof ErrorDeFlujo) redirect(`/configuracion?error=${encodeURIComponent(e.message)}#metodos`);
    throw e;
  }
  redirect("/configuracion?guardado=1#metodos");
}
