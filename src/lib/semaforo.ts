/**
 * Semáforo del taller (Omar, 18 y 23 nov; valores provisionales en Configuración):
 *  - Cada proyecto contratado compromete horas de armado y de pintura según su tamaño
 *    (chico 11/7, mediano 30/20, grande 66/44).
 *  - El color es por área y mide la cola: horas comprometidas que faltan por hacer.
 *    Rojo ≥ 200 h, amarillo 100–199 h, verde < 100 h. Manda el área más cargada.
 *  - Trabajos chicos solo se aceptan en verde. Aviso si quedan menos de 2 proyectos en cola.
 *  - En el calendario cada proyecto reparte sus horas entre el inicio y la entrega:
 *    primero armado y luego pintura, en días de lunes a sábado.
 */
import type { DatabaseSync } from "node:sqlite";
import { parametro } from "./db/index.ts";
import { diaDeLaSemana, diasEntre, hoyEnTaller, sumarDias, type Fecha } from "./fechas.ts";

export type Color = "verde" | "amarillo" | "rojo";
export type Tamano = "chico" | "mediano" | "grande";

export interface Bloque {
  proyectoId: number;
  numero: number;
  cliente: string;
  mueble: string;
  tipo: Tamano;
  tipoSupuesto: boolean; // el proyecto no tenía tamaño: se tomó mediano
  atrasado: boolean; // ya pasó su entrega y sigue en el taller
  inicio: Fecha;
  entrega: Fecha;
  anticipo: Fecha | null;
  armado: number;
  pintura: number;
  /** Fecha en que termina el armado y empieza la pintura. */
  cambio: Fecha;
}

export interface Umbrales {
  rojo: number;
  amarillo: number;
}

export function colorDe(horas: number, u: Umbrales = { rojo: 200, amarillo: 100 }): Color {
  return horas >= u.rojo ? "rojo" : horas >= u.amarillo ? "amarillo" : "verde";
}

const peor = (a: Color, b: Color): Color => (a === "rojo" || b === "rojo" ? "rojo" : a === "amarillo" || b === "amarillo" ? "amarillo" : "verde");

export function horasPorTamano(db: DatabaseSync): Record<Tamano, [number, number]> {
  const leer = (k: string) => parametro(db, k).split(",").map(Number) as [number, number];
  return { chico: leer("horas_chico"), mediano: leer("horas_mediano"), grande: leer("horas_grande") };
}

/** Días de trabajo (lunes a sábado) entre dos fechas, incluyendo la primera y excluyendo la última. */
function diasHabiles(desde: Fecha, hasta: Fecha): Fecha[] {
  const dias: Fecha[] = [];
  for (let f = desde; f < hasta && dias.length < 400; f = sumarDias(f, 1)) if (diaDeLaSemana(f) !== "domingo") dias.push(f);
  return dias;
}

/** Proyectos que ocupan taller: con fecha de entrega y todavía sin terminar. */
export function bloquesEnCola(db: DatabaseSync, hoy: Fecha = hoyEnTaller()): Bloque[] {
  const horas = horasPorTamano(db);
  const filas = db.prepare(`
    SELECT p.id, p.numero, p.tipo, p.descripcion, p.fecha_anticipo, p.entrega_estimada, p.etapa, c.nombre AS cliente,
           (SELECT datos_json FROM documentos d WHERE d.proyecto_id = p.id AND d.tipo = 'contrato' AND d.es_final = 1 LIMIT 1) AS contrato
    FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id
    WHERE p.etapa IN ('apartado', 'contratado', 'en_produccion') AND p.entrega_estimada IS NOT NULL`).all() as Array<{
      id: number; numero: number; tipo: string | null; descripcion: string; fecha_anticipo: string | null; entrega_estimada: string;
      etapa: string; cliente: string | null; contrato: string | null;
    }>;
  return filas.map((f) => {
    const tipo = (["chico", "mediano", "grande"].includes(f.tipo ?? "") ? f.tipo : "mediano") as Tamano;
    let [armado, pintura] = horas[tipo];
    // Atrasado: ya pasó la entrega y sigue en taller. Se supone el armado hecho y la pintura en esta semana.
    if (f.entrega_estimada < hoy) {
      armado = 0;
      const fin = sumarDias(hoy, 6);
      return {
        proyectoId: f.id, numero: f.numero, cliente: f.cliente ?? "", mueble: f.descripcion, tipo, tipoSupuesto: tipo !== f.tipo, atrasado: true,
        inicio: hoy, entrega: fin, anticipo: f.fecha_anticipo, armado, pintura, cambio: hoy,
      };
    }
    const limite = f.contrato ? (JSON.parse(f.contrato).fechaLimiteAnticipo as string) : null;
    let inicio = f.fecha_anticipo ?? limite ?? hoy;
    if (inicio >= f.entrega_estimada) inicio = sumarDias(f.entrega_estimada, -7);
    const dias = diasHabiles(inicio, f.entrega_estimada);
    const corte = Math.max(1, Math.round((dias.length * armado) / (armado + pintura)));
    return {
      proyectoId: f.id, numero: f.numero, cliente: f.cliente ?? "", mueble: f.descripcion, tipo, tipoSupuesto: tipo !== f.tipo, atrasado: false,
      inicio, entrega: f.entrega_estimada, anticipo: f.fecha_anticipo, armado, pintura,
      cambio: dias[Math.min(corte, dias.length - 1)] ?? f.entrega_estimada,
    };
  });
}

