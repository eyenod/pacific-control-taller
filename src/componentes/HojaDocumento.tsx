/**
 * Hoja tamaño carta para todos los documentos que salen al cliente
 * (cotización, contrato, recibos, propuesta). Lleva la rueda de Pacific como marca de agua.
 * Se usa <img> y no imagen de fondo para que también salga al imprimir o guardar PDF.
 */
export function HojaDocumento({ children, borrador = false, continua = false }: {
  children: React.ReactNode;
  borrador?: boolean;
  /** Documentos de varias hojas (contrato): la hoja crece y, al imprimir, la marca de agua se repite en cada página. */
  continua?: boolean;
}) {
  const alto = continua ? "hoja-continua min-h-[279mm] print:min-h-0 print:py-0" : "h-[279mm] overflow-hidden";
  // En pantalla va centrada en la primera hoja; al imprimir un documento largo, "fixed" la repite en cada página.
  const posicion = continua ? "absolute top-[140mm] print:fixed print:top-1/2" : "absolute top-1/2";
  return (
    <article className={`relative mx-auto ${alto} w-full max-w-[216mm] bg-white px-[18mm] py-[16mm] text-[11pt] leading-relaxed shadow-sm print:max-w-none print:shadow-none`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/marca/pacific-rueda-rojo.svg"
        alt=""
        aria-hidden="true"
        className={`pointer-events-none ${posicion} left-1/2 w-[150mm] -translate-x-1/2 -translate-y-1/2 opacity-[0.05] select-none`}
      />
      {borrador && (
        <p aria-hidden="true"
          className={`pointer-events-none ${continua ? "absolute top-[120mm] print:fixed print:top-[42%]" : "absolute top-[42%]"} inset-x-0 -rotate-12 text-center text-5xl font-semibold tracking-wide text-pacific/15 select-none`}>
          BORRADOR · SIN APROBAR
        </p>
      )}
      <div className="relative">{children}</div>
    </article>
  );
}
