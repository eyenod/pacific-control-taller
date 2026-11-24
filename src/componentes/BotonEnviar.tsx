"use client";

import { useFormStatus } from "react-dom";

export function BotonEnviar({ texto, pendiente }: { texto: string; pendiente: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="w-full rounded-md bg-pacific py-3 font-medium text-white hover:bg-pacific-oscuro disabled:opacity-60">
      {pending ? pendiente : texto}
    </button>
  );
}
