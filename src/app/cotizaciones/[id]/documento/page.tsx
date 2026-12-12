import Link from "next/link";
import { esExterno } from "@/lib/externos";
import { notFound, redirect } from "next/navigation";
import { base, parametro } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { documento, folioDeCotizacion } from "@/lib/cotizacion/documentos";
import type { ResultadoCotizacion } from "@/lib/cotizacion/motor";
import { entradaDeOpcion, nombresOpciones, resultadosPorOpcion, tieneOpciones } from "@/lib/cotizacion/opciones";
import type { DatosCotizacion } from "@/lib/cotizacion/documentos";
import { formatoPesos } from "@/lib/dinero";
import { fechaLarga, hoyEnTaller, sumarDias } from "@/lib/fechas";
import { montoEnLetra } from "@/lib/letra";
import { BotonImprimir } from "@/componentes/BotonImprimir";
import { HojaDocumento } from "@/componentes/HojaDocumento";

export const dynamic = "force-dynamic";

/**
 * Documento para el cliente. Reglas de Omar (26 nov) y Leska (29 nov):
 *  - Un solo mueble, o menos de $60,000: desglose en tabla de precios, como su plantilla.
 *  - Varios muebles "en bulto" desde $60,000: PROYECTO, solo inversión total; el detalle va en la presentación.
 *  - Con opciones de material: desglose comparativo (cada opción con su tabla y su total).
 * Se puede cambiar a mano con ?modo=desglose o ?modo=totales.
 */
function TablaDesglose({ r, d }: { r: ResultadoCotizacion; d: DatosCotizacion }) {
  const fuera = (n: number | undefined) => (n ?? 0) > 0;
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="border-b-2 border-tinta text-left text-xs uppercase tracking-widest text-veta">
          <th className="py-2 font-normal">Cant.</th><th className="py-2 font-normal">Descripción</th>
          <th className="py-2 text-right font-normal">Precio unidad</th><th className="py-2 text-right font-normal">Total</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {r.lineas.map((l, i) => (
          <tr key={i} className="border-b border-linea">
            <td className="py-1.5">{l.cantidad}</td><td className="py-1.5">{l.descripcion}</td>
            <td className="py-1.5 text-right">{formatoPesos(l.precioUnitario)}</td><td className="py-1.5 text-right">{formatoPesos(l.importe)}</td>
          </tr>
        ))}
        <tr className="font-medium"><td /><td className="py-1.5">Total de materiales</td><td /><td className="py-1.5 text-right">{formatoPesos(r.materiales)}</td></tr>
        <tr><td /><td className="py-1">Consumibles</td><td className="py-1 text-right">{d.consumiblesPct} %</td><td className="py-1 text-right">{formatoPesos(r.consumibles)}</td></tr>
        <tr><td /><td className="py-1">Gastos administrativos</td><td className="py-1 text-right">{d.administrativosPct} %</td><td className="py-1 text-right">{formatoPesos(r.administrativos)}</td></tr>
        {fuera(d.diseno) && <tr><td /><td className="py-1">Diseño</td><td /><td className="py-1 text-right">{formatoPesos(d.diseno!)}</td></tr>}
        {fuera(d.visitas) && <tr><td /><td className="py-1">Visitas a tiendas</td><td /><td className="py-1 text-right">{formatoPesos(d.visitas!)}</td></tr>}
        {fuera(d.instalacion) && <tr><td /><td className="py-1">Instalación</td><td /><td className="py-1 text-right">{formatoPesos(d.instalacion!)}</td></tr>}
        {fuera(d.manoDeObra) && <tr><td /><td className="py-1">Mano de obra</td><td /><td className="py-1 text-right">{formatoPesos(d.manoDeObra!)}</td></tr>}
      </tbody>
    </table>
  );
}

function Totales({ r, iva, etiqueta }: { r: ResultadoCotizacion; iva: number; etiqueta: string }) {
  return (
    <dl className="ml-auto mt-4 w-72 space-y-1 text-sm tabular-nums">
      <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatoPesos(r.subtotal)}</dd></div>
      {r.descuento > 0 && <div className="flex justify-between"><dt>Descuento</dt><dd>−{formatoPesos(r.descuento)}</dd></div>}
      <div className="flex justify-between"><dt>IVA ({iva} %)</dt><dd>{formatoPesos(r.iva)}</dd></div>
      {r.envio > 0 && <div className="flex justify-between"><dt>Maniobras y envío</dt><dd>{formatoPesos(r.envio)}</dd></div>}
      <div className="flex justify-between border-t-2 border-pacific pt-2 text-base font-semibold"><dt>{etiqueta}</dt><dd>{formatoPesos(r.total)}</dd></div>
    </dl>
  );
}

