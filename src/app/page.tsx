import Link from "next/link";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { ETAPAS } from "@/lib/etapas";
import { formatoPesos } from "@/lib/dinero";
import { normalizarNombre } from "@/lib/importacion/texto";

export const dynamic = "force-dynamic";

interface Fila {
  id: number;
  numero: number;
  folio_original: string | null;
  cliente: string | null;
  descripcion: string;
  etapa: string;
  total_centavos: number | null;
  entrega_estimada: string | null;
  avisos: number;
}

export default async function Proyectos({ searchParams }: { searchParams: Promise<{ q?: string; etapa?: string }> }) {
  const usuario = await requerirUsuario();
  const { q = "", etapa = "" } = await searchParams;
  const db = base();
  const todas = db
    .prepare(`
      SELECT p.id, p.numero, p.folio_original, c.nombre AS cliente, p.descripcion, p.etapa,
             p.total_centavos, p.entrega_estimada,
             (SELECT count(*) FROM avisos_importacion a
               WHERE a.numero = p.numero AND a.hoja = p.hoja_origen AND a.tipo <> 'fecha') AS avisos
      FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id
      ORDER BY p.numero DESC, p.id DESC`)
    .all() as unknown as Fila[];

  const porAprobar = db.prepare(`
      SELECT d.id, p.numero, c.nombre AS cliente, d.total_centavos FROM documentos d
      JOIN proyectos p ON p.id = d.proyecto_id LEFT JOIN clientes c ON c.id = p.cliente_id
      WHERE d.tipo = 'cotizacion' AND d.estado = 'en_revision' ORDER BY d.id`)
    .all() as Array<{ id: number; numero: number; cliente: string | null; total_centavos: number | null }>;
  const busqueda = normalizarNombre(q);
  const coinciden = todas.filter((p) =>
    !busqueda ||
    String(p.numero).includes(busqueda) ||
    normalizarNombre(`${p.cliente ?? ""} ${p.descripcion}`).includes(busqueda),
  );
  const conteo = new Map<string, number>();
  for (const p of coinciden) conteo.set(p.etapa, (conteo.get(p.etapa) ?? 0) + 1);
  const lista = etapa ? coinciden.filter((p) => p.etapa === etapa) : coinciden;
  const enlace = (e: string) => `/?${new URLSearchParams({ ...(q ? { q } : {}), ...(e ? { etapa: e } : {}) })}`;

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6">
        {porAprobar.length > 0 && (
          <section className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <h2 className="font-medium text-amber-950">
              {usuario.rol === "dueno" ? "Esperan tu aprobación" : "Con Omar para aprobar"} ({porAprobar.length})
            </h2>
            <ul className="mt-1 text-sm">
              {porAprobar.map((c) => (
                <li key={c.id}><Link href={`/cotizaciones/${c.id}`} className="underline-offset-2 hover:underline">
                  {c.numero} · {c.cliente ?? "Sin cliente"} · {formatoPesos(c.total_centavos ?? 0)}
                </Link></li>
              ))}
            </ul>
          </section>
        )}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Proyectos</h1>
          <div className="flex items-center gap-4">
            <p className="text-sm text-veta">{lista.length} de {todas.length}</p>
            <Link href="/proyectos/nuevo" className="rounded-md bg-pacific px-4 py-2 text-sm font-medium text-white hover:bg-pacific-oscuro">+ Proyecto</Link>
          </div>
        </div>

        <form className="mb-4" role="search">
          {etapa && <input type="hidden" name="etapa" value={etapa} />}
          <input name="q" defaultValue={q} placeholder="Buscar por folio, cliente o mueble"
            className="w-full rounded-lg border border-linea bg-white px-4 py-3 text-base shadow-sm" />
        </form>

        <div className="sin-barra -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 text-sm">
          <Link href={enlace("")} className={`shrink-0 rounded-full border px-3 py-1.5 ${!etapa ? "border-tinta bg-tinta text-white" : "border-linea bg-white"}`}>
            Todos · {coinciden.length}
          </Link>
          {Object.entries(ETAPAS).filter(([e]) => conteo.has(e)).map(([e, info]) => (
            <Link key={e} href={enlace(e)}
              className={`shrink-0 rounded-full border px-3 py-1.5 ${etapa === e ? "border-tinta bg-tinta text-white" : "border-linea bg-white"}`}>
              {info.nombre} · {conteo.get(e)}
            </Link>
          ))}
        </div>

        {lista.length === 0 ? (
          <p className="rounded-lg border border-dashed border-linea p-8 text-center text-veta">
            No hay proyectos con esa búsqueda.
          </p>
        ) : (
          <ul className="divide-y divide-linea overflow-hidden rounded-xl border border-linea bg-white">
            {lista.map((p) => (
              <li key={p.id}>
                <Link href={`/proyectos/${p.id}`} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 px-4 py-3 hover:bg-papel">
                  <span className="tabular-nums text-sm font-semibold text-pacific">{p.folio_original ?? p.numero}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.cliente ?? "Sin cliente"}</span>
                    <span className="block truncate text-sm text-veta">{p.descripcion || "Sin descripción"}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1 text-right">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${ETAPAS[p.etapa]?.clase ?? ""}`}>{ETAPAS[p.etapa]?.nombre ?? p.etapa}</span>
                    <span className="text-sm tabular-nums">{p.total_centavos != null ? formatoPesos(p.total_centavos) : "—"}</span>
                    {p.avisos > 0 && <span className="text-xs text-pacific">Revisar ({p.avisos})</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
