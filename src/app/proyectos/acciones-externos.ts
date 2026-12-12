"use server";

import path from "node:path";
import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { aCentavos } from "@/lib/dinero";
import { ArchivoInvalido, guardarDocumento } from "@/lib/archivos";
import { registrarContratoExterno, registrarCotizacionExterna } from "@/lib/externos";
import type { FormaPago } from "@/lib/contratos/redaccion";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function numeroDe(proyectoId: number): number {
  return (base().prepare("SELECT numero FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number }).numero;
}

async function conErrores(ruta: string, hacer: () => Promise<void>) {
  try {
    await hacer();
  } catch (e) {
    if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`${ruta}&error=${encodeURIComponent(e.message)}`);
    throw e;
  }
}

export async function subirCotizacionExterna(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  await conErrores(`/proyectos/${proyectoId}/externo?tipo=cotizacion`, async () => {
    const total = aCentavos(texto(f, "total"));
    if (!total) throw new ErrorDeFlujo("Escribe el total de la cotización, por ejemplo 45,000.");
    const archivo = f.get("archivo") as File;
    const ruta = await guardarDocumento(archivo, path.join("proyectos", String(numeroDe(proyectoId)), "externos"));
    registrarCotizacionExterna(base(), proyectoId, { archivo: ruta, nombreOriginal: archivo.name, total, descripcion: texto(f, "descripcion") }, u);
  });
  redirect(`/proyectos/${proyectoId}?aviso=${encodeURIComponent("Cotización registrada.")}`);
}

export async function subirContratoExterno(proyectoId: number, f: FormData) {
  const u = await requerirUsuario();
  await conErrores(`/proyectos/${proyectoId}/externo?tipo=contrato`, async () => {
    const totalTexto = texto(f, "total");
    const total = totalTexto ? aCentavos(totalTexto) : null;
    if (totalTexto && !total) throw new ErrorDeFlujo("Total: escribe solo la cantidad, por ejemplo 45,000.");
    const archivo = f.get("archivo") as File;
    const ruta = await guardarDocumento(archivo, path.join("proyectos", String(numeroDe(proyectoId)), "externos"));
    registrarContratoExterno(base(), proyectoId, {
      archivo: ruta, nombreOriginal: archivo.name, total,
      esquema: texto(f, "esquema") === "50/30/20" ? "50/30/20" : "60/40",
      apartado: f.get("apartado") === "si",
      formaPago: (texto(f, "forma") || "transferencia") as FormaPago,
      fechaFirma: texto(f, "fecha_firma"),
      entrega: texto(f, "entrega") || null,
    }, u);
  });
  redirect(`/proyectos/${proyectoId}?aviso=${encodeURIComponent("Contrato registrado. Ya puedes registrar los pagos.")}`);
}
