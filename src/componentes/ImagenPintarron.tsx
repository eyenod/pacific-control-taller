"use client";

import { useState } from "react";

export interface DatosImagen {
  titulo: string;
  subtitulo: string;
  color: "verde" | "amarillo" | "rojo";
  encabezados: string[];
  filas: Array<{ celdas: string[]; color?: "verde" | "amarillo" | "rojo" }>;
  nota?: string;
  archivo: string; // nombre del PNG
}

const COLORES = { verde: "#1f9d55", amarillo: "#e0a100", rojo: "#bb1616" };
const ANCHO = 1600;
const ALTO = 900;

/** Dibuja la imagen horizontal, con letra grande, para copiarla al pintarrón desde el celular. */
function dibujar(d: DatosImagen): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = ANCHO;
  c.height = ALTO;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, ANCHO, ALTO);
  g.fillStyle = COLORES[d.color];
  g.fillRect(0, 0, ANCHO, 18);

  g.fillStyle = "#1f1b17";
  g.font = "bold 54px system-ui, sans-serif";
  g.fillText(d.titulo, 60, 100);
  g.font = "32px system-ui, sans-serif";
  g.fillStyle = "#5c5146";
  g.fillText(d.subtitulo, 60, 150);
  g.beginPath();
  g.arc(ANCHO - 100, 90, 42, 0, Math.PI * 2);
  g.fillStyle = COLORES[d.color];
  g.fill();

  const columnas = d.encabezados.length;
  const anchos = columnas === 6 ? [130, 230, 390, 220, 130, 380] : Array(columnas).fill((ANCHO - 120) / columnas);
  let y = 220;
  g.font = "bold 26px system-ui, sans-serif";
  g.fillStyle = "#7a6a58";
  let x = 60;
  d.encabezados.forEach((e, i) => { g.fillText(e.toUpperCase(), x, y); x += anchos[i]; });
  y += 18;
  g.fillStyle = "#e4dbcf";
  g.fillRect(60, y, ANCHO - 120, 3);

  const maximo = 10;
  const alto = Math.min(58, Math.floor((ALTO - y - 90) / Math.min(maximo, Math.max(1, d.filas.length))));
  g.font = `${Math.min(34, alto - 16)}px system-ui, sans-serif`;
  d.filas.slice(0, maximo).forEach((f) => {
    y += alto;
    x = 60;
    if (f.color) {
      g.fillStyle = COLORES[f.color];
      g.fillRect(40, y - alto + 18, 8, alto - 14);
    }
    f.celdas.forEach((t, i) => {
      g.fillStyle = i === 0 ? "#bb1616" : "#1f1b17";
      let texto = t;
      while (g.measureText(texto).width > anchos[i] - 20 && texto.length > 3) texto = `${texto.slice(0, -2)}…`;
      g.fillText(texto, x, y);
      x += anchos[i];
    });
  });
  if (d.filas.length > maximo) {
    y += alto;
    g.fillStyle = "#7a6a58";
    g.fillText(`+ ${d.filas.length - maximo} más`, 60, y);
  }
  if (d.filas.length === 0) {
    g.fillStyle = "#7a6a58";
    g.fillText("Sin trabajos en este periodo", 60, y + 70);
  }
  g.font = "24px system-ui, sans-serif";
  g.fillStyle = "#7a6a58";
  g.fillText(d.nota ?? "Pacific Woodworks · Control del taller", 60, ALTO - 40);
  return c;
}

export function ImagenPintarron({ datos }: { datos: DatosImagen }) {
  const [mensaje, setMensaje] = useState("");
  const blob = () => new Promise<Blob>((ok) => dibujar(datos).toBlob((b) => ok(b!), "image/png"));

  async function descargar() {
    const url = URL.createObjectURL(await blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = datos.archivo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function compartir() {
    const archivo = new File([await blob()], datos.archivo, { type: "image/png" });
    if (navigator.canShare?.({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], title: datos.titulo });
      } catch {
        /* la persona cerró el menú */
      }
    } else {
      await descargar();
      setMensaje("Este equipo no puede adjuntar la imagen a WhatsApp directo: ya se descargó, envíala desde WhatsApp.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={descargar} className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">Descargar imagen</button>
      <button type="button" onClick={compartir} className="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-700">Compartir por WhatsApp</button>
      {mensaje && <p className="w-full text-sm text-veta">{mensaje}</p>}
    </div>
  );
}

/** Vista previa de la imagen en pantalla (para revisar antes de mandarla). */
export function VistaPreviaImagen({ datos }: { datos: DatosImagen }) {
  const [src, setSrc] = useState<string | null>(null);
  return (
    <div>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="Imagen para el pintarrón" className="w-full rounded-lg border border-linea" />
      ) : (
        <button type="button" onClick={() => setSrc(dibujar(datos).toDataURL("image/png"))} className="text-sm underline">Ver cómo queda la imagen</button>
      )}
    </div>
  );
}
