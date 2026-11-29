/**
 * Opciones de una misma cotización (Leska, 29 nov): el desglose a veces es comparativo,
 * "cuánto con tal material, cuánto con otro". La opción A son los materiales principales;
 * cada opción extra cambia los materiales (y, si hace falta, la mano de obra).
 * Lo demás (porcentajes, instalación, envío, plazo) es igual para todas.
 * Proyecto = varios muebles en bulto; un solo mueble va con desglose aunque pase de $60,000.
 */
import { calcularCotizacion, type EntradaCotizacion, type LineaMaterial, type ResultadoCotizacion } from "./motor.ts";
import type { Centavos } from "../dinero.ts";

export interface Opcion {
  nombre: string;
  materiales: LineaMaterial[];
  manoDeObra?: Centavos;
}

export interface ConOpciones extends EntradaCotizacion {
  nombreOpcion?: string; // nombre de la opción A
  opciones?: Opcion[];
  opcionElegida?: number | null; // 0 = A, 1 = primera opción extra…
  variosMuebles?: boolean;
}

export const letraOpcion = (i: number) => String.fromCharCode(65 + i);

export function nombresOpciones(d: ConOpciones): string[] {
  return [d.nombreOpcion || "Opción A", ...(d.opciones ?? []).map((o, i) => o.nombre || `Opción ${letraOpcion(i + 1)}`)];
}

/** La entrada del motor para la opción i (0 = A). */
export function entradaDeOpcion<T extends ConOpciones>(d: T, i: number): T {
  if (i === 0 || !d.opciones?.[i - 1]) return d;
  const o = d.opciones[i - 1];
  return { ...d, materiales: o.materiales, manoDeObra: o.manoDeObra ?? d.manoDeObra };
}

export function resultadosPorOpcion(d: ConOpciones, limpiar = (m: LineaMaterial[]) => m): ResultadoCotizacion[] {
  return nombresOpciones(d).map((_, i) => {
    const e = entradaDeOpcion(d, i);
    return calcularCotizacion({ ...e, materiales: limpiar(e.materiales) });
  });
}

/** Total que cuenta para el proyecto y el contrato: la opción elegida, o la A mientras el cliente no elige. */
export function totalVigente(d: ConOpciones, limpiar?: (m: LineaMaterial[]) => LineaMaterial[]): Centavos {
  const r = resultadosPorOpcion(d, limpiar);
  return r[d.opcionElegida ?? 0]?.total ?? r[0].total;
}

export function tieneOpciones(d: ConOpciones): boolean {
  return (d.opciones?.length ?? 0) > 0;
}
