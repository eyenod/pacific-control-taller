"use client";

import { useState } from "react";
import { aCentavos, formatoPesos } from "@/lib/dinero";
import { calcularInversion } from "@/lib/cotizacion/motor";
import type { DatosPropuesta, Lamina } from "@/lib/propuesta";

const totalesPropuesta = (d: DatosPropuesta) =>
  calcularInversion(d.laminas.map((l) => ({ nombre: l.nombre, cantidad: l.cantidad, precioUnitario: l.precioUnitario })), d.ivaPct, d.envio);

const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base";
const vacia: Lamina = { nombre: "", cantidad: 1, medidas: "", materiales: "", descripcion: "", imagen: null, precioUnitario: 0 };

export function EditorPropuesta({ inicial, guardar }: { inicial: DatosPropuesta; guardar: (f: FormData) => void }) {
  const [d, setD] = useState(inicial);
  const [precios, setPrecios] = useState(inicial.laminas.map((l) => (l.precioUnitario / 100).toFixed(2)));
  const [envio, setEnvio] = useState((inicial.envio / 100).toFixed(2));
  const [imagenEn, setImagenEn] = useState(0);
  const datos: DatosPropuesta = {
    ...d,
    envio: aCentavos(envio) ?? 0,
    laminas: d.laminas.map((l, i) => ({ ...l, precioUnitario: aCentavos(precios[i] ?? "") ?? 0 })),
  };
  const t = totalesPropuesta(datos);
  const cambiar = (i: number, k: keyof Lamina, v: string | number) => setD((x) => ({ ...x, laminas: x.laminas.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));

  return (
    <form action={guardar} className="space-y-4">
      <input type="hidden" name="datos" value={JSON.stringify(datos)} />
      <input type="hidden" name="indiceImagen" value={imagenEn} />
      <label className="block text-sm"><span className="mb-1 block text-veta">Título</span>
        <input className={caja} value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} /></label>

      {d.laminas.map((l, i) => (
        <section key={i} className="space-y-2 rounded-xl border border-linea bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Lámina {i + 1}</h3>
            {d.laminas.length > 1 && (
              <button type="button" className="text-sm text-veta underline" onClick={() => { setD({ ...d, laminas: d.laminas.filter((_, j) => j !== i) }); setPrecios(precios.filter((_, j) => j !== i)); }}>Quitar</button>
            )}
          </div>
          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <input className={caja} placeholder="Mueble" value={l.nombre} onChange={(e) => cambiar(i, "nombre", e.target.value)} />
            <input className={caja} inputMode="numeric" value={l.cantidad} onChange={(e) => cambiar(i, "cantidad", Number(e.target.value.replace(/\D/g, "")) || 0)} />
          </div>
          <input className={caja} placeholder="Medidas (ej. 200 × 60 × 75 cm)" value={l.medidas} onChange={(e) => cambiar(i, "medidas", e.target.value)} />
          <input className={caja} placeholder="Materiales y acabados" value={l.materiales} onChange={(e) => cambiar(i, "materiales", e.target.value)} />
          <textarea className={`${caja} min-h-16`} placeholder="Descripción" value={l.descripcion} onChange={(e) => cambiar(i, "descripcion", e.target.value)} />
          <div className="grid grid-cols-2 items-end gap-2">
            <label className="block text-sm"><span className="mb-1 block text-veta">Precio por pieza (sin IVA)</span>
              <input className={`${caja} tabular-nums`} inputMode="decimal" value={precios[i] ?? ""} onChange={(e) => setPrecios(precios.map((p, j) => (j === i ? e.target.value : p)))} /></label>
            <p className="pb-2.5 text-right text-sm tabular-nums">{formatoPesos(t.renglones[i]?.importe ?? 0)}</p>
          </div>
          <div className="flex items-center gap-3">
            {l.imagen && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/archivos/${l.imagen}`} alt="" className="h-16 w-24 rounded border border-linea object-cover" />
            )}
            {imagenEn === i ? (
              <input type="file" name="imagen" accept="image/*" className="text-sm" />
            ) : (
              <button type="button" className="text-sm underline" onClick={() => setImagenEn(i)}>{l.imagen ? "Cambiar imagen" : "Agregar imagen o render"}</button>
            )}
          </div>
        </section>
      ))}
      <button type="button" className="w-full rounded-md border border-dashed border-linea py-3 text-sm hover:border-tinta"
        onClick={() => { setD({ ...d, laminas: [...d.laminas, { ...vacia }] }); setPrecios([...precios, "0.00"]); }}>+ Agregar mueble</button>

      <section className="rounded-xl border border-linea bg-white p-4 text-sm tabular-nums">
        <div className="flex justify-between py-1"><span>Subtotal</span><span>{formatoPesos(t.subtotal)}</span></div>
        <div className="flex justify-between py-1"><span>IVA {d.ivaPct} %</span><span>{formatoPesos(t.iva)}</span></div>
        <div className="flex items-center justify-between py-1"><span>Maniobras y envío</span>
          <input className="w-32 rounded-md border border-linea px-2 py-1 text-right" inputMode="decimal" value={envio} onChange={(e) => setEnvio(e.target.value)} /></div>
        <div className="flex justify-between border-t border-linea pt-2 text-base font-semibold"><span>Total</span><span>{formatoPesos(t.total)}</span></div>
      </section>
      <button className="w-full rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro">Guardar propuesta</button>
    </form>
  );
}
