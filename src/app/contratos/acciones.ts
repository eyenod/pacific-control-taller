"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import {
  abrirBorradorContrato, aprobarContrato, aprobarRedaccion, enviarContrato, guardarContrato, guardarProveedor, regresarContrato,
} from "@/lib/contratos/documentos";
import type { DatosContrato } from "@/lib/contratos/redaccion";

function conError(ruta: string, e: unknown): never {
  if (e instanceof ErrorDeFlujo) redirect(`${ruta}?error=${encodeURIComponent(e.message)}`);
  throw e;
}

export async function abrirContrato(proyectoId: number) {
  const u = await requerirUsuario();
  let id: number;
  try {
    id = abrirBorradorContrato(base(), proyectoId, u);
  } catch (e) {
    conError(`/proyectos/${proyectoId}`, e);
  }
  redirect(`/contratos/${id}`);
}

export async function guardar(id: number, f: FormData) {
  const u = await requerirUsuario();
  const accion = String(f.get("accion") ?? "guardar");
  try {
    guardarContrato(base(), id, JSON.parse(String(f.get("datos"))) as DatosContrato, String(f.get("domicilio") ?? ""), u);
    if (accion === "mandar") enviarContrato(base(), id, u);
    if (accion === "aprobar") aprobarContrato(base(), id, u);
  } catch (e) {
    conError(`/contratos/${id}`, e);
  }
  redirect(`/contratos/${id}${accion === "guardar" ? "?guardado=1" : ""}`);
}

export async function mandar(id: number) {
  const u = await requerirUsuario();
  try { enviarContrato(base(), id, u); } catch (e) { conError(`/contratos/${id}`, e); }
  redirect(`/contratos/${id}`);
}

export async function aprobar(id: number) {
  const u = await requerirUsuario();
  try { aprobarContrato(base(), id, u); } catch (e) { conError(`/contratos/${id}`, e); }
  redirect(`/contratos/${id}`);
}

export async function regresar(id: number, f: FormData) {
  const u = await requerirUsuario();
  try { regresarContrato(base(), id, String(f.get("comentario") ?? ""), u); } catch (e) { conError(`/contratos/${id}`, e); }
  redirect(`/contratos/${id}`);
}

export async function guardarDatosPacific(f: FormData) {
  const u = await requerirUsuario();
  const campos = ["representante", "rfc", "domicilio", "telefono", "correo", "nombre", "ciudad"] as const;
  try {
    guardarProveedor(base(), Object.fromEntries(campos.map((k) => [k, String(f.get(k) ?? "")])), u);
  } catch (e) {
    conError("/configuracion", e);
  }
  redirect("/configuracion?guardado=1");
}

export async function aprobarClausula(clave: "tres_pagos" | "apartado") {
  const u = await requerirUsuario();
  try { aprobarRedaccion(base(), clave, u); } catch (e) { conError("/configuracion", e); }
  redirect("/configuracion?guardado=1");
}
