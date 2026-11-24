"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ArchivoInvalido, guardarFoto } from "@/lib/archivos";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { crearPropuesta, guardarPropuesta, type DatosPropuesta } from "@/lib/propuesta";

export async function abrirPropuesta(proyectoId: number) {
  const u = await requerirUsuario();
  redirect(`/propuestas/${crearPropuesta(base(), proyectoId, u)}`);
}

export async function guardar(id: number, f: FormData) {
  await requerirUsuario();
  const datos = JSON.parse(String(f.get("datos"))) as DatosPropuesta;
  try {
    // Imagen nueva para una lámina (una a la vez, desde el celular).
    const indice = Number(f.get("indiceImagen"));
    const imagen = f.get("imagen");
    if (imagen instanceof File && imagen.size > 0 && datos.laminas[indice]) {
      const numero = (base().prepare("SELECT p.numero FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id WHERE d.id = ?").get(id) as { numero: number }).numero;
      datos.laminas[indice].imagen = await guardarFoto(imagen, `proyectos/${numero}/propuesta`);
    }
    guardarPropuesta(base(), id, datos);
  } catch (e) {
    if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`/propuestas/${id}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/propuestas/${id}?guardado=1`);
}
