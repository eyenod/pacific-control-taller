"use client";

import { useMemo, useState } from "react";
import {
  calcularPagos, entregaCalculada, entregaComprometida, FORMAS_PAGO, porcentajesDe, PORCENTAJE_APARTADO, TIPOS_ENTREGA, totalContrato,
  type DatosContrato, type Esquema, type FormaPago, type PartidaContrato, type Proveedor, type TipoEntrega,
} from "@/lib/contratos/redaccion";
import { revisar, bloqueos } from "@/lib/contratos/revision";
import { formatoPesos, porcentaje } from "@/lib/dinero";
import { fechaLarga, sumarDias } from "@/lib/fechas";

const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base";
const chip = (activo: boolean) => `rounded-full border px-3 py-2 text-sm ${activo ? "border-tinta bg-tinta text-white" : "border-linea bg-white hover:border-tinta"}`;

function Interruptor({ activo, onChange, etiqueta, ayuda }: { activo: boolean; onChange: (v: boolean) => void; etiqueta: string; ayuda?: string }) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={() => onChange(!activo)} className="flex w-full items-start gap-3 text-left">
      <span className={`mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full p-0.5 transition ${activo ? "bg-pacific" : "bg-stone-300"}`}>
        <span className={`h-5 w-5 rounded-full bg-white shadow transition ${activo ? "translate-x-5" : ""}`} />
      </span>
      <span><span className="block font-medium">{etiqueta}</span>{ayuda && <span className="block text-sm text-veta">{ayuda}</span>}</span>
    </button>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-linea bg-white p-4">
      <h3 className="font-medium">{titulo}</h3>
      {children}
    </section>
  );
}

