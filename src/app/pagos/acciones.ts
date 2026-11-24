"use server";

import { redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { ArchivoInvalido, guardarFoto, moverFoto, rutaSegura } from "@/lib/archivos";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { aCentavos } from "@/lib/dinero";
import { elegirMonto, extraerMontos, leerTexto } from "@/lib/pagos/lectura";
import { estadoDeCuenta, registrarPago, siguientePago } from "@/lib/pagos/pagos";
import type { FormaPago } from "@/lib/contratos/redaccion";

const FORMAS: FormaPago[] = ["transferencia", "mercado_pago", "efectivo", "terminal"];

/** Paso 1: subir la foto. El sistema intenta leer el monto y pasa a confirmar. */
export async function subirComprobante(proyectoId: number, f: FormData) {
  await requerirUsuario();
  const ruta = `/proyectos/${proyectoId}/pago`;
  let foto: string;
  try {
    foto = await guardarFoto(f.get("foto") as File, "pendientes");
  } catch (e) {
    if (e instanceof ArchivoInvalido) redirect(`${ruta}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  const e = estadoDeCuenta(base(), proyectoId);
  const esperado = e ? siguientePago(e).monto : null;
  const completa = rutaSegura(foto);
  const leido = completa ? elegirMonto(extraerMontos(await leerTexto(completa)), esperado) : null;
  redirect(`${ruta}?foto=${encodeURIComponent(foto)}${leido ? `&leido=${leido}` : ""}`);
}

/** Paso 2: la persona confirma monto, fecha y forma de pago. Se registra el pago y sale el recibo. */
export async function confirmarPago(proyectoId: number, foto: string, f: FormData) {
  const u = await requerirUsuario();
  const ruta = `/proyectos/${proyectoId}/pago?foto=${encodeURIComponent(foto)}`;
  if (!foto.startsWith("pendientes/") || !rutaSegura(foto)) redirect(`/proyectos/${proyectoId}/pago?error=${encodeURIComponent("Vuelve a subir la foto.")}`);
  const monto = aCentavos(String(f.get("monto") ?? ""));
  const forma = String(f.get("forma")) as FormaPago;
  const fecha = String(f.get("fecha") ?? "");
  if (!monto || !FORMAS.includes(forma) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) redirect(`${ruta}&error=${encodeURIComponent("Revisa monto, fecha y forma de pago.")}`);
  const db = base();
  const numero = (db.prepare("SELECT numero FROM proyectos WHERE id = ?").get(proyectoId) as { numero: number }).numero;
  let reciboId: number;
  try {
    const definitiva = await moverFoto(foto, `proyectos/${numero}/comprobantes`);
    try {
      reciboId = registrarPago(db, { proyectoId, monto, fecha, forma, comprobante: definitiva }, u).reciboId;
    } catch (e) {
      await moverFoto(definitiva, "pendientes"); // se regresa para poder corregir y reintentar
      throw e;
    }
  } catch (e) {
    if (e instanceof ErrorDeFlujo || e instanceof ArchivoInvalido) redirect(`${ruta}&error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/recibos/${reciboId}?nuevo=1`);
}
