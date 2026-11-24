import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { BotonEnviar } from "@/componentes/BotonEnviar";
import { metodos, type DatosFicha } from "@/lib/fichas";
import { guardar } from "../acciones";

export const dynamic = "force-dynamic";
const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base";

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error, guardado } = await searchParams;
  const db = base();
  const f = db.prepare("SELECT proyecto_id, datos_json FROM documentos WHERE id = ? AND tipo = 'ficha'").get(Number(id)) as { proyecto_id: number; datos_json: string } | undefined;
  if (!f) notFound();
  const d = JSON.parse(f.datos_json) as DatosFicha;
  const catalogo = metodos(db);
  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6">
        <Link href={`/proyectos/${f.proyecto_id}`} className="text-sm text-veta hover:text-tinta">← Proyecto</Link>
        <div className="mt-3 mb-5 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Ficha técnica</h1>
          <Link href={`/fichas/${id}/documento`} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white">Ver ficha</Link>
        </div>
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {guardado && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Guardado.</p>}
        <form action={guardar.bind(null, Number(id))} className="space-y-3 rounded-xl border border-linea bg-white p-4">
          <label className="block text-sm"><span className="mb-1 block text-veta">Mueble</span><input name="mueble" defaultValue={d.mueble} className={caja} required /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Método de construcción</span>
            <select name="metodo" defaultValue={d.metodoId ?? ""} className={caja}>
              <option value="">{catalogo.length ? "Elegir método" : "Omar todavía no captura métodos"}</option>
              {catalogo.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Medidas</span><input name="medidas" defaultValue={d.medidas} placeholder="160 × 45 × 75 cm" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Acabado (si cambia el del método)</span><input name="acabado" defaultValue={d.acabado} className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Notas</span><textarea name="notas" defaultValue={d.notas} className={`${caja} min-h-20`} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Imagen o render</span><input type="file" name="imagen" accept="image/*" className="text-sm" /></label>
          {d.imagen && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/archivos/${d.imagen}`} alt="" className="h-32 rounded border border-linea object-contain" />
          )}
          <BotonEnviar texto="Guardar ficha" pendiente="Guardando…" />
        </form>
      </main>
    </>
  );
}
