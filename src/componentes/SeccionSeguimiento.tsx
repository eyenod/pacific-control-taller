import { CANALES, FOTOS_PARA_COTIZAR, PASOS_COMUNES, type Canal } from "@/lib/prospectos";
import { enlaceWhatsApp, mensajes } from "@/lib/whatsapp";
import { fechaLarga, hoyEnTaller } from "@/lib/fechas";
import { BotonEnviar } from "@/componentes/BotonEnviar";
import { cambiarNoContactar, contactado, siguientePaso, subirFotosEspacio } from "@/app/prospectos/acciones";

export interface DatosSeguimiento {
  id: number;
  cliente: string;
  telefono: string | null;
  descripcion: string;
  origen: string | null;
  contactado_en: string | null;
  siguiente_paso: string | null;
  siguiente_fecha: string | null;
  responsable_id: number | null;
  no_contactar: number;
  aprueba: { nombre: string; telefono: string | null } | null;
}

export function SeccionSeguimiento({ d, fotos, usuarios }: {
  d: DatosSeguimiento;
  fotos: string[];
  usuarios: Array<{ id: number; nombre: string }>;
}) {
  const caja = "rounded-md border border-linea bg-white px-3 py-2.5 text-sm";
  const msgs = d.no_contactar ? [] : [
    ["Saludo y pedir fotos", mensajes.primerContacto(d.cliente, d.descripcion)],
    ["Recordar fotos", mensajes.pedirFotos(d.cliente)],
  ] as const;
  return (
    <section id="seguimiento" className="mt-6 rounded-xl border border-linea bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-medium">Seguimiento</h2>
        {d.origen && <span className="rounded-full bg-papel px-2 py-0.5 text-xs text-veta">Llegó por {CANALES[d.origen as Canal] ?? d.origen}</span>}
        {!d.contactado_en && (
          <form action={contactado.bind(null, d.id)} className="ml-auto">
            <button className="rounded-md border border-tinta px-3 py-1.5 text-sm hover:bg-tinta hover:text-white">Ya lo contacté</button>
          </form>
        )}
      </div>

      {d.aprueba && <p className="mb-3 text-sm">Quien decide: <span className="font-medium">{d.aprueba.nombre}</span>{d.aprueba.telefono ? ` · ${d.aprueba.telefono}` : ""}</p>}

      <form action={siguientePaso.bind(null, d.id)} className="mb-4 space-y-2 rounded-lg bg-papel p-3">
        <p className="text-sm">
          Siguiente paso: <span className="font-medium">{d.siguiente_paso ?? "sin definir"}</span>
          {d.siguiente_fecha && <span className={d.siguiente_fecha < hoyEnTaller() ? " text-pacific" : " text-veta"}> · {fechaLarga(d.siguiente_fecha)}</span>}
        </p>
        <input name="paso" list="pasos" defaultValue={d.siguiente_paso ?? ""} placeholder="¿Qué sigue?" className={`${caja} w-full`} required />
        <datalist id="pasos">{PASOS_COMUNES.map((p) => <option key={p} value={p} />)}</datalist>
        <div className="flex flex-wrap gap-2">
          <input type="date" name="fecha" defaultValue={d.siguiente_fecha ?? hoyEnTaller()} className={caja} required />
          <select name="responsable" defaultValue={d.responsable_id ?? undefined} className={caja}>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
          <button className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">Guardar</button>
        </div>
      </form>

      <div className="mb-4">
        <p className="mb-2 text-sm">
          Fotos del espacio: <span className={fotos.length >= FOTOS_PARA_COTIZAR ? "text-emerald-700" : "text-pacific"}>{fotos.length} de {FOTOS_PARA_COTIZAR}</span>
          {fotos.length < FOTOS_PARA_COTIZAR && <span className="text-veta"> · sin ellas no se cotiza</span>}
        </p>
        {fotos.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2">
            {fotos.map((r) => (
              <li key={r}><a href={`/archivos/${r}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/archivos/${r}`} alt="Espacio" className="h-16 w-16 rounded-md border border-linea object-cover" />
              </a></li>
            ))}
          </ul>
        )}
        <form action={subirFotosEspacio.bind(null, d.id)} className="flex flex-wrap items-center gap-2">
          <input type="file" name="fotos" accept="image/*" multiple className="min-w-0 flex-1 text-sm" />
          <div className="w-40"><BotonEnviar texto="Subir fotos" pendiente="Subiendo…" /></div>
        </form>
      </div>

      {msgs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {msgs.map(([t, texto]) => {
            const url = enlaceWhatsApp(d.telefono, texto);
            return url ? (
              <a key={t} href={url} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-700">WhatsApp: {t}</a>
            ) : null;
          })}
          {!d.telefono && <p className="text-sm text-veta">Agrega su WhatsApp para tener los mensajes listos.</p>}
        </div>
      )}

      <form action={cambiarNoContactar.bind(null, d.id, !d.no_contactar)} className="mt-4 border-t border-linea pt-3">
        <button className="text-sm text-veta underline">{d.no_contactar ? "Quitar \"no contactar\"" : "Marcar como \"no contactar\""}</button>
        {d.no_contactar ? <span className="ml-2 rounded bg-red-50 px-2 py-0.5 text-xs text-pacific-oscuro">No contactar: no se preparan mensajes</span> : null}
      </form>
    </section>
  );
}