/** Horas que un bloque pone en cada día hábil, por área. */
function reparto(b: Bloque): Array<{ fecha: Fecha; armado: number; pintura: number }> {
  const diasA = diasHabiles(b.inicio, b.cambio);
  const diasP = diasHabiles(b.cambio, b.entrega);
  return [
    ...diasA.map((fecha) => ({ fecha, armado: b.armado / Math.max(1, diasA.length), pintura: 0 })),
    ...diasP.map((fecha) => ({ fecha, armado: 0, pintura: b.pintura / Math.max(1, diasP.length) })),
  ];
}

/** Horas pendientes desde una fecha en adelante (la "cola"), por área. */
export function colaDesde(bloques: Bloque[], desde: Fecha) {
  let armado = 0;
  let pintura = 0;
  for (const b of bloques) for (const d of reparto(b)) if (d.fecha >= desde) { armado += d.armado; pintura += d.pintura; }
  return { armado: Math.round(armado), pintura: Math.round(pintura) };
}

export interface Semaforo {
  armado: number;
  pintura: number;
  colorArmado: Color;
  colorPintura: Color;
  color: Color;
  proyectos: number;
  aceptaChicos: boolean;
  avisoPocaCola: boolean;
}

export function semaforoEn(bloques: Bloque[], fecha: Fecha, u?: Umbrales): Semaforo {
  const cola = colaDesde(bloques, fecha);
  const colorArmado = colorDe(cola.armado, u);
  const colorPintura = colorDe(cola.pintura, u);
  const proyectos = bloques.filter((b) => b.entrega > fecha).length;
  const color = peor(colorArmado, colorPintura);
  return { ...cola, colorArmado, colorPintura, color, proyectos, aceptaChicos: color === "verde", avisoPocaCola: proyectos < 2 };
}

export function lunesDe(f: Fecha): Fecha {
  const orden = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
  return sumarDias(f, -orden.indexOf(diaDeLaSemana(f)));
}

export interface Semana {
  inicio: Fecha; // lunes
  fin: Fecha; // sábado
  armado: number; // horas de trabajo en esa semana
  pintura: number;
  capacidad: number;
  semaforo: Semaforo; // cola desde ese lunes
  bloques: Array<Bloque & { armadoSemana: number; pinturaSemana: number }>;
}

export function semanas(bloques: Bloque[], desde: Fecha, cuantas: number, capacidad: number, u?: Umbrales): Semana[] {
  const lista: Semana[] = [];
  for (let i = 0; i < cuantas; i++) {
    const inicio = sumarDias(lunesDe(desde), i * 7);
    const fin = sumarDias(inicio, 5);
    const enSemana = bloques.map((b) => {
      const dias = reparto(b).filter((d) => d.fecha >= inicio && d.fecha <= fin);
      return { ...b, armadoSemana: Math.round(dias.reduce((s, d) => s + d.armado, 0) * 10) / 10, pinturaSemana: Math.round(dias.reduce((s, d) => s + d.pintura, 0) * 10) / 10 };
    }).filter((b) => b.armadoSemana + b.pinturaSemana > 0);
    lista.push({
      inicio, fin, capacidad,
      armado: Math.round(enSemana.reduce((s, b) => s + b.armadoSemana, 0)),
      pintura: Math.round(enSemana.reduce((s, b) => s + b.pinturaSemana, 0)),
      semaforo: semaforoEn(bloques, inicio, u),
      bloques: enSemana,
    });
  }
  return lista;
}

/** Primer lunes en que el semáforo permite arrancar un trabajo de ese tamaño. */
export function proximoInicio(bloques: Bloque[], desde: Fecha, tamano: Tamano, u?: Umbrales): Fecha {
  for (let i = 0; i < 52; i++) {
    const lunes = sumarDias(lunesDe(desde), i * 7);
    const s = semaforoEn(bloques, lunes, u);
    if (tamano === "chico" ? s.color === "verde" : s.color !== "rojo") return i === 0 ? desde : lunes;
  }
  return sumarDias(desde, 365);
}

export function nombreCorto(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return partes.length > 1 ? `${partes[0]} ${partes[1][0]}.` : partes[0] ?? "";
}

export { diasEntre };
