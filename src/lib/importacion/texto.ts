/**
 * Lectura de fechas y montos escritos a mano en las hojas del taller
 * ("13/Abril?2026", "Sabado 30 de Mayo, 2026", "9-Sep", "ENVIADO 2 DE NOV").
 */
import { crearFecha, type Fecha } from "../fechas.ts";
import { aCentavos, type Centavos } from "../dinero.ts";

const MES: Record<string, number> = {
  ene: 1, enero: 1,
  feb: 2, febrero: 2,
  mar: 3, marzo: 3,
  abr: 4, abril: 4,
  may: 5, mayo: 5,
  jun: 6, junio: 6,
  jul: 7, julio: 7,
  ago: 8, agost: 8, agosto: 8,
  sep: 9, sept: 9, septiembre: 9, setiembre: 9,
  oct: 10, octubre: 10,
  nov: 11, noviembre: 11,
  dic: 12, diciembre: 12,
};

export interface FechaLeida {
  fecha: Fecha | null;
  texto: string;
  avisos: string[];
}

function valida(anio: number, mes: number, dia: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  return f.getUTCMonth() === mes - 1;
}

function quitarAcentos(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * @param anioPorDefecto año de la hoja, para fechas sin año ("9-Sep").
 */
export function leerFecha(valor: unknown, anioPorDefecto: number): FechaLeida {
  const avisos: string[] = [];
  if (valor === null || valor === undefined || valor === "") return { fecha: null, texto: "", avisos };

  if (valor instanceof Date) {
    const f = crearFecha(valor.getUTCFullYear(), valor.getUTCMonth() + 1, valor.getUTCDate());
    return conRango(f, f, avisos);
  }

  const texto = String(valor).trim();
  const t = quitarAcentos(texto.toLowerCase()).replace(/[?]/g, "/").replace(/\s+/g, " ");

  if (/\d+\s*-\s*\d+\s+de\s+[a-z]+/.test(t)) {
    avisos.push(`Rango de fechas "${texto}"; se tomó el último día`);
  }

  // Día y mes con nombre: "30 de mayo, 2026", "25/enero/2026", "9-sep", "1-oct-2026", "15 junio 2026"
  const reNombre = /(\d{1,2})(?:\s*-\s*\d{1,2})?\s*(?:de\s+|[\/\-]\s*|\s+)([a-z]+)\.?(?:\s*(?:de\s+|del\s+|,\s*|[\/\-]\s*|\s+)(\d{4}))?/;
  const m1 = reNombre.exec(t);
  if (m1) {
    // En "22-25 de diciembre" se toma el último día del rango.
    const rango = /(\d{1,2})\s*-\s*(\d{1,2})\s+de/.exec(t);
    const dia = rango ? Number(rango[2]) : Number(m1[1]);
    const mes = MES[m1[2]] ?? MES[m1[2].slice(0, 3)];
    if (mes) {
      const anio = m1[3] ? Number(m1[3]) : anioPorDefecto;
      if (!m1[3]) avisos.push(`Fecha sin año "${texto}"; se asumió ${anioPorDefecto}`);
      if (valida(anio, mes, dia)) return conRango(crearFecha(anio, mes, dia), texto, avisos);
    }
  }

  // Numérica: "01-08-2025", "6/19/2025", "2/7/2025", "10/23"
  const m2 = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/.exec(t);
  if (m2) {
    let a = Number(m2[1]);
    let b = Number(m2[2]);
    let anio = m2[3] ? Number(m2[3]) : anioPorDefecto;
    if (anio < 100) anio += 2000;
    let dia = a;
    let mes = b;
    if (b > 12 && a <= 12) {
      dia = b;
      mes = a;
      avisos.push(`"${texto}" se leyó como mes/día`);
    }
    if (!m2[3]) avisos.push(`Fecha sin año "${texto}"; se asumió ${anioPorDefecto}`);
    if (valida(anio, mes, dia)) return conRango(crearFecha(anio, mes, dia), texto, avisos);
  }

  avisos.push(`No se pudo leer la fecha "${texto}"`);
  return { fecha: null, texto, avisos };
}

function conRango(f: Fecha, texto: Fecha | string, avisos: string[]): FechaLeida {
  const anio = Number(f.slice(0, 4));
  if (anio < 2023 || anio > 2028) avisos.push(`Año fuera de rango en "${texto}" (${anio})`);
  return { fecha: f, texto: String(texto), avisos };
}

export interface MontoLeido {
  centavos: Centavos | null;
  texto: string;
  aviso: string | null;
}

export function leerMonto(valor: unknown): MontoLeido {
  if (valor === null || valor === undefined || valor === "") return { centavos: null, texto: "", aviso: null };
  if (typeof valor === "number") return { centavos: aCentavos(valor), texto: String(valor), aviso: null };
  const texto = String(valor).trim();
  const c = aCentavos(texto);
  if (c !== null) return { centavos: c, texto, aviso: null };
  const corto = texto.length > 60 ? `${texto.slice(0, 60)}…` : texto;
  return { centavos: null, texto, aviso: `Texto en una celda de monto: "${corto}"` };
}

/** Normaliza un nombre para comparar clientes: "Sea Wood " = "sea wood". */
export function normalizarNombre(s: string): string {
  return quitarAcentos(s.toLowerCase()).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** "Yave" y "Yave Aguilar" son el mismo cliente; "Rocio" y "Omar Avalos" no. */
export function mismoCliente(a: string, b: string): boolean {
  const x = normalizarNombre(a);
  const y = normalizarNombre(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const px = x.split(" ")[0];
  const py = y.split(" ")[0];
  return px.length >= 3 && px === py;
}
