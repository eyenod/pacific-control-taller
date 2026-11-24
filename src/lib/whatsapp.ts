/**
 * Mensajes listos para WhatsApp. Mientras no esté conectada la API de Meta, nada se manda solo:
 * el sistema arma el texto y un enlace que abre WhatsApp con el mensaje escrito; Leska lo revisa y lo envía.
 */
import { formatoPesos, type Centavos } from "./dinero.ts";
import { fechaLarga, type Fecha } from "./fechas.ts";

export function telefonoInternacional(telefono: string | null | undefined): string | null {
  const d = (telefono ?? "").replace(/\D/g, "");
  if (d.length === 10) return `52${d}`;
  if (d.length === 12 && d.startsWith("52")) return d;
  if (d.length === 13 && d.startsWith("521")) return `52${d.slice(3)}`;
  return d.length >= 11 ? d : null;
}

export function enlaceWhatsApp(telefono: string | null | undefined, texto: string): string | null {
  const tel = telefonoInternacional(telefono);
  return tel ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}` : null;
}

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? "";

export const mensajes = {
  primerContacto: (nombre: string, mueble: string) =>
    `Hola ${primerNombre(nombre)}, gracias por escribir a Pacific Woodworks. Para cotizar ${mueble ? `tu ${mueble.toLowerCase()}` : "tu proyecto"}, ¿nos compartes dos fotos del espacio y las medidas aproximadas?`,
  pedirFotos: (nombre: string) =>
    `Hola ${primerNombre(nombre)}, para poder cotizar nos faltan dos fotos del espacio (de frente y de lado) y las medidas aproximadas. ¡Gracias!`,
  seguimiento: (dia: number, nombre: string, folio: string, mueble: string) => {
    const n = primerNombre(nombre);
    if (dia === 1) return `Hola ${n}, te compartimos la cotización ${folio} de ${mueble.toLowerCase()}. Cualquier duda con gusto la vemos.`;
    if (dia === 4) return `Hola ${n}, ¿pudiste revisar la cotización ${folio}? Si quieres ajustar medidas, materiales o acabados, lo vemos sin problema.`;
    if (dia === 11) return `Hola ${n}, la cotización ${folio} ya está por vencer. Si te interesa, la actualizamos y te apartamos fecha en el taller.`;
    return `Hola ${n}, ¿sigues interesado en ${mueble.toLowerCase()}? Con gusto retomamos la cotización ${folio} cuando tú quieras.`;
  },
  anticipo: (nombre: string, fecha: Fecha, monto: Centavos) =>
    `Hola ${primerNombre(nombre)}, te recordamos que la fecha límite del anticipo para iniciar tu proyecto es el ${fechaLarga(fecha)}. Monto: ${formatoPesos(monto)}. ¡Gracias!`,
};
