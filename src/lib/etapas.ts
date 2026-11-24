export const ETAPAS: Record<string, { nombre: string; clase: string }> = {
  prospecto: { nombre: "Prospecto", clase: "bg-stone-100 text-stone-700" },
  cotizado: { nombre: "Cotizado", clase: "bg-amber-100 text-amber-900" },
  apartado: { nombre: "Fecha apartada", clase: "bg-orange-100 text-orange-900" },
  contratado: { nombre: "Contratado", clase: "bg-sky-100 text-sky-900" },
  en_produccion: { nombre: "En producción", clase: "bg-emerald-100 text-emerald-900" },
  terminado: { nombre: "Terminado en taller", clase: "bg-teal-100 text-teal-900" },
  entregado: { nombre: "Entregado", clase: "bg-stone-200 text-stone-800" },
  cerrado: { nombre: "Cerrado", clase: "bg-stone-200 text-stone-600" },
  pausado: { nombre: "Pausado", clase: "bg-yellow-100 text-yellow-900" },
  cancelado: { nombre: "Cancelado", clase: "bg-red-50 text-red-800 line-through" },
};
