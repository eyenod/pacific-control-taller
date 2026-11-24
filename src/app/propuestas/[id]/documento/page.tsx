import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { totalesPropuesta, type DatosPropuesta } from "@/lib/propuesta";
import { formatoPesos } from "@/lib/dinero";
import { fechaLarga, hoyEnTaller } from "@/lib/fechas";
import { BotonImprimir } from "@/componentes/BotonImprimir";

export const dynamic = "force-dynamic";

function Hoja({ children, oscura = false }: { children: React.ReactNode; oscura?: boolean }) {
  return (
    <section className={`hoja-horizontal relative mx-auto mb-6 h-[215mm] w-[279mm] overflow-hidden shadow-sm print:mb-0 print:shadow-none ${oscura ? "bg-tinta text-white" : "bg-white text-tinta"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={oscura ? "/marca/pacific-rueda-blanco.svg" : "/marca/pacific-rueda-rojo.svg"} alt="" aria-hidden="true"
        className={`pointer-events-none absolute -right-[30mm] -bottom-[30mm] w-[140mm] select-none ${oscura ? "opacity-[0.08]" : "opacity-[0.05]"}`} />
      <div className="relative h-full px-[16mm] py-[14mm]">{children}</div>
    </section>
  );
}

export default async function DocumentoPropuesta({ params }: { params: Promise<{ id: string }> }) {
  await requerirUsuario();
  const { id } = await params;
  const db = base();
  const f = db.prepare(`SELECT d.datos_json, d.proyecto_id, p.numero, c.nombre AS cliente FROM documentos d JOIN proyectos p ON p.id = d.proyecto_id
                        LEFT JOIN clientes c ON c.id = p.cliente_id WHERE d.id = ? AND d.tipo = 'propuesta'`).get(Number(id)) as
    { datos_json: string; proyecto_id: number; numero: number; cliente: string | null } | undefined;
  if (!f) notFound();
  const d = JSON.parse(f.datos_json) as DatosPropuesta;
  const t = totalesPropuesta(d);
  return (
    <div className="min-h-dvh overflow-x-auto bg-stone-200 py-6 print:min-h-0 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex w-[279mm] items-center gap-3 print:hidden">
        <span className="text-sm text-veta">Hojas carta en horizontal.</span>
        <Link href={`/propuestas/${id}`} className="text-sm text-veta hover:text-tinta">← Editar</Link>
        <BotonImprimir />
      </div>

      <Hoja>
        <div className="flex h-full flex-col justify-between border-l-4 border-pacific pl-[10mm]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-14 w-fit" />
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-veta">Concept board</p>
            <h1 className="mt-2 text-5xl font-semibold">{d.titulo}</h1>
            <p className="mt-3 text-xl text-veta">{f.cliente}</p>
          </div>
          <p className="text-sm text-veta">{fechaLarga(hoyEnTaller())} · Proyecto {f.numero}</p>
        </div>
      </Hoja>

      {d.laminas.map((l, i) => (
        <Hoja key={i}>
          <div className="grid h-full grid-cols-[1.4fr_1fr] gap-[10mm]">
            <div className="flex items-center justify-center overflow-hidden rounded-lg bg-papel">
              {l.imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/archivos/${l.imagen}`} alt={l.nombre} className="h-full w-full object-contain" />
              ) : (
                <p className="text-sm text-veta">Imagen o render pendiente</p>
              )}
            </div>
            <div className="flex flex-col justify-center">
              <p className="text-sm uppercase tracking-[0.25em] text-pacific">{String(i + 1).padStart(2, "0")}</p>
              <h2 className="mt-2 text-4xl font-semibold leading-tight">{l.cantidad > 1 ? `${l.cantidad} × ` : ""}{l.nombre}</h2>
              {l.medidas && <p className="mt-6"><span className="block text-xs uppercase tracking-widest text-veta">Medidas</span>{l.medidas}</p>}
              {l.materiales && <p className="mt-4"><span className="block text-xs uppercase tracking-widest text-veta">Materiales y acabados</span>{l.materiales}</p>}
              {l.descripcion && <p className="mt-4 whitespace-pre-line text-veta">{l.descripcion}</p>}
            </div>
          </div>
        </Hoja>
      ))}

      <Hoja>
        <div className="flex h-full flex-col">
          <p className="text-sm uppercase tracking-[0.25em] text-pacific">Inversión del proyecto</p>
          <table className="mt-8 w-full text-lg">
            <thead><tr className="border-b-2 border-tinta text-left text-sm uppercase tracking-widest text-veta">
              <th className="py-2 font-normal">Pieza</th><th className="py-2 text-right font-normal">Cant.</th>
              <th className="py-2 text-right font-normal">Precio por pieza</th><th className="py-2 text-right font-normal">Importe</th>
            </tr></thead>
            <tbody>
              {t.renglones.map((r, i) => (
                <tr key={i} className="border-b border-linea">
                  <td className="py-3">{r.nombre}</td><td className="py-3 text-right tabular-nums">{r.cantidad}</td>
                  <td className="py-3 text-right tabular-nums">{formatoPesos(r.precioUnitario)}</td><td className="py-3 text-right tabular-nums">{formatoPesos(r.importe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-6 w-96 space-y-1 text-lg tabular-nums">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatoPesos(t.subtotal)}</dd></div>
            <div className="flex justify-between"><dt>IVA ({d.ivaPct} %)</dt><dd>{formatoPesos(t.iva)}</dd></div>
            {t.envio > 0 && <div className="flex justify-between"><dt>Maniobras y envío</dt><dd>{formatoPesos(t.envio)}</dd></div>}
            <div className="flex justify-between border-t-2 border-pacific pt-2 text-2xl font-semibold"><dt>Total</dt><dd>{formatoPesos(t.total)}</dd></div>
          </dl>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="mt-auto h-9 w-fit" />
        </div>
      </Hoja>
    </div>
  );
}
