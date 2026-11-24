import Link from "next/link";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { nuevoProspecto } from "@/app/prospectos/acciones";
import { CANALES, PASOS_COMUNES } from "@/lib/prospectos";
import { hoyEnTaller, sumarDias } from "@/lib/fechas";
import { BotonEnviar } from "@/componentes/BotonEnviar";

export const dynamic = "force-dynamic";

const caja = "w-full rounded-md border border-linea bg-white px-3 py-3 text-base";
const chip = "cursor-pointer rounded-full border border-linea bg-white px-3 py-2 text-sm has-checked:border-tinta has-checked:bg-tinta has-checked:text-white";

/** Captura de un prospecto en menos de un minuto: lo mínimo arriba, lo demás ya viene puesto. */
export default async function NuevoProspecto({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const usuario = await requerirUsuario();
  const { error } = await searchParams;
  const usuarios = base().prepare("SELECT id, nombre FROM usuarios WHERE activo = 1 ORDER BY id").all() as Array<{ id: number; nombre: string }>;
  const hoy = hoyEnTaller();
  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6">
        <Link href="/" className="text-sm text-veta hover:text-tinta">← Inicio</Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold tracking-tight">Nuevo cliente</h1>
        <p className="mb-5 text-veta">Lo mínimo para no perderlo. Lo demás se completa después.</p>
        <form action={nuevoProspecto} className="space-y-4 rounded-xl border border-linea bg-white p-5">
          <label className="block text-sm"><span className="mb-1 block text-veta">Nombre</span>
            <input name="cliente" required autoComplete="off" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">WhatsApp</span>
            <input name="telefono" inputMode="tel" placeholder="322 123 4567" className={caja} /></label>
          <label className="block text-sm"><span className="mb-1 block text-veta">¿Qué necesita?</span>
            <input name="descripcion" required placeholder="Clóset de 3 puertas" className={caja} /></label>

          <fieldset>
            <legend className="mb-1 text-sm text-veta">¿Por dónde llegó?</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(CANALES).map(([k, t]) => (
                <label key={k} className={chip}><input type="radio" name="canal" value={k} defaultChecked={k === "whatsapp"} className="sr-only" />{t}</label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1 text-sm text-veta">Tamaño (si ya se sabe)</legend>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[["", "No sé"], ["chico", "Chico"], ["mediano", "Mediano"], ["grande", "Grande"]].map(([v, t]) => (
                <label key={v} className={`${chip} rounded-md`}><input type="radio" name="tipo" value={v} defaultChecked={v === ""} className="sr-only" />{t}</label>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2 rounded-lg bg-papel p-3">
            <legend className="sr-only">Siguiente paso</legend>
            <p className="text-sm font-medium">Siguiente paso</p>
            <div className="flex flex-wrap gap-2">
              {PASOS_COMUNES.slice(0, 3).map((p, i) => (
                <label key={p} className={chip}><input type="radio" name="paso" value={p} defaultChecked={i === 0} className="sr-only" />{p}</label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm"><span className="mb-1 block text-veta">¿Cuándo?</span>
                <select name="fecha" defaultValue={hoy} className={caja}>
                  <option value={hoy}>Hoy</option>
                  <option value={sumarDias(hoy, 1)}>Mañana</option>
                  <option value={sumarDias(hoy, 3)}>En 3 días</option>
                  <option value={sumarDias(hoy, 7)}>En una semana</option>
                </select></label>
              <label className="block text-sm"><span className="mb-1 block text-veta">¿Quién?</span>
                <select name="responsable" defaultValue={usuario.id} className={caja}>
                  {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                </select></label>
            </div>
          </fieldset>

          <details className="text-sm">
            <summary className="cursor-pointer text-veta">¿Quien decide es otra persona?</summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input name="aprueba" placeholder="Nombre de quien aprueba" className={caja} />
              <input name="aprueba_tel" inputMode="tel" placeholder="Su teléfono" className={caja} />
            </div>
          </details>

          {error && <p role="alert" className="text-sm text-pacific">{error}</p>}
          <BotonEnviar texto="Guardar" pendiente="Guardando…" />
          <p className="text-center text-xs text-veta">El folio se asigna solo. Para cotizar se necesitan dos fotos del espacio.</p>
        </form>
      </main>
    </>
  );
}