export default async function DocumentoCotizacion({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modo?: string }>;
}) {
  await requerirUsuario();
  const { id } = await params;
  const { modo } = await searchParams;
  const db = base();
  const d = documento(db, Number(id));
  if (!d) notFound();
  // Hecho fuera de la app: el documento es el archivo original.
  if (esExterno(d.datos)) redirect(`/archivos/${d.datos.externo.archivo}`);
  const p = db.prepare("SELECT p.numero, p.descripcion, c.nombre AS cliente, c.telefono FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?")
    .get(d.proyecto_id) as { numero: number; descripcion: string; cliente: string | null; telefono: string | null };
  const nombres = nombresOpciones(d.datos);
  const conOpciones = tieneOpciones(d.datos);
  const porOpcion = resultadosPorOpcion(d.datos);
  const vigente = d.datos.opcionElegida ?? 0;
  const r = porOpcion[vigente];
  const aprobada = d.estado === "aprobado" || d.estado === "enviado";
  const fecha = d.aprobado_en ? d.aprobado_en.slice(0, 10) : hoyEnTaller();
  const conceptoSinIva = r.subtotal;
  const umbralDesglose = Number(parametro(db, "umbral_desglose"));
  const esProyecto = !conOpciones && Boolean(d.datos.variosMuebles) && r.total >= umbralDesglose;
  const desglose = modo === "desglose" ? true : modo === "totales" ? false : !esProyecto;


  return (
    <div className="min-h-dvh bg-stone-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[216mm] flex-wrap items-center gap-3 px-4 print:hidden">
        <Link href={`/cotizaciones/${d.id}`} className="text-sm text-veta hover:text-tinta">← Volver</Link>
        <span className="text-sm text-veta">{conOpciones ? "Comparativo de opciones." : esProyecto ? "Proyecto (varios muebles): solo inversión total." : "Cotización con desglose."}</span>
        <Link href={desglose ? "?modo=totales" : "?modo=desglose"} className="text-sm underline">{desglose ? "Mostrar solo totales" : "Mostrar desglose"}</Link>
        <BotonImprimir />
      </div>

      <HojaDocumento borrador={!aprobada && d.estado !== "enviado"} continua={conOpciones}>
        <header className="flex items-start justify-between border-b-2 border-pacific pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-12" />
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-veta">{esProyecto && !desglose ? "Proyecto" : "Cotización"}</p>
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

        <h2 className="mt-8 text-lg font-semibold">{p.descripcion}</h2>
        {d.datos.notas && <p className="mt-1 whitespace-pre-line text-sm text-veta">{d.datos.notas}</p>}

        {conOpciones ? (
          <>
            <table className="mt-5 w-full text-sm tabular-nums">
              <thead><tr className="border-b-2 border-tinta text-left text-xs uppercase tracking-widest text-veta">
                <th className="py-2 font-normal">Opción</th><th className="py-2 text-right font-normal">Materiales</th>
                <th className="py-2 text-right font-normal">Subtotal</th><th className="py-2 text-right font-normal">Total</th>
              </tr></thead>
              <tbody>
                {porOpcion.map((o, i) => (
                  <tr key={i} className={`border-b border-linea ${d.datos.opcionElegida === i ? "font-semibold" : ""}`}>
                    <td className="py-2">{nombres[i]}{d.datos.opcionElegida === i ? " · elegida" : ""}</td>
                    <td className="py-2 text-right">{formatoPesos(o.materiales)}</td>
                    <td className="py-2 text-right">{formatoPesos(o.subtotal)}</td>
                    <td className="py-2 text-right">{formatoPesos(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {porOpcion.map((o, i) => (
              <section key={i} className="mt-8 break-inside-avoid-page">
                <h3 className="font-semibold text-pacific">{nombres[i]}</h3>
                <TablaDesglose r={o} d={entradaDeOpcion(d.datos, i)} />
                <Totales r={o} iva={d.datos.ivaPct} etiqueta="Total" />
              </section>
            ))}
          </>
        ) : (
          <>
            {desglose ? <TablaDesglose r={r} d={d.datos} /> : (
              <p className="mt-5 rounded-lg bg-papel p-4 text-sm">El detalle de cada mueble, materiales y acabados se presenta en la propuesta del proyecto.</p>
            )}
            <Totales r={r} iva={d.datos.ivaPct} etiqueta={esProyecto && !desglose ? "Inversión total" : "Total"} />
          </>
        )}
        {(!conOpciones || d.datos.opcionElegida != null) && <p className="mt-2 text-right text-xs text-veta">({montoEnLetra(r.total)})</p>}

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

        <footer className="mt-16 border-t border-linea pt-3 text-xs text-veta">
          Pacific Woodworks · Mobiliario a medida
        </footer>
      </HojaDocumento>
    </div>
  );
}
