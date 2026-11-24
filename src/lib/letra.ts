/**
 * Montos en letra, con el estilo de los contratos de Pacific:
 * "setenta y un mil ochocientos setenta y siete pesos 50/100 moneda nacional".
 * El monto en letra siempre se genera del número; nunca se escribe a mano.
 */
import type { Centavos } from "./dinero.ts";

const UNIDADES = [
  "", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
  "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete",
  "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés",
  "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve",
];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = [
  "", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos",
  "seiscientos", "setecientos", "ochocientos", "novecientos",
];

/** 0–999 en letra. `apocope` convierte "uno" final en "un" (un mil, veintiún mil, un peso). */
function hastaMil(n: number, apocope: boolean): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c > 0) partes.push(CENTENAS[c]);
  if (resto > 0) {
    let texto: string;
    if (resto < 30) {
      texto = UNIDADES[resto];
    } else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      texto = u === 0 ? DECENAS[d] : `${DECENAS[d]} y ${UNIDADES[u]}`;
    }
    if (apocope) {
      if (texto.endsWith("veintiuno")) texto = texto.replace(/veintiuno$/, "veintiún");
      else if (texto.endsWith("uno")) texto = texto.replace(/uno$/, "un");
    }
    partes.push(texto);
  }
  return partes.join(" ");
}

/** Entero en letra (hasta 999,999,999). */
export function enteroALetras(n: number, apocopeFinal = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) {
    throw new Error(`Monto fuera de rango para escribir en letra: ${n}`);
  }
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones > 0) {
    partes.push(millones === 1 ? "un millón" : `${hastaMil(millones, true)} millones`);
  }
  if (miles > 0) {
    partes.push(miles === 1 ? "mil" : `${hastaMil(miles, true)} mil`);
  }
  if (resto > 0) partes.push(hastaMil(resto, apocopeFinal));
  return partes.join(" ");
}

/** "treinta y nueve mil ochocientos treinta y seis pesos 78/100 moneda nacional" */
export function montoEnLetra(c: Centavos): string {
  if (c < 0) throw new Error("No se escribe en letra un monto negativo");
  const pesos = Math.floor(c / 100);
  const cent = String(c % 100).padStart(2, "0");
  const texto = enteroALetras(pesos, true);
  const exactoMillones = pesos >= 1_000_000 && pesos % 1_000_000 === 0;
  const moneda = pesos === 1 ? "peso" : exactoMillones ? "de pesos" : "pesos";
  return `${texto} ${moneda} ${cent}/100 moneda nacional`;
}
