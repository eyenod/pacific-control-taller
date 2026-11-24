/**
 * Lectura del monto en la foto de un comprobante (transferencia, Mercado Pago, terminal).
 * El sistema propone; la persona confirma. Nunca se registra un monto leído sin confirmar.
 */
import { execFile } from "node:child_process";
import { aCentavos, type Centavos } from "../dinero.ts";

/** Montos que parecen dinero en un texto: "$14,971.25", "MXN 14 971.25", "14,971.25 MXN", "Monto: 14971.25". */
export function extraerMontos(texto: string): Centavos[] {
  const vistos = new Set<number>();
  const re = /(?:\$|MXN|monto|importe|total|cantidad)[^\d]{0,12}(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2}))|(\d{1,3}(?:,\d{3})+\.\d{2}|\d+\.\d{2})\s*(?:MXN|pesos)/gi;
  for (const m of texto.matchAll(re)) {
    const crudo = (m[1] ?? m[2]).replace(/\s/g, ",");
    const c = aCentavos(crudo);
    if (c !== null && c > 0) vistos.add(c);
  }
  return [...vistos].sort((a, b) => b - a);
}

/** Elige el monto leído que más se parece al esperado (si lo hay), si no el mayor. */
export function elegirMonto(montos: Centavos[], esperado: Centavos | null): Centavos | null {
  if (montos.length === 0) return null;
  if (esperado === null) return montos[0];
  return [...montos].sort((a, b) => Math.abs(a - esperado) - Math.abs(b - esperado))[0];
}

/** Corre tesseract si está instalado en el servidor. Si no está o falla, devuelve texto vacío (se captura a mano). */
export function leerTexto(ruta: string): Promise<string> {
  return new Promise((resolver) => {
    execFile("tesseract", [ruta, "-", "-l", "spa+eng", "--psm", "6"], { timeout: 20_000 }, (error, salida) => {
      resolver(error ? "" : String(salida));
    });
  });
}
