/**
 * Fechas como texto "AAAA-MM-DD" (sin hora ni zona), para que un plazo de 35 días
 * siempre caiga en el mismo día sin importar dónde corra el servidor.
 */

export type Fecha = string; // "2026-12-16"

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function aUTC(f: Fecha): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  if (!m) throw new Error(`Fecha inválida: ${f}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCMonth() !== Number(m[2]) - 1) throw new Error(`Fecha inexistente: ${f}`);
  return d;
}

function deUTC(d: Date): Fecha {
  return d.toISOString().slice(0, 10);
}

export function crearFecha(anio: number, mes: number, dia: number): Fecha {
  return deUTC(new Date(Date.UTC(anio, mes - 1, dia)));
}

export function sumarDias(f: Fecha, dias: number): Fecha {
  const d = aUTC(f);
  d.setUTCDate(d.getUTCDate() + dias);
  return deUTC(d);
}

export function diaDeLaSemana(f: Fecha): string {
  return DIAS[aUTC(f).getUTCDay()];
}

/** "miércoles 16 de diciembre de 2026" */
export function fechaLarga(f: Fecha): string {
  const d = aUTC(f);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

export interface Plazo {
  semanas: number;
  dias: number;
}

export function diasNaturales(p: Plazo): number {
  return p.semanas * 7 + p.dias;
}

const NUMEROS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];

/** "cinco (5) semanas y seis (6) días, equivalentes a cuarenta y un días naturales" se arma en la plantilla; aquí solo la parte de semanas y días. */
export function plazoEnTexto(p: Plazo): string {
  const sem = p.semanas === 1 ? "una" : (NUMEROS[p.semanas] ?? String(p.semanas));
  const s = `${sem} (${p.semanas}) ${p.semanas === 1 ? "semana" : "semanas"}`;
  if (p.dias === 0) return s;
  const dia = p.dias === 1 ? "un" : (NUMEROS[p.dias] ?? String(p.dias));
  return `${s} y ${dia} (${p.dias}) ${p.dias === 1 ? "día" : "días"}`;
}

/** Fecha de entrega comprometida: fecha límite del anticipo + días naturales del plazo. */
export function fechaEntrega(fechaLimiteAnticipo: Fecha, plazo: Plazo): Fecha {
  return sumarDias(fechaLimiteAnticipo, diasNaturales(plazo));
}

export function compararFechas(a: Fecha, b: Fecha): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function diasEntre(desde: Fecha, hasta: Fecha): number {
  return Math.round((aUTC(hasta).getTime() - aUTC(desde).getTime()) / 86_400_000);
}

/** Fecha de hoy en la zona del taller (Bahía de Banderas), no en la del servidor. */
export function hoyEnTaller(ahora = new Date()): Fecha {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Bahia_Banderas" });
}
