/**
 * Motor de cotización. Todo en centavos; cada paso redondea como Excel (mitad hacia arriba).
 *
 *   Subtotal = M·(1 + consumibles + administrativos) + diseño + visitas + instalación + mano de obra
 *   Total    = (Subtotal − descuento)·(1 + IVA) + maniobras y envío
 *
 * El envío va después del IVA (así lo cobra Pacific).
 */
import { porcentaje, redondearMitadArriba, type Centavos } from "../dinero.ts";

export interface LineaMaterial {
  descripcion: string;
  cantidad: number; // puede ser fracción: 2.5 hojas
  precioUnitario: Centavos;
  /** Lo que la hoja original decía que costaba la línea, para detectar diferencias. */
  importeCapturado?: Centavos | null;
}

export interface EntradaCotizacion {
  materiales: LineaMaterial[];
  consumiblesPct: number;
  administrativosPct: number;
  diseno?: Centavos;
  visitas?: Centavos;
  instalacion?: Centavos;
  manoDeObra?: Centavos;
  descuento?: Centavos;
  ivaPct: number;
  envio?: Centavos;
}

export interface ResultadoCotizacion {
  lineas: Array<LineaMaterial & { importe: Centavos }>;
  materiales: Centavos;
  consumibles: Centavos;
  administrativos: Centavos;
  extras: Centavos;
  subtotal: Centavos;
  descuento: Centavos;
  baseIva: Centavos;
  iva: Centavos;
  envio: Centavos;
  total: Centavos;
  avisos: string[];
}

export function importeLinea(l: LineaMaterial): Centavos {
  return redondearMitadArriba(l.cantidad * l.precioUnitario);
}

export function calcularCotizacion(e: EntradaCotizacion): ResultadoCotizacion {
  const avisos: string[] = [];
  const lineas = e.materiales.map((l, i) => {
    const importe = importeLinea(l);
    if (l.importeCapturado != null && l.importeCapturado !== importe)
      avisos.push(
        `Línea ${i + 1} (${l.descripcion || "sin descripción"}): cantidad × precio da ${importe / 100}, la hoja decía ${l.importeCapturado / 100}`,
      );
    if (l.cantidad <= 0) avisos.push(`Línea ${i + 1}: cantidad en cero o negativa`);
    return { ...l, importe };
  });
  const materiales = lineas.reduce((s, l) => s + l.importe, 0);
  const consumibles = porcentaje(materiales, e.consumiblesPct);
  const administrativos = porcentaje(materiales, e.administrativosPct);
  const extras = (e.diseno ?? 0) + (e.visitas ?? 0) + (e.instalacion ?? 0) + (e.manoDeObra ?? 0);
  const subtotal = materiales + consumibles + administrativos + extras;
  const descuento = e.descuento ?? 0;
  if (descuento > subtotal) avisos.push("El descuento es mayor que el subtotal");
  const baseIva = subtotal - descuento;
  const iva = porcentaje(baseIva, e.ivaPct);
  const envio = e.envio ?? 0;
  const total = baseIva + iva + envio;
  return { lineas, materiales, consumibles, administrativos, extras, subtotal, descuento, baseIva, iva, envio, total, avisos };
}

/** Lámina "Inversión del proyecto" de la propuesta: precio por pieza × cantidad, por partida. */
export interface PartidaInversion {
  nombre: string;
  cantidad: number;
  precioUnitario: Centavos;
}

export function calcularInversion(partidas: PartidaInversion[], ivaPct: number, envio: Centavos = 0) {
  const renglones = partidas.map((p) => ({ ...p, importe: redondearMitadArriba(p.cantidad * p.precioUnitario) }));
  const subtotal = renglones.reduce((s, r) => s + r.importe, 0);
  const iva = porcentaje(subtotal, ivaPct);
  return { renglones, subtotal, iva, envio, total: subtotal + iva + envio };
}

/** Compara lo que dice una cotización vieja contra lo que el motor calcula. */
export interface CifrasDeclaradas {
  subtotal?: Centavos | null;
  iva?: Centavos | null;
  total?: Centavos | null;
}

export function verificarCotizacion(e: EntradaCotizacion, declarado: CifrasDeclaradas) {
  const r = calcularCotizacion(e);
  const diferencias: Array<{ campo: keyof CifrasDeclaradas; declarado: Centavos; calculado: Centavos }> = [];
  for (const campo of ["subtotal", "iva", "total"] as const) {
    const d = declarado[campo];
    if (d != null && Math.abs(d - r[campo]) > 1) diferencias.push({ campo, declarado: d, calculado: r[campo] });
  }
  return { resultado: r, diferencias, cuadra: diferencias.length === 0 && r.avisos.length === 0 };
}
