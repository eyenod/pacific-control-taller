/**
 * Lectura de las hojas de cotización históricas (formato PlantillaCOT): varias variantes lado a lado,
 * cada una con columnas CANT · U.D · DESCRIPCION · PRECIO DE UNIDAD · TOTAL.
 * Sirve para comprobar que el motor reproduce al centavo lo que Excel calculaba, y para señalar
 * las hojas o renglones que no cuadran (el sistema no corrige el histórico, solo avisa).
 */
import { aCentavos, redondearMitadArriba, type Centavos } from "../dinero.ts";
import { verificarCotizacion, type EntradaCotizacion } from "../cotizacion/motor.ts";
import { valorCelda } from "./maestro.ts";

export interface VarianteHistorica {
  hoja: string;
  titulo: string;
  entrada: EntradaCotizacion;
  declarado: { subtotal: Centavos | null; iva: Centavos | null; total: Centavos | null };
  descuentoPct: number;
}

const txt = (v: unknown) => String(valorCelda(v) ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const num = (v: unknown): number | null => {
  const x = valorCelda(v);
  if (typeof x === "number") return x;
  if (typeof x === "string" && x.trim() !== "" && !Number.isNaN(Number(x.replace(/[$,\s]/g, "")))) return Number(x.replace(/[$,\s]/g, ""));
  return null;
};
const centavos = (v: unknown): Centavos | null => {
  const n = num(v);
  return n === null ? null : redondearMitadArriba(n * 100);
};

/** Una hoja = filas como arreglos (columna 0 = A). */
export function leerHojaCotizacion(filas: unknown[][], hoja: string): VarianteHistorica[] {
  const variantes: VarianteHistorica[] = [];
  const esCant = (c: unknown) => /^cant\.?$/.test(txt(c));
  const encabezado = filas.findIndex((f) => f?.some(esCant));
  if (encabezado < 0) return variantes;
  const inicios = filas[encabezado].map((c, j) => (esCant(c) ? j : -1)).filter((j) => j >= 0);
  for (const c0 of inicios) {
    const [cCant, , cDesc, cPrecio, cTotal] = [c0, c0 + 1, c0 + 2, c0 + 3, c0 + 4];
    const fila = (re: RegExp) => filas.findIndex((f, i) => i > encabezado && re.test(txt(f?.[cDesc])));
    const iMat = fila(/^total (de )?materiales/);
    const iCons = fila(/^con(su|us)mibles/);
    const iAdm = fila(/^gastos administrativos/);
    const iSub = fila(/^subtotal/);
    const iDesc = fila(/^descuento/);
    const iIva = fila(/^i\.?v\.?a/);
    const iEnvio = fila(/^(manipulacion|maniobras).*envio/);
    const iTotal = fila(/^total a pagar/);
    if (iMat < 0 || iSub < 0 || iTotal < 0) continue;

    const materiales = [];
    for (let i = encabezado + 1; i < iMat; i++) {
      const f = filas[i] ?? [];
      const cant = num(f[cCant]);
      const precio = centavos(f[cPrecio]);
      if (cant === null || precio === null) continue;
      materiales.push({ descripcion: String(valorCelda(f[cDesc]) ?? "").trim(), cantidad: cant, precioUnitario: precio, importeCapturado: centavos(f[cTotal]) });
    }
    // Servicios entre administrativos y subtotal: instalación, visitas, herrería… y mano de obra (precio en la columna D).
    let extras = 0;
    let manoDeObra = 0;
    for (let i = Math.max(iAdm, iCons, iMat) + 1; i < iSub; i++) {
      const f = filas[i] ?? [];
      if (/mano de obra/.test(txt(f[cDesc])) || /mano de obra/.test(txt(f[cCant]))) { manoDeObra += centavos(f[cTotal]) ?? centavos(f[cPrecio]) ?? 0; continue; }
      const total = centavos(f[cTotal]);
      if (total !== null) extras += total;
    }
    const descuentoPct = iDesc >= 0 ? (num(filas[iDesc]?.[cPrecio]) ?? 0) : 0;
    const consumiblesPct = iCons >= 0 ? (num(filas[iCons]?.[cPrecio]) ?? 0) * 100 : 0;
    const administrativosPct = iAdm >= 0 ? (num(filas[iAdm]?.[cPrecio]) ?? 0) * 100 : 0;
    const ivaPct = iIva >= 0 ? (num(filas[iIva]?.[cPrecio]) ?? 0) * 100 : 0;
    const titulo = String(valorCelda(filas.slice(0, encabezado).reverse().find((f) => valorCelda(f?.[c0]))?.[c0]) ?? "").trim();
    const entrada: EntradaCotizacion = {
      materiales, consumiblesPct, administrativosPct, ivaPct, instalacion: extras, manoDeObra,
      envio: iEnvio >= 0 ? (centavos(filas[iEnvio]?.[cTotal]) ?? 0) : 0,
    };
    variantes.push({
      hoja, titulo, entrada, descuentoPct,
      declarado: { subtotal: centavos(filas[iSub]?.[cTotal]), iva: iIva >= 0 ? centavos(filas[iIva]?.[cTotal]) : null, total: centavos(filas[iTotal]?.[cTotal]) },
    });
  }
  return variantes;
}

export interface ResultadoVerificacion {
  hoja: string;
  titulo: string;
  cuadraSubtotal: boolean;
  cuadraTotal: boolean;
  lineasQueNoCuadran: number;
  diferencias: string[];
  ivaPct: number;
}

/** Compara cada variante contra el motor. El descuento histórico es porcentaje del subtotal. */
export function verificarVariante(v: VarianteHistorica): ResultadoVerificacion {
  const base = verificarCotizacion(v.entrada, {});
  const descuento = redondearMitadArriba(base.resultado.subtotal * v.descuentoPct);
  const r = verificarCotizacion({ ...v.entrada, descuento }, v.declarado);
  const lineas = r.resultado.avisos.filter((a) => a.startsWith("Línea")).length;
  return {
    hoja: v.hoja, titulo: v.titulo, ivaPct: v.entrada.ivaPct,
    cuadraSubtotal: !r.diferencias.some((d) => d.campo === "subtotal"),
    cuadraTotal: !r.diferencias.some((d) => d.campo === "total"),
    lineasQueNoCuadran: lineas,
    diferencias: r.diferencias.map((d) => `${d.campo}: hoja ${(d.declarado / 100).toFixed(2)}, cálculo ${(d.calculado / 100).toFixed(2)}`),
  };
}

export { aCentavos };
