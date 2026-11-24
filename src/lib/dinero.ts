/**
 * Dinero en centavos enteros. Nunca se suman pesos con decimales:
 * así el sistema cuadra al centavo igual que las hojas del taller.
 */

export type Centavos = number;

/** Convierte pesos (número o texto como "$71,877.50") a centavos. Devuelve null si no es un monto. */
export function aCentavos(valor: number | string | null | undefined): Centavos | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return null;
    return Math.round(valor * 100);
  }
  const limpio = valor.replace(/\s/g, "").replace(/MXN/gi, "").replace(/[$,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  return Math.round(Number(limpio) * 100);
}

/** Porcentaje de un monto, redondeado al centavo (mitad hacia arriba), como lo muestra Excel. */
export function porcentaje(monto: Centavos, pct: number): Centavos {
  // Se trabaja en milésimas de centavo para evitar errores de coma flotante.
  const exacto = (monto * Math.round(pct * 1000)) / 100000;
  return redondearMitadArriba(exacto);
}

export function redondearMitadArriba(x: number): number {
  const signo = x < 0 ? -1 : 1;
  return signo * Math.floor(Math.abs(x) + 0.5 + 1e-9);
}

/** "$71,877.50" */
export function formatoPesos(c: Centavos): string {
  const signo = c < 0 ? "-" : "";
  const abs = Math.abs(c);
  const pesos = Math.floor(abs / 100);
  const cent = String(abs % 100).padStart(2, "0");
  return `${signo}$${pesos.toLocaleString("en-US")}.${cent}`;
}

/** Porcentaje que representa una parte de un total, con un decimal: 44,000 de 71,877.50 → 61.2 */
export function porcentajeDe(parte: Centavos, total: Centavos): number {
  if (total === 0) return 0;
  return Math.round((parte / total) * 1000) / 10;
}

/**
 * Reparte un total en partes por porcentaje. La última parte absorbe el redondeo,
 * así la suma siempre es exactamente el total (lo que falló en el contrato 1166).
 */
export function repartir(total: Centavos, porcentajes: number[]): Centavos[] {
  const sumaPct = porcentajes.reduce((a, b) => a + b, 0);
  if (Math.abs(sumaPct - 100) > 1e-9) {
    throw new Error(`Los porcentajes suman ${sumaPct}, deben sumar 100`);
  }
  const partes = porcentajes.slice(0, -1).map((p) => porcentaje(total, p));
  const resto = total - partes.reduce((a, b) => a + b, 0);
  return [...partes, resto];
}
