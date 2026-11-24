/** Lista de revisión del contrato (pura: se usa igual en el servidor y en pantalla). */
import { compararFechas, diaDeLaSemana, diasEntre } from "../fechas.ts";
import { montoEnLetra } from "../letra.ts";
import { calcularPagos, entregaCalculada, porcentajesDe, totalContrato, type DatosContrato, type Persona, type Proveedor } from "./redaccion.ts";

export interface Revision {
  texto: string;
  ok: boolean;
  /** false = solo sugerencia, no impide generar. */
  bloquea: boolean;
}

export function revisar(d: DatosContrato, cliente: Persona, prov: Proveedor, aprobadas: { tresPagos: boolean; apartado: boolean }): Revision[] {
  const r: Revision[] = [];
  const add = (texto: string, ok: boolean, bloquea = true) => r.push({ texto, ok, bloquea });
  const total = totalContrato(d);
  const pcts = porcentajesDe(d);
  const pagos = pcts.reduce((s, x) => s + x, 0) === 100 && pcts.every((x) => x > 0) ? calcularPagos(d) : [];

  add("Nombre y domicilio del cliente", Boolean(cliente.nombre.trim() && cliente.domicilio.trim()));
  add("Datos de Pacific completos (representante, RFC y domicilio)", Boolean(prov.representante && prov.rfc && prov.domicilio));
  add("Al menos una partida de una cotización aprobada", d.partidas.length > 0 && total > 0);
  add(`Los porcentajes suman 100 % (${pcts.join(" + ") || "0"})`, pcts.length >= 2 && pcts.reduce((s, x) => s + x, 0) === 100 && pcts.every((x) => x > 0));
  add("Los pagos suman exactamente el total", pagos.length > 0 && pagos.reduce((s, p) => s + p.monto, 0) === total);
  add("Monto en letra igual al número", total > 0 && montoEnLetra(total).length > 0);
  add("Plazo mayor a cero", d.plazo.semanas * 7 + d.plazo.dias > 0);
  add("La fecha límite del anticipo no es antes de la firma", compararFechas(d.fechaLimiteAnticipo, d.fechaFirma) >= 0);
  add(
    d.entregaManual ? `Fecha de entrega cambiada por Omar: ${d.entregaManual.motivo || "sin motivo"}` : "Fecha de entrega = fecha límite + plazo",
    !d.entregaManual || Boolean(d.entregaManual.motivo.trim()),
  );
  if (pcts.length >= 3) add("Omar aprobó la redacción de la cláusula de tres pagos", aprobadas.tresPagos);
  const entrega = d.entregaManual?.fecha ?? entregaCalculada(d);
  add("La entrega no cae en domingo", diaDeLaSemana(entrega) !== "domingo", false);
  if (d.apartado) add("Omar aprobó la redacción de la cláusula de apartado", aprobadas.apartado);
  if (d.apartado) add("Con apartado, la fecha límite suele quedar a más de 5 días de la firma (los recordatorios empiezan 5 días antes)", diasEntre(d.fechaFirma, d.fechaLimiteAnticipo) > 5, false);
  const semanas = d.plazo.semanas + d.plazo.dias / 7;
  if (semanas >= 6 && pcts.length === 2) add("Proyecto de 6 semanas o más: se sugiere 50/30/20", false, false);
  return r;
}

export function bloqueos(rev: Revision[]): string[] {
  return rev.filter((x) => x.bloquea && !x.ok).map((x) => x.texto);
}
