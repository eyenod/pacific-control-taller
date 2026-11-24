import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { metodos, type DatosFicha } from "@/lib/fichas";
import { BotonImprimir } from "@/componentes/BotonImprimir";
import { HojaDocumento } from "@/componentes/HojaDocumento";

export const dynamic = "force-dynamic";

export default async function DocumentoFicha({ params }: { params: Promise<{ id: string }> }) {
  await requerirUsuario();
  const { id } = await params;
  const db = base();
  const f = db.prepare("SELECT d.datos_json, p.numero FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id WHERE d.id = ? AND d.tipo = 'ficha'").get(Number(id)) as { datos_json: string; numero: number } | undefined;
  if (!f) notFound();
  const d = JSON.parse(f.datos_json) as DatosFicha;
  const m = metodos(db).find((x) => x.id === d.metodoId);
  const lineas = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <div className="min-h-dvh bg-stone-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[216mm] items-center gap-3 px-4 print:hidden">
        <Link href={`/fichas/${id}`} className="text-sm text-veta hover:text-tinta">← Editar</Link>
        <BotonImprimir />
      </div>
      <HojaDocumento>
        <header className="flex items-start justify-between border-b-2 border-pacific pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-11" />
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-veta">Ficha técnica</p>
            <p className="text-lg font-semibold text-pacific tabular-nums">{f.numero}</p>
          </div>
        </header>
        <h1 className="mt-6 text-3xl font-semibold">{d.mueble}</h1>
        <div className="mt-6 grid grid-cols-2 gap-8 text-[10.5pt]">
          <section>
            <h2 className="mb-2 text-xs uppercase tracking-widest text-pacific">Cómo se ve</h2>
            <div className="mb-3 flex h-56 items-center justify-center overflow-hidden rounded bg-papel">
              {d.imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/archivos/${d.imagen}`} alt={d.mueble} className="h-full w-full object-contain" />
              ) : <span className="text-sm text-veta">Imagen pendiente</span>}
            </div>
            {d.medidas && <p><span className="block text-xs text-veta">Medidas</span>{d.medidas}</p>}
            {(d.acabado || m?.acabado) && <p className="mt-2"><span className="block text-xs text-veta">Acabado</span>{d.acabado || m?.acabado}</p>}
            {d.notas && <p className="mt-2 whitespace-pre-line text-veta">{d.notas}</p>}
          </section>
          <section>
            <h2 className="mb-2 text-xs uppercase tracking-widest text-pacific">Cómo se construye</h2>
            {m ? (
              <>
                <p className="mb-2 font-semibold">{m.nombre}</p>
                <ol className="mb-3 list-decimal space-y-1 pl-5">{lineas(m.pasos).map((p, i) => <li key={i}>{p}</li>)}</ol>
                {m.materiales && <p><span className="block text-xs text-veta">Materiales</span>{m.materiales}</p>}
                {m.herrajes && <p className="mt-2"><span className="block text-xs text-veta">Herrajes</span>{m.herrajes}</p>}
              </>
            ) : <p className="text-veta">Sin método elegido.</p>}
          </section>
        </div>
      </HojaDocumento>
    </div>
  );
}
