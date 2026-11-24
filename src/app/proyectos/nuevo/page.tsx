import Link from "next/link";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { nuevoProyecto } from "@/app/cotizaciones/acciones";

export const dynamic = "force-dynamic";

const caja = "w-full rounded-md border border-linea bg-white px-3 py-3 text-base";

export default async function NuevoProyecto({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const usuario = await requerirUsuario();
  const { error } = await searchParams;
  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6">
        <Link href="/" className="text-sm text-veta hover:text-tinta">← Proyectos</Link>
        <h1 className="mt-3 mb-6 text-2xl font-semibold tracking-tight">Proyecto nuevo</h1>
        <form action={nuevoProyecto} className="space-y-4 rounded-xl border border-linea bg-white p-5">
          <label className="block text-sm"><span className="mb-1 block text-veta">Cliente</span>
            <input name="cliente" required className={caja} autoComplete="off" /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">Teléfono (WhatsApp)</span>
            <input name="telefono" inputMode="tel" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">¿Qué mueble?</span>
            <input name="descripcion" required placeholder="Credenza de parota" className={caja} /></label>
          <fieldset className="text-sm">
            <legend className="mb-1 text-veta">Tamaño del trabajo</legend>
            <div className="grid grid-cols-3 gap-2">
              {[["chico", "Chico", "2–3 sem"], ["mediano", "Mediano", "4–5 sem"], ["grande", "Grande", "6–8 sem"]].map(([v, t, s]) => (
                <label key={v} className="cursor-pointer rounded-md border border-linea p-3 text-center has-checked:border-tinta has-checked:bg-tinta has-checked:text-white">
                  <input type="radio" name="tipo" value={v} className="sr-only" />
                  <span className="block font-medium">{t}</span><span className="text-xs opacity-75">{s}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-pacific">{error}</p>}
          <button className="w-full rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro">Crear proyecto</button>
          <p className="text-center text-xs text-veta">El folio se asigna solo, el siguiente libre.</p>
        </form>
      </main>
    </>
  );
}
