"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ArchivoInvalido, guardarFoto } from "@/lib/archivos";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import {
  agregarFotosEspacio, crearProspecto, fijarSiguientePaso, marcarCotizacionEnviada, noContactar, registrarContacto,
  registrarRecordatorioAnticipo, registrarSeguimiento, type Canal,
} from "@/lib/prospectos";

const CANALES: Canal[] = ["whatsapp", "instagram", "llamada", "en_persona", "otro"];

function conError(ruta: string, e: unknown): never {
  if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}error=${encodeURIComponent(e.message)}`);
  throw e;
}

export async function nuevoProspecto(f: FormData) {
  const u = await requerirUsuario();
  const tipo = String(f.get("tipo") ?? "");
  const canal = String(f.get("canal") ?? "whatsapp") as Canal;
  let id: number;
  try {
    id = crearProspecto(base(), {
      cliente: String(f.get("cliente") ?? ""),
      telefono: String(f.get("telefono") ?? ""),
      descripcion: String(f.get("descripcion") ?? ""),
      canal: CANALES.includes(canal) ? canal : "otro",
      tipo: tipo === "chico" || tipo === "mediano" || tipo === "grande" ? tipo : null,
      responsableId: Number(f.get("responsable")) || u.id,
      siguientePaso: String(f.get("paso") ?? ""),
      siguienteFecha: String(f.get("fecha") ?? ""),
      apruebaOtro: f.get("aprueba") ? { nombre: String(f.get("aprueba")), telefono: String(f.get("aprueba_tel") ?? "") } : null,
    }, u);
  } catch (e) {
    conError("/proyectos/nuevo", e);
  }
  redirect(`/proyectos/${id}`);
}

/** Desde el tablero: "ya lo contacté", "ya mandé el seguimiento", "ya mandé el recordatorio". */
export async function hecho(tipo: string, proyectoId: number, documentoId: number | null, dia: number | null) {
  const u = await requerirUsuario();
  const db = base();
  if (tipo === "sin_respuesta") registrarContacto(db, proyectoId, u);
  if (tipo === "seguimiento" && documentoId && dia) registrarSeguimiento(db, proyectoId, documentoId, dia, u);
  if (tipo === "anticipo") registrarRecordatorioAnticipo(db, proyectoId, u);
  redirect("/");
}

export async function contactado(proyectoId: number) {
  const u = await requerirUsuario();
  registrarContacto(base(), proyectoId, u);
  redirect(`/proyectos/${proyectoId}#seguimiento`);
}

export async function siguientePaso(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  try {
    fijarSiguientePaso(base(), proyectoId, String(f.get("paso") ?? ""), String(f.get("fecha") ?? ""), Number(f.get("responsable")) || u.id, u);
  } catch (e) {
    conError(`/proyectos/${proyectoId}`, e);
  }
  redirect(`/proyectos/${proyectoId}?aviso=${encodeURIComponent("Siguiente paso guardado.")}#seguimiento`);
}

export async function subirFotosEspacio(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  const fotos = f.getAll("fotos").filter((x): x is File => x instanceof File && x.size > 0);
  try {
    if (fotos.length === 0) throw new ErrorDeFlujo("Elige al menos una foto.");
    const numero = (base().prepare("SELECT numero FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number }).numero;
    const rutas: string[] = [];
    for (const foto of fotos) rutas.push(await guardarFoto(foto, `proyectos/${numero}/espacio`));
    agregarFotosEspacio(base(), proyectoId, rutas, u);
  } catch (e) {
    conError(`/proyectos/${proyectoId}`, e);
  }
  redirect(`/proyectos/${proyectoId}?aviso=${encodeURIComponent("Fotos guardadas.")}#seguimiento`);
}

export async function cambiarNoContactar(proyectoId: number, valor: boolean) {
  const u = await requerirUsuario();
  noContactar(base(), proyectoId, valor, u);
  redirect(`/proyectos/${proyectoId}#seguimiento`);
}

export async function cotizacionEnviada(documentoId: number) {
  const u = await requerirUsuario();
  try {
    marcarCotizacionEnviada(base(), documentoId, u);
  } catch (e) {
    conError(`/cotizaciones/${documentoId}`, e);
  }
  redirect(`/cotizaciones/${documentoId}`);
}
