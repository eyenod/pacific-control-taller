/**
 * Folios de Pacific.
 *
 * El taller usa el número de proyecto como llave ("148 cot", "148 con"), pero hoy el
 * decimal significa tres cosas: partida (1106.2 = clóset), versión (1148.F = final) y,
 * a veces, fase ("1167-FASE 1"). Aquí se guardan por separado y el texto se arma solo:
 *
 *   proyecto           1148
 *   partida 2          1148-2          (guion: nunca se confunde con versión)
 *   fase 1             1167 Fase 1
 *   versión de doc.    1148.2 cot      1148.F con   (punto: como ya lo usa Omar)
 *   recibo             01148-01        (como los recibos actuales)
 */

export type TipoDocumento = "cotizacion" | "contrato" | "recibo";
export type Version = number | "F";

export interface Folio {
  proyecto: number;
  /** 1 = partida principal; 2, 3… = otras partidas del mismo proyecto. */
  partida: number;
  fase: number | null;
}

const ABREVIATURA: Record<TipoDocumento, string> = {
  cotizacion: "cot",
  contrato: "con",
  recibo: "rec",
};

export function textoFolio(f: Folio): string {
  let t = String(f.proyecto);
  if (f.partida > 1) t += `-${f.partida}`;
  if (f.fase !== null) t += ` Fase ${f.fase}`;
  return t;
}

/** "1148.F con", "1106-2.2 cot". Sin versión: "1148 cot". */
export function textoDocumento(f: Folio, tipo: TipoDocumento, version: Version | null): string {
  const base = f.partida > 1 ? `${f.proyecto}-${f.partida}` : String(f.proyecto);
  const v = version === null ? "" : `.${version}`;
  const fase = f.fase !== null ? ` Fase ${f.fase}` : "";
  return `${base}${v} ${ABREVIATURA[tipo]}${fase}`;
}

/** "01148-01": proyecto a 5 dígitos y número de pago a 2, como los recibos actuales. */
export function textoRecibo(proyecto: number, numeroPago: number): string {
  return `${String(proyecto).padStart(5, "0")}-${String(numeroPago).padStart(2, "0")}`;
}

export function siguienteFolio(usados: Iterable<number>): number {
  let max = 0;
  for (const n of usados) if (n > max) max = n;
  return max + 1;
}

// ---------------------------------------------------------------------------
// Lectura de folios escritos a mano en el histórico
// ---------------------------------------------------------------------------

export interface FolioLegado {
  textoOriginal: string;
  proyecto: number;
  partidas: number[];
  version: Version | null;
  fase: number | null;
  /** Folio corregido cuando el original venía con un dígito de menos (113 → 1113). */
  corregidoDe: number | null;
  avisos: string[];
}

export interface ContextoFolio {
  descripcion?: string;
  /** Números de proyecto vecinos en la hoja, para corregir folios de 3 dígitos. */
  anterior?: number | null;
  siguiente?: number | null;
}

const RE_VERSION_EN_TEXTO = /\b(?:v\.?\s?(\d+)|versi[oó]n\s?(\d+))\b/i;

export function leerFolioLegado(entrada: unknown, ctx: ContextoFolio = {}): FolioLegado | null {
  if (entrada === null || entrada === undefined) return null;
  const textoOriginal = String(entrada).trim();
  if (textoOriginal === "") return null;

  const avisos: string[] = [];
  let t = textoOriginal.toUpperCase().replace(/\s+/g, " ");

  // Fase: "1167-FASE 1"
  let fase: number | null = null;
  const mFase = /[-\s]*FASE\s*(\d+)/.exec(t);
  if (mFase) {
    fase = Number(mFase[1]);
    t = t.replace(mFase[0], "").trim();
  }

  // Rango de partidas: "1083-1083.3", "1084 - 1084.2", "1103/1103.2", "1106-1106.4"
  const mRango = /^(\d{3,4})\s*[-/]\s*(\d{3,4})\.(\d+)$/.exec(t);
  // Partida con diagonal: "1165/2"
  const mDiagonal = /^(\d{3,4})\s*\/\s*(\d{1,2})$/.exec(t);
  // Simple con decimal o F: "1148.F", "1047.2", "1084"
  const mSimple = /^(\d{3,4})(?:\.(F|\d+))?$/.exec(t);

  let proyecto: number;
  let partidas: number[] = [1];
  let version: Version | null = null;

  if (mRango) {
    proyecto = Number(mRango[1]);
    if (Number(mRango[2]) !== proyecto) {
      avisos.push(`El rango ${textoOriginal} mezcla dos números de proyecto`);
    }
    const hasta = Number(mRango[3]);
    partidas = Array.from({ length: hasta }, (_, i) => i + 1);
  } else if (mDiagonal) {
    proyecto = Number(mDiagonal[1]);
    partidas = [Number(mDiagonal[2])];
    avisos.push(`Separador "/" no estándar en ${textoOriginal}; se leyó como partida ${mDiagonal[2]}`);
  } else if (mSimple) {
    proyecto = Number(mSimple[1]);
    const sufijo = mSimple[2];
    if (sufijo === "F") {
      version = "F";
    } else if (sufijo !== undefined) {
      const n = Number(sufijo);
      const vTexto = ctx.descripcion ? RE_VERSION_EN_TEXTO.exec(ctx.descripcion) : null;
      if (vTexto) {
        version = n;
        avisos.push(`El decimal .${n} se leyó como versión porque la descripción dice "${vTexto[0]}"`);
      } else {
        partidas = [n];
      }
    }
  } else {
    return {
      textoOriginal,
      proyecto: NaN,
      partidas: [],
      version: null,
      fase,
      corregidoDe: null,
      avisos: [`Formato de folio no reconocido: "${textoOriginal}"`],
    };
  }

  // Folios con un dígito de menos: 113, 114, 117.2
  let corregidoDe: number | null = null;
  if (proyecto < 1000) {
    const candidato = 1000 + proyecto;
    const cerca =
      (ctx.anterior != null && Math.abs(candidato - ctx.anterior) <= 3) ||
      (ctx.siguiente != null && Math.abs(candidato - ctx.siguiente) <= 3);
    if (cerca) {
      avisos.push(`Folio de 3 dígitos: ${textoOriginal} se corrigió a ${candidato} por los folios vecinos`);
      corregidoDe = proyecto;
      proyecto = candidato;
    } else {
      avisos.push(`Folio de 3 dígitos sin vecinos que confirmen la corrección: ${textoOriginal}`);
    }
  }

  return { textoOriginal, proyecto, partidas, version, fase, corregidoDe, avisos };
}
