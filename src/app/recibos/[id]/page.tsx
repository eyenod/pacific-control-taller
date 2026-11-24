import Link from "next/link";
import { notFound } from "next/navigation";
import { existsSync } from "node:fs";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { proveedor } from "@/lib/contratos/documentos";
import { FORMAS_PAGO } from "@/lib/contratos/redaccion";
import { conceptoConPorcentaje, recibo } from "@/lib/pagos/pagos";
import { formatoPesos } from "@/lib/dinero";
import { fechaLarga } from "@/lib/fechas";
import { montoEnLetra } from "@/lib/letra";
import { BotonImprimir } from "@/componentes/BotonImprimir";
import { HojaDocumento } from "@/componentes/HojaDocumento";

export const dynamic = "force-dynamic";

export default async function Recibo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> }) {
  await requerirUsuario();
  const { id } = await params;
  const { nuevo } = await searchParams;
  const db = base();
  const r = recibo(db, Number(id));
  if (!r) notFound();
  const c = db.prepare("SELECT c.nombre FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?").get(r.proyecto_id) as { nombre: string | null };
  const prov = proveedor(db);
  const hayFirma = Boolean(process.env.PACIFIC_FIRMA && existsSync(process.env.PACIFIC_FIRMA));
  const fila = (k: string, v: React.ReactNode, fuerte = false) => (
    <div className={`flex justify-between gap-4 border-b border-linea py-2 ${fuerte ? "font-semibold" : ""}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>
  );

  return (
    <div className="min-h-dvh bg-stone-200 py-6 text-tinta print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[216mm] flex-wrap items-center gap-3 px-4 print:hidden">
        <Link href={`/proyectos/${r.proyecto_id}`} className="text-sm text-veta hover:text-tinta">← Proyecto</Link>
        {nuevo && <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-900">Pago registrado</span>}
        <BotonImprimir />
      </div>
      <HojaDocumento>
        <header className="flex items-start justify-between border-b-2 border-pacific pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-11" />
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-veta">Recibo de pago</p>
            <p className="text-xl font-semibold whitespace-nowrap text-pacific tabular-nums">N° {r.numero}</p>
            <p className="text-sm">{fechaLarga(r.fecha)}</p>
          </div>
        </header>

        <p className="mt-8 text-justify">
          Recibí de <span className="font-semibold">{c.nombre}</span> la cantidad de{" "}
          <span className="font-semibold">{formatoPesos(r.monto)} MXN</span> ({montoEnLetra(r.monto)}) por concepto de{" "}
          <span className="font-semibold">{conceptoConPorcentaje(r).toLowerCase()}</span> del contrato {r.contrato.replace(/ con$/, "")},
          pagado mediante {FORMAS_PAGO[r.forma].toLowerCase()}.
        </p>

        <dl className="mt-8 w-full max-w-sm text-sm">
          {fila("Total del contrato", formatoPesos(r.total))}
          {fila("Pagado antes de este recibo", formatoPesos(r.pagadoAntes))}
          {fila("Este pago", formatoPesos(r.monto))}
          {fila("Pagado a la fecha", formatoPesos(r.pagadoDespues))}
          {fila("Saldo pendiente", r.saldo === 0 ? "Liquidado" : formatoPesos(r.saldo), true)}
        </dl>

        <div className="mt-20 w-64">
          <div className="relative h-20 border-b border-tinta">
            {hayFirma && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/firma-omar" alt="Firma" className="absolute bottom-0 left-2 h-24 object-contain" />
            )}
          </div>
          <p className="mt-1 text-sm">{prov.representante || prov.nombre}</p>
          <p className="text-xs text-veta">{prov.nombre}</p>
        </div>

        <footer className="mt-16 border-t border-linea pt-3 text-xs text-veta">
          {[prov.nombre, prov.domicilio, prov.telefono, prov.correo].filter(Boolean).join(" · ")}
        </footer>
      </HojaDocumento>
    </div>
  );
}
