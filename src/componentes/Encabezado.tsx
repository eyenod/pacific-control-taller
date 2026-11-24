import Link from "next/link";
import type { Usuario } from "@/lib/sesion";

export function Encabezado({ usuario }: { usuario: Usuario }) {
  return (
    <header className="sticky top-0 z-10 border-b border-linea bg-papel/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3 sm:gap-4">
        <Link href="/" aria-label="Inicio">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/pacific-woodworks-rojo.svg" alt="Pacific Woodworks" className="h-6 w-auto sm:h-7" />
        </Link>
        <nav className="flex gap-1 text-sm">
          <Link href="/" className="rounded-md px-2 py-2 hover:bg-linea sm:px-3">Proyectos</Link>
          <Link href="/semaforo" className="rounded-md px-2 py-2 hover:bg-linea sm:px-3">Semáforo</Link>
          <Link href="/reporte" className="hidden rounded-md px-3 py-2 hover:bg-linea sm:inline-block">Reporte</Link>
          <Link href="/importacion" className="hidden rounded-md px-3 py-2 hover:bg-linea sm:inline-block">Histórico</Link>
          <Link href="/configuracion" className="hidden rounded-md px-3 py-2 hover:bg-linea sm:inline">Configuración</Link>
        </nav>
        <form action="/salir" method="post" className="ml-auto flex items-center gap-3 text-sm">
          <span className="hidden text-veta sm:inline">{usuario.nombre}</span>
          <button className="rounded-md px-3 py-2 text-veta hover:bg-linea">Salir</button>
        </form>
      </div>
    </header>
  );
}
