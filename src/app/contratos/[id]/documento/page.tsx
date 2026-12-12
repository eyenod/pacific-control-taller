import Link from "next/link";
import { esExterno } from "@/lib/externos";
import { notFound, redirect } from "next/navigation";
import { existsSync } from "node:fs";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { contrato, folioDeContrato, proveedor, proyectoYCliente } from "@/lib/contratos/documentos";
import { redactarContrato, type Parrafo } from "@/lib/contratos/redaccion";
import { BotonImprimir } from "@/componentes/BotonImprimir";
import { HojaDocumento } from "@/componentes/HojaDocumento";

export const dynamic = "force-dynamic";

function Texto({ p }: { p: Parrafo }) {
  if (typeof p === "string") return <p className="mb-2 text-justify">{p}</p>;
  return <ol className="mb-2 list-decimal space-y-1 pl-6 text-justify">{p.lista.map((x, i) => <li key={i}>{x}</li>)}</ol>;
}

export default async function DocumentoContrato({ params }: { params: Promise<{ id: string }> }) {
  await requerirUsuario();
  const { id } = await params;
  const db = base();
  const c = contrato(db, Number(id));
  if (!c) notFound();
  // Hecho fuera de la app: el documento es el archivo original.
  if (esExterno(c.datos)) redirect(`/archivos/${c.datos.externo.archivo}`);
  const p = proyectoYCliente(db, c.proyecto_id);
  const prov = proveedor(db);
  const r = redactarContrato(c.datos, { nombre: p.cliente ?? "", domicilio: p.domicilio || "________________" },
    { ...prov, representante: prov.representante || "________________", rfc: prov.rfc || "________", domicilio: prov.domicilio || "________________" });
  const aprobado = c.estado === "aprobado";
  const hayFirma = Boolean(process.env.PACIFIC_FIRMA && existsSync(process.env.PACIFIC_FIRMA));
  const propuestas = r.clausulas.filter((x) => x.propuesta);

  return (
    <div className="min-h-dvh bg-stone-200 py-6 text-tinta print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[216mm] items-center gap-3 px-4 print:hidden">
        <Link href={`/contratos/${c.id}`} className="text-sm text-veta hover:text-tinta">← Volver</Link>
        {propuestas.length > 0 && <span className="text-sm text-amber-800">Incluye redacción propuesta pendiente de Omar</span>}
        <BotonImprimir />
      </div>
      <HojaDocumento borrador={!aprobado} continua>
        <header className="flex items-start justify-between border-b-2 border-pacific pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-11" />
          <div className="text-right text-xs text-veta">
            <p>{prov.domicilio}</p>
            <p>{[prov.telefono, prov.correo].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 text-[10pt] uppercase tracking-widest">Contrato</p>
            <p className="text-lg font-semibold text-pacific tabular-nums">N° {folioDeContrato(p.numero, c)}</p>
          </div>
        </header>
        <div className="mt-6 text-[10.5pt] leading-relaxed">
          <p className="mb-1 font-semibold">Partes:</p>
          <p className="mb-3 text-justify">{r.partes}</p>
          <p className="mb-4">{r.introduccion}</p>
          {r.clausulas.map((cl) => (
            <section key={cl.titulo} className="mb-4">
              <h2 className="mb-1.5 font-semibold break-after-avoid-page">
                {cl.titulo}
                {cl.propuesta && !aprobado && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs font-normal text-amber-900 print:hidden">redacción propuesta</span>}
              </h2>
              {cl.parrafos.map((x, i) => <Texto key={i} p={x} />)}
            </section>
          ))}
          <p className="mb-10 mt-6 text-justify"><span className="font-semibold">FIRMAS. </span>{r.cierre}</p>
          <div className="grid grid-cols-2 gap-10 break-inside-avoid-page">
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-veta">El cliente</p>
              <div className="h-20 border-b border-tinta" />
              <p className="mt-1 text-sm">{p.cliente}</p>
            </div>
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-veta">El proveedor</p>
              <div className="relative h-20 border-b border-tinta">
                {aprobado && hayFirma && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/firma-omar" alt="Firma de Omar" className="absolute bottom-0 left-4 h-24 object-contain" />
                )}
              </div>
              <p className="mt-1 text-sm">{prov.representante}</p>
            </div>
          </div>
        </div>
      </HojaDocumento>
    </div>
  );
}
