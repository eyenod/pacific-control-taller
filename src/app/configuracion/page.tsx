import Link from "next/link";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { proveedor, redaccionesAprobadas } from "@/lib/contratos/documentos";
import { aprobarClausula, guardarDatosPacific } from "@/app/contratos/acciones";

export const dynamic = "force-dynamic";
const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base disabled:bg-papel";

export default async function Configuracion({ searchParams }: { searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const usuario = await requerirUsuario();
  const { error, guardado } = await searchParams;
  const db = base();
  const prov = proveedor(db);
  const aprobadas = redaccionesAprobadas(db);
  const esOmar = usuario.rol === "dueno";
  const campos: Array<[keyof typeof prov, string]> = [
    ["representante", "Quien firma por Pacific"], ["rfc", "RFC"], ["domicilio", "Domicilio"],
    ["telefono", "Teléfono"], ["correo", "Correo"], ["nombre", "Nombre comercial"], ["ciudad", "Ciudad de firma"],
  ];
  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
        <h1 className="mb-1 text-2xl font-semibold tracking-tight">Configuración</h1>
        <p className="mb-6 text-veta">{esOmar ? "Solo tú puedes cambiar esto." : "Solo Omar puede cambiar esto."}</p>
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {guardado && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Guardado.</p>}

        <form action={guardarDatosPacific} className="space-y-3 rounded-xl border border-linea bg-white p-4">
          <h2 className="font-medium">Datos de Pacific en los contratos</h2>
          {campos.map(([k, t]) => (
            <label key={k} className="block text-sm"><span className="mb-1 block text-veta">{t}</span>
              <input name={k} defaultValue={prov[k]} disabled={!esOmar} className={caja} /></label>
          ))}
          {esOmar && <button className="w-full rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro">Guardar</button>}
        </form>

        <section className="mt-6 space-y-3 rounded-xl border border-linea bg-white p-4">
          <h2 className="font-medium">Cláusulas nuevas por aprobar</h2>
          <p className="text-sm text-veta">El machote de noviembre no traía estas dos. Mientras no se aprueben, no se puede generar un contrato que las use. Puedes leerlas en la vista previa de cualquier contrato.</p>
          {([["tres_pagos", "Tres pagos (50/30/20)", aprobadas.tresPagos], ["apartado", "Apartado de fecha (20 %)", aprobadas.apartado]] as const).map(([k, t, ok]) => (
            <div key={k} className="flex items-center justify-between gap-3 border-t border-linea pt-3">
              <span>{t}</span>
              {ok ? <span className="text-sm text-emerald-700">Aprobada</span> : esOmar ? (
                <form action={aprobarClausula.bind(null, k)}><button className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">Aprobar redacción</button></form>
              ) : <span className="text-sm text-amber-800">Pendiente</span>}
            </div>
          ))}
          <p className="text-xs text-veta">Recomendado: que el abogado las revise antes de aprobarlas.</p>
        </section>
        <p className="mt-6 text-sm"><Link href="/" className="text-veta underline">Volver a proyectos</Link></p>
      </main>
    </>
  );
}
