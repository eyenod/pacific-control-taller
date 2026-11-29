"use client";

import { useMemo, useState } from "react";
import { calcularCotizacion, importeLinea } from "@/lib/cotizacion/motor";
import { aCentavos, formatoPesos } from "@/lib/dinero";
import type { DatosCotizacion } from "@/lib/cotizacion/documentos";
import { letraOpcion, resultadosPorOpcion } from "@/lib/cotizacion/opciones";

interface Renglon { descripcion: string; cantidad: string; precio: string }
interface Grupo { nombre: string; renglones: Renglon[]; manoDeObra: string }

const pesos = (c: number | undefined) => (c ? (c / 100).toFixed(2).replace(/\.00$/, "") : "");
const PLAZOS = ["2 a 3 semanas", "4 a 5 semanas", "6 a 8 semanas", "8 a 10 semanas"];

function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: React.ReactNode; ayuda?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-veta">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-veta">{ayuda}</span>}
    </label>
  );
}

const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base tabular-nums";

export function EditorCotizacion({
  inicial, guardar, puedeEditarPorcentajes, precios = [],
}: {
  /** Lista de precios de Omar: al elegir un material se pone su precio. */
  precios?: Array<{ etiqueta: string; precio: number }>;
  inicial: DatosCotizacion;
  guardar: (formulario: FormData) => void;
  puedeEditarPorcentajes: boolean;
}) {
  const aRenglones = (m: DatosCotizacion["materiales"]) =>
    m.map((x) => ({ descripcion: x.descripcion, cantidad: String(x.cantidad), precio: pesos(x.precioUnitario) }));
  const [grupos, setGrupos] = useState<Grupo[]>(() => [
    { nombre: inicial.nombreOpcion ?? "", renglones: aRenglones(inicial.materiales), manoDeObra: "" },
    ...(inicial.opciones ?? []).map((o) => ({ nombre: o.nombre, renglones: aRenglones(o.materiales), manoDeObra: o.manoDeObra !== undefined ? pesos(o.manoDeObra) : "" })),
  ]);
  const [activa, setActiva] = useState(0);
  const [variosMuebles, setVariosMuebles] = useState(Boolean(inicial.variosMuebles));
  const renglones = grupos[activa].renglones;
  const setRenglones = (fn: (rs: Renglon[]) => Renglon[]) =>
    setGrupos((gs) => gs.map((g, i) => (i === activa ? { ...g, renglones: fn(g.renglones) } : g)));
  const deRenglones = (rs: Renglon[]) => rs.map((r) => ({
    descripcion: r.descripcion.trim(),
    cantidad: Number(r.cantidad.replace(",", ".")) || 0,
    precioUnitario: aCentavos(r.precio) ?? 0,
  }));
  const [extras, setExtras] = useState({
    manoDeObra: pesos(inicial.manoDeObra), instalacion: pesos(inicial.instalacion), visitas: pesos(inicial.visitas),
    diseno: pesos(inicial.diseno), descuento: pesos(inicial.descuento), envio: pesos(inicial.envio),
  });
  const [pct, setPct] = useState({ consumibles: String(inicial.consumiblesPct), administrativos: String(inicial.administrativosPct) });
  const [plazo, setPlazo] = useState(inicial.plazo);
  const [notas, setNotas] = useState(inicial.notas);

  const datos: DatosCotizacion = useMemo(() => ({
    ...inicial,
    materiales: deRenglones(grupos[0].renglones),
    nombreOpcion: grupos.length > 1 ? grupos[0].nombre.trim() || undefined : undefined,
    opciones: grupos.slice(1).map((g, i) => ({
      nombre: g.nombre.trim() || `Opción ${letraOpcion(i + 1)}`,
      materiales: deRenglones(g.renglones),
      ...(g.manoDeObra.trim() ? { manoDeObra: aCentavos(g.manoDeObra) ?? 0 } : {}),
    })),
    opcionElegida: (inicial.opciones?.length ?? 0) === grupos.length - 1 ? inicial.opcionElegida ?? null : null,
    variosMuebles,
    consumiblesPct: Number(pct.consumibles) || 0,
    administrativosPct: Number(pct.administrativos) || 0,
    manoDeObra: aCentavos(extras.manoDeObra) ?? 0,
    instalacion: aCentavos(extras.instalacion) ?? 0,
    visitas: aCentavos(extras.visitas) ?? 0,
    diseno: aCentavos(extras.diseno) ?? 0,
    descuento: aCentavos(extras.descuento) ?? 0,
    envio: aCentavos(extras.envio) ?? 0,
    plazo,
    notas,
  }), [inicial, grupos, extras, pct, plazo, notas, variosMuebles]);

  const capturados = (m: DatosCotizacion["materiales"]) => m.filter((x) => x.descripcion || x.precioUnitario);
  const porOpcion = resultadosPorOpcion(datos, capturados);
  const r = porOpcion[activa] ?? calcularCotizacion({ ...datos, materiales: capturados(datos.materiales) });
  const lineasActivas = activa === 0 ? datos.materiales : datos.opciones![activa - 1].materiales;
  const cambiar = (i: number, campo: keyof Renglon, valor: string) =>
    setRenglones((rs) => rs.map((x, j) => {
      if (j !== i) return x;
      const nuevo = { ...x, [campo]: valor };
      if (campo === "descripcion") {
        const p = precios.find((q) => q.etiqueta === valor);
        if (p) nuevo.precio = pesos(p.precio);
      }
      return nuevo;
    }));

  return (
    <form action={guardar} className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <input type="hidden" name="datos" value={JSON.stringify(datos)} />
      <div className="space-y-6">
        <section className="rounded-xl border border-linea bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-medium">Materiales</h2>
            {grupos.length > 1 && grupos.map((g, i) => (
              <button type="button" key={i} onClick={() => setActiva(i)}
                className={`rounded-full border px-3 py-1 text-sm ${activa === i ? "border-tinta bg-tinta text-white" : "border-linea"}`}>
                {g.nombre.trim() || `Opción ${letraOpcion(i)}`}
              </button>
            ))}
            <button type="button" className="rounded-full border border-dashed border-linea px-3 py-1 text-sm hover:border-tinta"
              onClick={() => { setGrupos((gs) => [...gs, { nombre: "", renglones: gs[activa].renglones.map((x) => ({ ...x })), manoDeObra: "" }]); setActiva(grupos.length); }}>
              + Opción con otro material
            </button>
          </div>
          {grupos.length > 1 && (
            <div className="mb-3 grid gap-2 rounded-lg bg-papel p-3 sm:grid-cols-2">
              <Campo etiqueta="Nombre de esta opción">
                <input className={caja} placeholder={`Opción ${letraOpcion(activa)} (ej. "En parota")`} value={grupos[activa].nombre}
                  onChange={(e) => setGrupos((gs) => gs.map((g, i) => (i === activa ? { ...g, nombre: e.target.value } : g)))} />
              </Campo>
              {activa > 0 ? (
                <Campo etiqueta="Mano de obra de esta opción" ayuda="Vacío = la misma que la opción A.">
                  <input className={caja} inputMode="decimal" value={grupos[activa].manoDeObra}
                    onChange={(e) => setGrupos((gs) => gs.map((g, i) => (i === activa ? { ...g, manoDeObra: e.target.value } : g)))} />
                </Campo>
              ) : <p className="self-end pb-2 text-xs text-veta">Las opciones copian estos materiales; cambia lo que sea distinto.</p>}
              {activa > 0 && (
                <button type="button" className="text-left text-sm text-veta underline sm:col-span-2"
                  onClick={() => { setGrupos((gs) => gs.filter((_, i) => i !== activa)); setActiva(0); }}>Quitar esta opción</button>
              )}
            </div>
          )}
          <datalist id="lista-precios">{precios.map((p) => <option key={p.etiqueta} value={p.etiqueta}>{formatoPesos(p.precio)}</option>)}</datalist>
          <div className="space-y-3">
            {renglones.map((x, i) => {
              const importe = importeLinea(lineasActivas[i]);
              return (
                <div key={i} className="grid grid-cols-[1fr_5rem_7rem_2rem] items-end gap-2 border-b border-linea pb-3 last:border-0">
                  <Campo etiqueta={i === 0 ? "Descripción" : ""}>
                    <input className={caja} list="lista-precios" value={x.descripcion} placeholder={precios.length ? "Escribe para buscar en la lista" : "Triplay de parota 18 mm"}
                      onChange={(e) => cambiar(i, "descripcion", e.target.value)} />
                  </Campo>
                  <Campo etiqueta={i === 0 ? "Cant." : ""}>
                    <input className={caja} inputMode="decimal" value={x.cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} />
                  </Campo>
                  <Campo etiqueta={i === 0 ? "Precio c/u" : ""}>
                    <input className={caja} inputMode="decimal" value={x.precio} placeholder="0" onChange={(e) => cambiar(i, "precio", e.target.value)} />
                  </Campo>
                  <button type="button" aria-label={`Quitar material ${i + 1}`} disabled={renglones.length === 1}
                    onClick={() => setRenglones((rs) => rs.filter((_, j) => j !== i))}
                    className="h-11 rounded-md text-veta hover:bg-red-50 hover:text-pacific disabled:opacity-30">×</button>
                  {importe ? <p className="col-span-4 -mt-1 text-right text-xs text-veta tabular-nums">{formatoPesos(importe)}</p> : null}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => setRenglones((rs) => [...rs, { descripcion: "", cantidad: "1", precio: "" }])}
            className="mt-3 rounded-md border border-dashed border-linea px-4 py-2 text-sm hover:border-tinta">
            + Agregar material
          </button>
        </section>

        <section className="grid gap-4 rounded-xl border border-linea bg-white p-4 sm:grid-cols-2">
          <h2 className="font-medium sm:col-span-2">Mano de obra y servicios</h2>
          {([
            ["manoDeObra", "Mano de obra"], ["instalacion", "Instalación"], ["visitas", "Visitas a tiendas"],
            ["diseno", "Diseño"], ["descuento", "Descuento (antes de IVA)"], ["envio", "Maniobras y envío (después de IVA)"],
          ] as const).map(([k, etiqueta]) => (
            <Campo key={k} etiqueta={etiqueta}>
              <input className={caja} inputMode="decimal" placeholder="0" value={extras[k]}
                onChange={(e) => setExtras((x) => ({ ...x, [k]: e.target.value }))} />
            </Campo>
          ))}
        </section>

        <section className="grid gap-4 rounded-xl border border-linea bg-white p-4 sm:grid-cols-2">
          <h2 className="font-medium sm:col-span-2">Condiciones</h2>
          <label className="flex items-start gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-pacific" checked={variosMuebles} onChange={(e) => setVariosMuebles(e.target.checked)} />
            <span><span className="font-medium">Son varios muebles (proyecto)</span>
              <span className="block text-veta">Si pasa de $60,000 se manda como proyecto, con la inversión total y la presentación. Un solo mueble siempre va con desglose.</span></span>
          </label>
          <Campo etiqueta="Plazo de fabricación">
            <div className="flex flex-wrap gap-2">
              {PLAZOS.map((p) => (
                <button type="button" key={p} onClick={() => setPlazo(p)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${plazo === p ? "border-tinta bg-tinta text-white" : "border-linea"}`}>{p}</button>
              ))}
            </div>
          </Campo>
          <Campo etiqueta="Vigencia">
            <p className="py-2">{inicial.vigenciaDias} días</p>
          </Campo>
          <Campo etiqueta="Consumibles %" ayuda={puedeEditarPorcentajes ? undefined : "Solo Omar lo cambia."}>
            <input className={caja} inputMode="decimal" value={pct.consumibles} disabled={!puedeEditarPorcentajes}
              onChange={(e) => setPct((x) => ({ ...x, consumibles: e.target.value }))} />
          </Campo>
          <Campo etiqueta="Administrativos %" ayuda={puedeEditarPorcentajes ? undefined : "Solo Omar lo cambia."}>
            <input className={caja} inputMode="decimal" value={pct.administrativos} disabled={!puedeEditarPorcentajes}
              onChange={(e) => setPct((x) => ({ ...x, administrativos: e.target.value }))} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo etiqueta="Notas para el cliente">
              <textarea className={`${caja} min-h-20`} value={notas} onChange={(e) => setNotas(e.target.value)} />
            </Campo>
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border border-linea bg-white p-4">
          <dl className="space-y-1.5 text-sm tabular-nums">
            {[
              ["Materiales", r.materiales], [`Consumibles ${datos.consumiblesPct} %`, r.consumibles],
              [`Administrativos ${datos.administrativosPct} %`, r.administrativos], ["Mano de obra y servicios", r.extras],
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between"><dt className="text-veta">{k}</dt><dd>{formatoPesos(v as number)}</dd></div>
            ))}
            <div className="flex justify-between border-t border-linea pt-1.5 font-medium"><dt>Subtotal</dt><dd>{formatoPesos(r.subtotal)}</dd></div>
            {r.descuento > 0 && <div className="flex justify-between"><dt className="text-veta">Descuento</dt><dd>−{formatoPesos(r.descuento)}</dd></div>}
            <div className="flex justify-between"><dt className="text-veta">IVA {datos.ivaPct} %</dt><dd>{formatoPesos(r.iva)}</dd></div>
            {r.envio > 0 && <div className="flex justify-between"><dt className="text-veta">Maniobras y envío</dt><dd>{formatoPesos(r.envio)}</dd></div>}
          </dl>
          {porOpcion.length > 1 && (
            <ul className="mt-3 space-y-1 border-t border-linea pt-3 text-sm tabular-nums">
              {porOpcion.map((o, i) => (
                <li key={i} className={`flex justify-between ${i === activa ? "font-semibold" : "text-veta"}`}>
                  <span>{grupos[i].nombre.trim() || `Opción ${letraOpcion(i)}`}</span><span>{formatoPesos(o.total)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 flex items-baseline justify-between border-t border-linea pt-3">
            <span className="text-sm text-veta">Total</span>
            <span className="text-2xl font-semibold tabular-nums">{formatoPesos(r.total)}</span>
          </p>
          <button className="mt-4 w-full rounded-md border border-tinta py-2.5 font-medium hover:bg-tinta hover:text-white">
            Guardar borrador
          </button>
        </div>
      </aside>
    </form>
  );
}
