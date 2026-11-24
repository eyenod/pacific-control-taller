import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { documento, folioDeCotizacion } from "@/lib/cotizacion/documentos";
import { calcularCotizacion } from "@/lib/cotizacion/motor";
import { formatoPesos } from "@/lib/dinero";
import { fechaLarga, sumarDias } from "@/lib/fechas";
import { montoEnLetra } from "@/lib/letra";
import { BotonImprimir } from "@/componentes/BotonImprimir";

export const dynamic = "force-dynamic";

/**
 * Documento para el cliente. Por omisión no muestra el costo de materiales ni los porcentajes
 * internos (consumibles, administrativos): solo el concepto y los totales. ?desglose=1 los muestra.
 */
export default async function DocumentoCotizacion({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ desglose?: string }>;
}) {
  await requerirUsuario();
  const { id } = await params;
  const { desglose } = await searchParams;
  const db = base();
  const d = documento(db, Number(id));
  if (!d) notFound();
  const p = db.prepare("SELECT p.numero, p.descripcion, c.nombre AS cliente, c.telefono FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?")
    .get(d.proyecto_id) as { numero: number; descripcion: string; cliente: string | null; telefono: string | null };
  const r = calcularCotizacion(d.datos);
  const aprobada = d.estado === "aprobado";
  const fecha = (d.aprobado_en ?? new Date().toISOString()).slice(0, 10);
  const conceptoSinIva = r.subtotal;

  return (
    <div className="min-h-dvh bg-stone-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-3 px-4 print:hidden">
        <Link href={`/cotizaciones/${d.id}`} className="text-sm text-veta hover:text-tinta">← Volver</Link>
        <Link href={desglose ? "?" : "?desglose=1"} className="text-sm underline">{desglose ? "Ocultar desglose interno" : "Ver desglose interno"}</Link>
        <BotonImprimir />
      </div>

      <article className="relative mx-auto min-h-[297mm] max-w-[210mm] bg-white px-[18mm] py-[16mm] text-[11pt] leading-relaxed shadow-sm print:shadow-none">
        {!aprobada && (
          <p className="absolute inset-x-0 top-[40%] -rotate-12 text-center text-6xl font-semibold text-pacific/15 select-none">BORRADOR · SIN APROBAR</p>
        )}
        <header className="flex items-start justify-between border-b-2 border-pacific pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-12" />
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-veta">Cotización</p>
            <p className="text-xl font-semibold text-pacific tabular-nums">{folioDeCotizacion(p.numero, d)}</p>
            <p className="text-sm">{fechaLarga(fecha)}</p>
          </div>
        </header>

        <section className="mt-6 grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs uppercase tracking-widest text-veta">Cliente</p>
            <p className="font-medium">{p.cliente ?? ""}</p>
            {p.telefono && <p>{p.telefono}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-veta">Vigencia</p>
            <p>Hasta el {fechaLarga(sumarDias(fecha, d.datos.vigenciaDias))}</p>
          </div>
        </section>

        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs uppercase tracking-widest text-veta">
              <th className="py-2 font-normal">Concepto</th><th className="py-2 text-right font-normal">Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-linea align-top">
              <td className="py-3 pr-6">
                <p className="font-medium">{p.descripcion}</p>
                {d.datos.notas && <p className="mt-1 whitespace-pre-line text-veta">{d.datos.notas}</p>}
                {desglose && (
                  <ul className="mt-2 space-y-0.5 text-xs text-veta">
                    {r.lineas.map((l, i) => <li key={i}>{l.cantidad} × {l.descripcion} — {formatoPesos(l.importe)}</li>)}
                    <li>Consumibles {d.datos.consumiblesPct} % — {formatoPesos(r.consumibles)}</li>
                    <li>Administrativos {d.datos.administrativosPct} % — {formatoPesos(r.administrativos)}</li>
                    {(d.datos.manoDeObra ?? 0) > 0 && <li>Mano de obra — {formatoPesos(d.datos.manoDeObra!)}</li>}
                    {(d.datos.instalacion ?? 0) > 0 && <li>Instalación — {formatoPesos(d.datos.instalacion!)}</li>}
                  </ul>
                )}
              </td>
              <td className="py-3 text-right tabular-nums">{formatoPesos(conceptoSinIva)}</td>
            </tr>
          </tbody>
        </table>

        <dl className="ml-auto mt-4 w-72 space-y-1 text-sm tabular-nums">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatoPesos(r.subtotal)}</dd></div>
          {r.descuento > 0 && <div className="flex justify-between"><dt>Descuento</dt><dd>−{formatoPesos(r.descuento)}</dd></div>}
          <div className="flex justify-between"><dt>IVA ({d.datos.ivaPct} %)</dt><dd>{formatoPesos(r.iva)}</dd></div>
          {r.envio > 0 && <div className="flex justify-between"><dt>Maniobras y envío</dt><dd>{formatoPesos(r.envio)}</dd></div>}
          <div className="flex justify-between border-t-2 border-pacific pt-2 text-base font-semibold"><dt>Total</dt><dd>{formatoPesos(r.total)}</dd></div>
        </dl>
        <p className="mt-2 text-right text-xs text-veta">({montoEnLetra(r.total)})</p>

        <section className="mt-10 grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs uppercase tracking-widest text-veta">Tiempo de fabricación</p>
            <p>{d.datos.plazo} a partir del anticipo.</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-veta">Forma de pago</p>
            <p>Anticipo para iniciar y liquidación contra entrega. El esquema exacto se fija en el contrato.</p>
          </div>
        </section>

        <footer className="absolute inset-x-[18mm] bottom-[14mm] border-t border-linea pt-3 text-xs text-veta">
          Pacific Woodworks · Mobiliario a medida
        </footer>
      </article>
    </div>
  );
}
