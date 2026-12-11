import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { BotonEnviar } from "@/componentes/BotonEnviar";
import { ETAPAS } from "@/lib/etapas";
import { ErrorDeFlujo } from "@/lib/cotizacion/documentos";
import { datosDe } from "@/lib/edicion";
import { guardarEdicion } from "@/app/proyectos/acciones-edicion";

export const dynamic = "force-dynamic";

const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base disabled:bg-papel disabled:text-veta";
const pesos = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));

export default async function EditarProyecto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error } = await searchParams;
  let p;
  try {
    p = datosDe(base(), Number(id));
  } catch (e) {
    if (e instanceof ErrorDeFlujo) notFound();
    throw e;
  }
  const deLaApp = p.importado === 0;
  const etapas = deLaApp
    ? Object.entries(ETAPAS).filter(([k]) => k === p.etapa || k === "pausado" || k === "cancelado")
    : Object.entries(ETAPAS);
  const fecha = (name: string, etiqueta: string, valor: string | null) => (
    <label className="block text-sm"><span className="mb-1 block text-veta">{etiqueta}</span>
      <input type="date" name={name} defaultValue={valor ?? ""} className={caja} /></label>
  );

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6">
        <Link href={`/proyectos/${p.id}`} className="text-sm text-veta hover:text-tinta">← Proyecto {p.numero}</Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold tracking-tight">Editar proyecto {p.numero}</h1>
        <p className="mb-5 text-veta">Los cambios quedan anotados con tu nombre y la hora. Deja vacío lo que no sepas.</p>
        {error && <p role="alert" className="mb-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}

        <form action={guardarEdicion.bind(null, p.id)} className="space-y-4 rounded-xl border border-linea bg-white p-5">
          <label className="block text-sm"><span className="mb-1 block text-veta">Cliente</span>
            <input name="cliente" required defaultValue={p.cliente ?? ""} autoComplete="off" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Descripción</span>
            <textarea name="descripcion" rows={3} defaultValue={p.descripcion} placeholder="Cocina integral, clóset de 3 puertas…" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Etapa</span>
            <select name="etapa" defaultValue={p.etapa} className={caja}>
              {etapas.map(([k, e]) => <option key={k} value={k}>{e.nombre}</option>)}
            </select>
            {deLaApp && <span className="mt-1 block text-xs text-veta">En proyectos de la app la etapa avanza sola con la cotización, el contrato y los pagos. Aquí solo se pausa o se cancela.</span>}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            {fecha("fecha_cotizacion", "Fecha de solicitud", p.fecha_cotizacion)}
            {fecha("fecha_anticipo", "Fecha de anticipo", p.fecha_anticipo)}
            {fecha("entrega_estimada", "Entrega estimada", p.entrega_estimada)}
            {fecha("entrega_real", "Entrega final", p.entrega_real)}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm"><span className="mb-1 block text-veta">Total (pesos)</span>
              <input name="total" inputMode="decimal" defaultValue={pesos(p.total_centavos)} disabled={deLaApp} placeholder="45,000" className={caja} />
              {deLaApp && <span className="mt-1 block text-xs text-veta">Sale de la cotización aprobada.</span>}
            </label>
            <label className="block text-sm"><span className="mb-1 block text-veta">Comisión (pesos)</span>
              <input name="comision" inputMode="decimal" defaultValue={pesos(p.comision_centavos)} placeholder="1,350" className={caja} /></label>
          </div>

          <BotonEnviar texto="Guardar cambios" pendiente="Guardando…" />
          <Link href={`/proyectos/${p.id}`} className="block text-center text-sm text-veta hover:text-tinta">Cancelar</Link>
        </form>
      </main>
    </>
  );
}
