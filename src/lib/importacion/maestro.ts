/**
 * Lectura del "resumen maestro" del taller (una hoja por año).
 * Trabaja con filas ya leídas (arreglos de celdas) para poder probarse sin Excel.
 * Nunca corrige en silencio: todo lo raro queda como aviso para que Leska lo revise.
 */
import { leerFolioLegado, type FolioLegado } from "../folios.ts";
import { porcentaje, type Centavos } from "../dinero.ts";
import { compararFechas, type Fecha } from "../fechas.ts";
import { leerFecha, leerMonto, mismoCliente, normalizarNombre } from "./texto.ts";

export type Etapa =
  | "cotizado" | "en_produccion" | "terminado" | "entregado" | "pausado" | "cancelado";

export interface ProyectoImportado {
  hoja: string;
  fila: number;
  folio: FolioLegado;
  cliente: string;
  descripcion: string;
  etapa: Etapa;
  fechaCotizacion: Fecha | null;
  fechaAnticipo: Fecha | null;
  entregaEstimada: Fecha | null;
  entregaReal: Fecha | null;
  total: Centavos | null;
  anticipo: Centavos | null;
  comision: Centavos | null;
  notas: string;
  /** Color de relleno del renglón (el "semáforo" a mano), p. ej. "FF00FF00". */
  color: string | null;
}

export interface AvisoImportacion {
  hoja: string;
  fila: number | null;
  folioOriginal: string | null;
  numero: number | null;
  tipo: string;
  detalle: string;
}

export interface ResultadoHoja {
  proyectos: ProyectoImportado[];
  avisos: AvisoImportacion[];
  filasLeidas: number;
  filasOmitidas: number;
}

type Campo =
  | "folio" | "cliente" | "fechaCotizacion" | "descripcion" | "fechaAnticipo" | "total"
  | "anticipo" | "entregaEstimada" | "entregaReal" | "comision" | "semaforo";

/** Encabezados conocidos (2025 y 2026 usan nombres y órdenes distintos). */
const ENCABEZADOS: Array<[RegExp, Campo]> = [
  [/contrato/, "folio"],
  [/^nombre|cliente/, "cliente"],
  [/fecha de (cotizacion|solicitud)/, "fechaCotizacion"],
  [/descripcion/, "descripcion"],
  [/fecha de anticipo/, "fechaAnticipo"],
  [/total/, "total"],
  [/cant\w*\.? de anticipo|^anticipo/, "anticipo"],
  [/entrega estimada|^fecha de entrega$/, "entregaEstimada"],
  [/entrega final/, "entregaReal"],
  [/comis/, "comision"],
  [/semaforo/, "semaforo"],
];

function textoCelda(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && v !== null) {
    const o = v as { text?: unknown; result?: unknown; richText?: Array<{ text: string }> };
    if (o.richText) return o.richText.map((r) => r.text).join("").trim();
    if (o.result !== undefined) return textoCelda(o.result);
    if (o.text !== undefined) return String(o.text).trim();
    return "";
  }
  return String(v).trim();
}

/** Valor "simple" de una celda de exceljs (fórmulas → resultado, texto enriquecido → texto). */
export function valorCelda(v: unknown): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { result?: unknown; richText?: unknown; text?: unknown };
    if (o.result !== undefined) return valorCelda(o.result);
    if (o.richText || o.text !== undefined) return textoCelda(v);
    // Fórmula sin valor guardado o error de Excel: no hay dato.
    return null;
  }
  return v;
}

