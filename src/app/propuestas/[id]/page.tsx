import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { EditorPropuesta } from "@/componentes/EditorPropuesta";
import { diferenciaConCotizacion, type DatosPropuesta } from "@/lib/propuesta";
import { formatoPesos } from "@/lib/dinero";
import { guardar } from "../acciones";

export const dynamic = "force-dynamic";

export default async function Propuesta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error, guardado } = await searchParams;
  const db = base();
  const f = db.prepare("SELECT proyecto_id, datos_json FROM documentos WHERE id = ? AND tipo = 'propuesta'").get(Number(id)) as { proyecto_id: number; datos_json: string } | undefined;
  if (!f) notFound();
  const datos = JSON.parse(f.datos_json) as DatosPropuesta;
  const dif = diferenciaConCotizacion(db, f.proyecto_id, datos);
  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
        <Link href={`/proyectos/${f.proyecto_id}`} className="text-sm text-veta hover:text-tinta">← Proyecto</Link>
        <div className="mt-3 mb-5 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Propuesta</h1>
          <Link href={`/propuestas/${id}/documento`} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white">Ver propuesta</Link>
        </div>
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {guardado && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Guardado.</p>}
        {dif !== null && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            La inversión de la propuesta difiere de la cotización aprobada por {formatoPesos(Math.abs(dif))} ({dif > 0 ? "más" : "menos"}). Revisa antes de mandarla.
          </p>
        )}
        <EditorPropuesta inicial={datos} guardar={guardar.bind(null, Number(id))} />
      </main>
    </>
  );
}