export function EditorContrato({
  inicial, disponibles, cliente, domicilioInicial, proveedor, aprobadas, esOmar, guardar, accion,
}: {
  /** Botón principal además de guardar: "Guardar y mandar a Omar" o "Guardar, aprobar y firmar". */
  accion: { etiqueta: string; valor: "mandar" | "aprobar" } | null;
  inicial: DatosContrato;
  disponibles: PartidaContrato[];
  cliente: string;
  domicilioInicial: string;
  proveedor: Proveedor;
  aprobadas: { tresPagos: boolean; apartado: boolean };
  esOmar: boolean;
  guardar: (f: FormData) => void;
}) {
  const [paso, setPaso] = useState(1);
  const [d, setD] = useState<DatosContrato>(inicial);
  const [domicilio, setDomicilio] = useState(domicilioInicial);
  const [cambiarEntrega, setCambiarEntrega] = useState(Boolean(inicial.entregaManual));
  const set = <K extends keyof DatosContrato>(k: K, v: DatosContrato[K]) => setD((x) => ({ ...x, [k]: v }));

  const incluida = (folio: string) => d.partidas.some((p) => p.folioCotizacion === folio);
  const alternar = (p: PartidaContrato) =>
    set("partidas", incluida(p.folioCotizacion) ? d.partidas.filter((x) => x.folioCotizacion !== p.folioCotizacion) : [...d.partidas, p]);

  const total = totalContrato(d);
  const pcts = porcentajesDe(d);
  const sumaOk = pcts.reduce((s, x) => s + x, 0) === 100 && pcts.every((x) => x > 0);
  const pagos = useMemo(() => (sumaOk && total > 0 ? calcularPagos(d) : []), [d, sumaOk, total]);
  const rev = revisar(d, { nombre: cliente, domicilio }, proveedor, aprobadas);
  const faltan = bloqueos(rev);
  const semanas = d.plazo.semanas + d.plazo.dias / 7;

  const pasos = ["Qué incluye", "Pagos y fechas", "Revisar"];
  return (
    <form action={guardar}>
      <input type="hidden" name="datos" value={JSON.stringify(d)} />
      <input type="hidden" name="domicilio" value={domicilio} />

      <ol className="mb-5 grid grid-cols-3 gap-2 text-sm">
        {pasos.map((t, i) => (
          <li key={t}>
            <button type="button" onClick={() => setPaso(i + 1)}
              className={`w-full rounded-lg border px-2 py-2.5 ${paso === i + 1 ? "border-tinta bg-tinta text-white" : "border-linea bg-white"}`}>
              <span className="mr-1 tabular-nums opacity-70">{i + 1}</span> {t}
            </button>
          </li>
        ))}
      </ol>

      {paso === 1 && (
        <div className="space-y-4">
          <Seccion titulo="Cliente">
            <p className="font-medium">{cliente}</p>
            <label className="block text-sm"><span className="mb-1 block text-veta">Domicilio (se guarda en la ficha del cliente)</span>
              <input className={caja} value={domicilio} onChange={(e) => setDomicilio(e.target.value)} placeholder="Calle, número, colonia, ciudad" /></label>
          </Seccion>
          <Seccion titulo="Qué entra al contrato">
            {disponibles.map((p) => {
              const sel = d.partidas.find((x) => x.folioCotizacion === p.folioCotizacion);
              return (
                <div key={p.folioCotizacion} className="rounded-lg border border-linea p-3">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-pacific" checked={Boolean(sel)} onChange={() => alternar(p)} />
                    <span className="flex-1">
                      <span className="block font-medium">{p.titulo}</span>
                      <span className="text-sm text-veta">{p.folioCotizacion} · {formatoPesos(p.total)}</span>
                    </span>
                  </label>
                  {sel && (
                    <label className="mt-2 block text-sm"><span className="mb-1 block text-veta">Descripción en el contrato</span>
                      <textarea className={`${caja} min-h-20`} value={sel.descripcion}
                        onChange={(e) => set("partidas", d.partidas.map((x) => (x.folioCotizacion === p.folioCotizacion ? { ...x, descripcion: e.target.value } : x)))} />
                    </label>
                  )}
                </div>
              );
            })}
            <p className="flex justify-between border-t border-linea pt-3"><span className="text-veta">Total del contrato</span><span className="text-lg font-semibold tabular-nums">{formatoPesos(total)}</span></p>
          </Seccion>
          <Seccion titulo="Entrega">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(TIPOS_ENTREGA) as TipoEntrega[]).map((k) => (
                <button type="button" key={k} className={chip(d.entrega === k)} onClick={() => set("entrega", k)}>{TIPOS_ENTREGA[k]}</button>
              ))}
            </div>
            <Interruptor activo={d.materialCliente} onChange={(v) => set("materialCliente", v)} etiqueta="El cliente pone material" ayuda="Agrega la leyenda de que ese material no tiene garantía." />
            <label className="block text-sm"><span className="mb-1 block text-veta">Fase</span>
              <select className={caja} value={d.fase ?? ""} onChange={(e) => set("fase", e.target.value ? Number(e.target.value) : null)}>
                <option value="">Sin fases</option><option value="1">Fase 1</option><option value="2">Fase 2</option><option value="3">Fase 3</option>
              </select></label>
          </Seccion>
          <button type="button" onClick={() => setPaso(2)} className="w-full rounded-md bg-tinta py-3 font-medium text-white">Siguiente: pagos y fechas</button>
        </div>
      )}

      {paso === 2 && (
        <div className="space-y-4">
          <Seccion titulo="Esquema de pago">
            <div className="flex flex-wrap gap-2">
              {(["60/40", "50/30/20", "personalizado"] as Esquema[]).map((e) => (
                <button type="button" key={e} className={chip(d.esquema === e)}
                  onClick={() => setD((x) => ({ ...x, esquema: e, porcentajes: e === "personalizado" ? porcentajesDe(x) : x.porcentajes }))}>
                  {e === "personalizado" ? "Personalizado" : e}
                </button>
              ))}
            </div>
            {semanas >= 6 && d.esquema === "60/40" && (
              <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">Son {semanas} semanas: se sugiere 50/30/20. Omar decide.</p>
            )}
            {d.esquema === "personalizado" && (
              <div className="space-y-2">
                {d.porcentajes.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-24 text-sm text-veta">{i === 0 ? "Anticipo" : i === d.porcentajes.length - 1 ? "Liquidación" : `Pago ${i + 1}`}</span>
                    <input className={`${caja} w-24`} inputMode="numeric" value={p}
                      onChange={(e) => set("porcentajes", d.porcentajes.map((x, j) => (j === i ? Number(e.target.value.replace(/\D/g, "")) || 0 : x)))} />
                    <span>%</span>
                    {d.porcentajes.length > 2 && (
                      <button type="button" className="text-veta" aria-label="Quitar pago" onClick={() => set("porcentajes", d.porcentajes.filter((_, j) => j !== i))}>×</button>
                    )}
                  </div>
                ))}
                <div className="flex items-center gap-3">
                  {d.porcentajes.length < 4 && <button type="button" className="text-sm underline" onClick={() => set("porcentajes", [...d.porcentajes, 0])}>+ Agregar pago</button>}
                  <span className={`text-sm ${sumaOk ? "text-emerald-700" : "text-pacific"}`}>Suman {pcts.reduce((s, x) => s + x, 0)} %</span>
                </div>
              </div>
            )}
            <Interruptor activo={d.apartado} onChange={(v) => set("apartado", v)} etiqueta={`Apartado de fecha (${PORCENTAJE_APARTADO} %)`}
              ayuda={`Reserva la fecha con ${formatoPesos(porcentaje(total, PORCENTAJE_APARTADO))}. Cuenta dentro del anticipo.`} />
          </Seccion>

          <Seccion titulo="Forma de pago">
            <select className={caja} value={d.formaPago} onChange={(e) => set("formaPago", e.target.value as FormaPago)}>
              {(Object.keys(FORMAS_PAGO) as FormaPago[]).map((k) => <option key={k} value={k}>{FORMAS_PAGO[k]}</option>)}
            </select>
          </Seccion>

          <Seccion titulo="Plazo de fabricación">
            <div className="flex flex-wrap gap-2">
              {[2, 3, 5, 6, 8].map((s) => (
                <button type="button" key={s} className={chip(d.plazo.semanas === s && d.plazo.dias === 0)} onClick={() => set("plazo", { semanas: s, dias: 0 })}>{s} semanas</button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <select className={`${caja} w-24`} value={d.plazo.semanas} onChange={(e) => set("plazo", { ...d.plazo, semanas: Number(e.target.value) })}>
                {Array.from({ length: 17 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </select> semanas y
              <select className={`${caja} w-20`} value={d.plazo.dias} onChange={(e) => set("plazo", { ...d.plazo, dias: Number(e.target.value) })}>
                {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </select> días
            </div>
          </Seccion>

          <Seccion titulo="Fechas">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1 block text-veta">Firma</span>
                <input type="date" className={caja} value={d.fechaFirma} onChange={(e) => set("fechaFirma", e.target.value)} /></label>
              <label className="block text-sm"><span className="mb-1 block text-veta">Fecha límite del anticipo</span>
                <input type="date" className={caja} value={d.fechaLimiteAnticipo} onChange={(e) => set("fechaLimiteAnticipo", e.target.value)} />
                <span className="mt-1 flex gap-2">
                  {[2, 3, 7].map((n) => <button type="button" key={n} className="text-xs underline" onClick={() => set("fechaLimiteAnticipo", sumarDias(d.fechaFirma, n))}>firma + {n} días</button>)}
                </span></label>
            </div>
            <div className="rounded-lg bg-papel p-3">
              <p className="text-sm text-veta">Entrega comprometida</p>
              <p className="text-lg font-semibold">{fechaLarga(entregaComprometida(d))}</p>
              {d.entregaManual && <p className="text-sm text-veta">Calculada: {fechaLarga(entregaCalculada(d))}</p>}
            </div>
            {esOmar ? (
              <div className="space-y-2">
                <Interruptor activo={cambiarEntrega} etiqueta="Cambiar la fecha de entrega" ayuda="Solo Omar. Pide un motivo."
                  onChange={(v) => { setCambiarEntrega(v); set("entregaManual", v ? { fecha: entregaCalculada(d), motivo: "" } : null); }} />
                {cambiarEntrega && d.entregaManual && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input type="date" className={caja} value={d.entregaManual.fecha} onChange={(e) => set("entregaManual", { ...d.entregaManual!, fecha: e.target.value })} />
                    <input className={caja} placeholder="Motivo" value={d.entregaManual.motivo} onChange={(e) => set("entregaManual", { ...d.entregaManual!, motivo: e.target.value })} />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-veta">La fecha de entrega sale sola. Solo Omar la puede mover.</p>
            )}
          </Seccion>
          <button type="button" onClick={() => setPaso(3)} className="w-full rounded-md bg-tinta py-3 font-medium text-white">Siguiente: revisar</button>
        </div>
      )}

      {paso === 3 && (
        <div className="space-y-4">
          <Seccion titulo="Pagos">
            {pagos.length === 0 ? <p className="text-sm text-pacific">Los porcentajes no suman 100 %.</p> : (
              <ul className="divide-y divide-linea">
                {pagos.map((p) => (
                  <li key={p.numero} className="flex items-baseline justify-between gap-3 py-2">
                    <span><span className="font-medium">{p.concepto}</span><span className="block text-xs text-veta">{p.cuando}</span></span>
                    <span className="shrink-0 tabular-nums">{formatoPesos(p.monto)}</span>
                  </li>
                ))}
                <li className="flex justify-between pt-2 font-semibold"><span>Total</span><span className="tabular-nums">{formatoPesos(total)}</span></li>
              </ul>
            )}
          </Seccion>
          <Seccion titulo="Revisión">
            <ul className="space-y-1.5 text-sm">
              {rev.map((r) => (
                <li key={r.texto} className="flex gap-2">
                  <span aria-hidden="true" className={r.ok ? "text-emerald-600" : r.bloquea ? "text-pacific" : "text-amber-600"}>{r.ok ? "●" : r.bloquea ? "●" : "○"}</span>
                  <span className={r.ok ? "" : r.bloquea ? "text-pacific-oscuro" : "text-amber-900"}>{r.texto}{!r.ok && !r.bloquea ? " (sugerencia)" : ""}</span>
                </li>
              ))}
            </ul>
            <p className={`text-sm ${faltan.length ? "text-pacific" : "text-emerald-700"}`}>
              {faltan.length ? `Faltan ${faltan.length} cosas antes de poder generarlo.` : "Todo en verde."}
            </p>
          </Seccion>
        </div>
      )}

      <div className="sticky bottom-0 mt-6 -mx-4 flex gap-2 border-t border-linea bg-papel/95 px-4 py-3 backdrop-blur">
        <button name="accion" value="guardar" className="flex-1 rounded-md border border-tinta bg-white py-3 font-medium hover:bg-tinta hover:text-white">Guardar</button>
        {accion && (
          <button name="accion" value={accion.valor} disabled={faltan.length > 0}
            title={faltan.length ? "Revisa lo que falta en el paso 3" : undefined}
            className="flex-[2] rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro disabled:cursor-not-allowed disabled:opacity-40">
            {accion.etiqueta}
          </button>
        )}
      </div>
      {accion && faltan.length > 0 && <p className="mt-2 text-center text-sm text-veta">Para {accion.valor === "aprobar" ? "aprobar" : "mandarlo a Omar"} falta: {faltan[0]}{faltan.length > 1 ? ` y ${faltan.length - 1} más` : ""}.</p>}
    </form>
  );
}