function sinAcentos(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const RE_MES = /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/;

function encontrarEncabezado(filas: unknown[][]): { fila: number; columnas: Map<Campo, number>; notas: number[] } | null {
  for (let i = 0; i < Math.min(filas.length, 15); i++) {
    const celdas = filas[i].map((c) => sinAcentos(textoCelda(c)));
    if (!celdas.some((c) => /contrato/.test(c)) || !celdas.some((c) => /nombre|cliente/.test(c))) continue;
    const columnas = new Map<Campo, number>();
    celdas.forEach((c, j) => {
      if (!c) return;
      const hallado = ENCABEZADOS.find(([re, campo]) => re.test(c) && !columnas.has(campo));
      if (hallado) columnas.set(hallado[1], j);
    });
    // Columnas sin nombre después de la última conocida: estado o notas escritas a mano.
    const ultima = Math.max(...columnas.values());
    const anchoMax = Math.max(...filas.slice(i, i + 200).map((f) => f.length));
    const notas: number[] = [];
    for (let j = 0; j < anchoMax; j++) {
      if (![...columnas.values()].includes(j) && (j > ultima || !celdas[j])) notas.push(j);
    }
    return { fila: i, columnas, notas };
  }
  return null;
}

function etapaDesdeTexto(texto: string): Etapa | null {
  const t = sinAcentos(texto);
  if (/cancel/.test(t)) return "cancelado";
  if (/pausa|detenid|en espera/.test(t)) return "pausado";
  if (/entregad|instalad/.test(t)) return "entregado";
  if (/terminad/.test(t)) return "terminado";
  if (/proceso|produccion|fabrica/.test(t)) return "en_produccion";
  return null;
}

/**
 * Significado del color del renglón ("semáforo" a mano). Null = sin significado: decide la fecha.
 * - 2025: leyenda escrita en la propia hoja (columna SEMAFORO).
 * - 2026 en adelante: lo que dijo Omar el 23 nov: rojo cancelado, verde finalizado, amarillo en proceso;
 *   sin color = recién solicitado. Los demás tonos no tienen significado ("poco atendemos esos colores").
 */
const LEYENDA_2025: Record<string, Etapa | null> = {
  FFEA9999: "entregado", // FINALIZADO
  FF00FF00: "en_produccion", // EN PROCESO
  FFD9D9D9: "cancelado", // ABORTADO
  FFFFFF00: null, // PENDIENTE → decide la fecha
};
const LEYENDA_OMAR: Record<string, Etapa | null> = {
  FFFF0000: "cancelado",
  FF00FF00: "entregado",
  FFFFFF00: "en_produccion",
};

export function leyendaColores(anio: number): Record<string, Etapa | null> {
  return anio <= 2025 ? LEYENDA_2025 : LEYENDA_OMAR;
}

export function leerHojaMaestro(
  filas: unknown[][],
  hoja: string,
  anio: number,
  colores: Array<string | null> = [],
): ResultadoHoja {
  const avisos: AvisoImportacion[] = [];
  const proyectos: ProyectoImportado[] = [];
  const enc = encontrarEncabezado(filas);
  if (!enc) {
    avisos.push({ hoja, fila: null, folioOriginal: null, numero: null, tipo: "hoja", detalle: "No se encontró el encabezado (# CONTRATO / NOMBRE)." });
    return { proyectos, avisos, filasLeidas: 0, filasOmitidas: filas.length };
  }
  const col = (f: unknown[], campo: Campo): unknown => {
    const j = enc.columnas.get(campo);
    return j === undefined ? undefined : valorCelda(f[j]);
  };
  const avisar = (fila: number, folio: FolioLegado | null, tipo: string, detalle: string) =>
    avisos.push({ hoja, fila, folioOriginal: folio?.textoOriginal ?? null, numero: folio?.proyecto ?? null, tipo, detalle });

  // Números de proyecto por fila, para corregir folios de 3 dígitos con sus vecinos.
  const numerosCrudos = filas.map((f) => {
    const m = /^(\d{4})/.exec(textoCelda(col(f, "folio")));
    return m ? Number(m[1]) : null;
  });
  const vecino = (i: number, paso: number): number | null => {
    for (let k = i + paso; k > enc.fila && k < filas.length; k += paso) if (numerosCrudos[k] !== null) return numerosCrudos[k];
    return null;
  };

  let filasLeidas = 0;
  let filasOmitidas = 0;
  const vistos = new Map<number, ProyectoImportado>();
  const sinLeyenda = new Map<string, number>();

  for (let i = enc.fila + 1; i < filas.length; i++) {
    const f = filas[i];
    const numeroFila = i + 1; // como lo ve Leska en Excel
    const llenas = f.map(textoCelda).filter(Boolean);
    if (llenas.length === 0) continue;
    filasLeidas++;

    const textoFolio = textoCelda(col(f, "folio"));
    const cliente = textoCelda(col(f, "cliente"));
    const descripcion = textoCelda(col(f, "descripcion"));

    // Separador de mes: "NOVIEMBRE", "Octubre 2026".
    if ((llenas.length === 1 && RE_MES.test(sinAcentos(llenas[0]))) || RE_MES.test(sinAcentos(textoFolio))) {
      filasOmitidas++;
      continue;
    }

    // Fila de continuación (celdas combinadas o descripción en dos renglones).
    if (!textoFolio && !cliente) {
      const anterior = proyectos.at(-1);
      if (anterior && descripcion) {
        anterior.descripcion = `${anterior.descripcion} ${descripcion}`.trim();
        avisar(numeroFila, anterior.folio, "continuacion", "Renglón sin folio unido al proyecto de arriba.");
      } else {
        avisar(numeroFila, null, "sin_folio", `Renglón sin folio ni cliente: "${llenas.join(" | ").slice(0, 80)}"`);
      }
      filasOmitidas++;
      continue;
    }

    const folio = leerFolioLegado(textoFolio, { descripcion, anterior: vecino(i, -1), siguiente: vecino(i, 1) });
    if (!folio) {
      avisar(numeroFila, null, "sin_folio", `Proyecto de "${cliente}" sin número de contrato; no se importó.`);
      filasOmitidas++;
      continue;
    }
    if (!Number.isFinite(folio.proyecto)) {
      avisos.push({ hoja, fila: numeroFila, folioOriginal: folio.textoOriginal, numero: null, tipo: "folio_ilegible",
        detalle: `Folio "${folio.textoOriginal}" no se pudo leer; el renglón no se importó.` });
      filasOmitidas++;
      continue;
    }
    for (const a of folio.avisos) avisar(numeroFila, folio, "folio", a);

    // Folio apartado sin datos.
    if (llenas.length === 1) {
      avisar(numeroFila, folio, "folio_vacio", "Folio sin cliente ni datos (reservado o sin usar).");
      filasOmitidas++;
      continue;
    }
    if (!cliente) avisar(numeroFila, folio, "sin_cliente", "Proyecto sin nombre de cliente.");

    const fecha = (campo: Campo, nombre: string): Fecha | null => {
      const v = col(f, campo);
      if (v === undefined || v === null || v === "") return null;
      const r = leerFecha(v, anio);
      for (const a of r.avisos) avisar(numeroFila, folio, "fecha", `${nombre}: ${a}`);
      return r.fecha;
    };
    const monto = (campo: Campo, nombre: string): Centavos | null => {
      const r = leerMonto(col(f, campo));
      if (r.aviso) avisar(numeroFila, folio, "monto", `${nombre}: ${r.aviso}`);
      return r.centavos;
    };

    // La columna de comisiones también se usa para apuntes ("LIQUIDADO", "Se empezó 5 de junio").
    const comisionLeida = leerMonto(col(f, "comision"));
    const notas = [...enc.notas.map((j) => textoCelda(f[j])), comisionLeida.aviso ? comisionLeida.texto : ""]
      .filter(Boolean)
      .join(" · ");
    const semaforo = textoCelda(col(f, "semaforo"));
    const p: ProyectoImportado = {
      hoja,
      fila: numeroFila,
      folio,
      cliente,
      descripcion,
      etapa: "cotizado",
      fechaCotizacion: fecha("fechaCotizacion", "Fecha de cotización"),
      fechaAnticipo: fecha("fechaAnticipo", "Fecha de anticipo"),
      entregaEstimada: fecha("entregaEstimada", "Entrega estimada"),
      entregaReal: fecha("entregaReal", "Entrega final"),
      total: monto("total", "Total"),
      anticipo: monto("anticipo", "Anticipo"),
      comision: comisionLeida.centavos,
      notas: [notas, semaforo].filter(Boolean).join(" · "),
      color: colores[i] ?? null,
    };

    const leyenda = leyendaColores(anio);
    const porColor = p.color ? leyenda[p.color] ?? null : null;
    if (p.color && !(p.color in leyenda) && p.color !== "FFFFFFFF") sinLeyenda.set(p.color, (sinLeyenda.get(p.color) ?? 0) + 1);
    p.etapa =
      etapaDesdeTexto(p.notas) ??
      porColor ??
      (p.entregaReal ? "entregado" : p.fechaAnticipo || p.anticipo ? "en_produccion" : "cotizado");

    // Revisiones de consistencia.
    if (p.total !== null && p.anticipo !== null && p.anticipo > p.total)
      avisar(numeroFila, folio, "anticipo_mayor", "El anticipo es mayor que el total.");
    if (p.total !== null && p.comision !== null) {
      const esperada = porcentaje(p.total, 3);
      if (Math.abs(esperada - p.comision) > 100)
        avisar(numeroFila, folio, "comision", "La comisión no es el 3 % del total.");
    }
    if (p.fechaAnticipo && p.entregaEstimada && compararFechas(p.entregaEstimada, p.fechaAnticipo) < 0)
      avisar(numeroFila, folio, "fechas", "La entrega estimada es anterior al anticipo.");

    const previo = vistos.get(folio.proyecto);
    if (previo) {
      const mismo = mismoCliente(previo.cliente, cliente);
      avisar(
        numeroFila,
        folio,
        "folio_repetido",
        mismo
          ? `Folio repetido (fila ${previo.fila}), mismo cliente: puede ser otra partida o una versión.`
          : `Folio repetido (fila ${previo.fila}) con otro cliente: revisar cuál es el correcto.`,
      );
    } else {
      vistos.set(folio.proyecto, p);
    }
    proyectos.push(p);
  }

  for (const [color, n] of sinLeyenda)
    avisos.push({ hoja, fila: null, folioOriginal: null, numero: null, tipo: "color_sin_leyenda",
      detalle: `${n} ${n === 1 ? "renglón pintado" : "renglones pintados"} de #${color.slice(2)}, un color sin significado: el estado sale de las fechas.` });

  return { proyectos, avisos, filasLeidas, filasOmitidas };
}

/** Agrupa nombres de cliente que son la misma persona escrita igual (sin acentos ni mayúsculas). */
export function claveCliente(nombre: string): string {
  return normalizarNombre(nombre);
}
