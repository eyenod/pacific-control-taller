/**
 * Hoja tamaño carta para todos los documentos que salen al cliente
 * (cotización, contrato, recibos, propuesta). Lleva la rueda de Pacific como marca de agua.
 * Se usa <img> y no imagen de fondo para que también salga al imprimir o guardar PDF.
 */
export function HojaDocumento({ children, borrador = false }: { children: React.ReactNode; borrador?: boolean }) {
  return (
    <article className="relative mx-auto h-[279mm] w-full max-w-[216mm] print:max-w-none overflow-hidden bg-white px-[18mm] py-[16mm] text-[11pt] leading-relaxed shadow-sm print:shadow-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/marca/pacific-rueda-rojo.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 w-[150mm] -translate-x-1/2 -translate-y-1/2 opacity-[0.05] select-none"
      />
      {borrador && (
        <p aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[42%] -rotate-12 text-center text-5xl tracking-wide font-semibold text-pacific/15 select-none">
          BORRADOR · SIN APROBAR
        </p>
      )}
      <div className="relative">{children}</div>
    </article>
  );
}
