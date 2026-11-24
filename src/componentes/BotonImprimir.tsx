"use client";

export function BotonImprimir() {
  return (
    <button onClick={() => window.print()} className="ml-auto rounded-md bg-pacific px-4 py-2 text-sm font-medium text-white hover:bg-pacific-oscuro">
      Imprimir o guardar PDF
    </button>
  );
}
