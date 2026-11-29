/**
 * Lista de precios. Omar la mantiene (Configuración) o se importa de su hoja de Google
 * ("Lista de precios fin de 2026"). Los precios base ya llevan margen para alzas del proveedor.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorDeFlujo } from "./cotizacion/documentos.ts";
import { valorCelda } from "./importacion/maestro.ts";
import { redondearMitadArriba, type Centavos } from "./dinero.ts";
import type { Usuario } from "./sesion.ts";

export interface Precio {
  id: number;
  categoria: string;
  nombre: string;
  precio_centavos: Centavos;
}

export function listaDePrecios(db: DatabaseSync): Precio[] {
  return db.prepare("SELECT id, categoria, nombre, precio_centavos FROM precios WHERE activo = 1 ORDER BY categoria, nombre").all() as unknown as Precio[];
}

export function guardarPrecio(db: DatabaseSync, p: { id?: number; categoria: string; nombre: string; precio: Centavos | null }, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar cambia la lista de precios.");
  if (!p.nombre.trim()) throw new ErrorDeFlujo("Falta el nombre del material.");
  if (p.precio === null || p.precio < 0) throw new ErrorDeFlujo("Revisa el precio.");
  if (p.id) db.prepare("UPDATE precios SET categoria = ?, nombre = ?, precio_centavos = ?, actualizado_en = datetime('now') WHERE id = ?").run(p.categoria.trim(), p.nombre.trim(), p.precio, p.id);
  else db.prepare("INSERT INTO precios (categoria, nombre, precio_centavos) VALUES (?, ?, ?)").run(p.categoria.trim(), p.nombre.trim(), p.precio);
}

export function quitarPrecio(db: DatabaseSync, id: number, actor: Usuario) {
  if (actor.rol !== "dueno") throw new ErrorDeFlujo("Solo Omar cambia la lista de precios.");
  db.prepare("UPDATE precios SET activo = 0 WHERE id = ?").run(id);
}

export interface LecturaLista {
  precios: Array<{ categoria: string; nombre: string; precio: Centavos }>;
  avisos: string[];
}

/**
 * La hoja trae renglones de categoría (las tres celdas con el mismo texto, o la 2 y 3 iguales
 * describiendo el material) y renglones de producto con precio en la tercera columna.
 */
export function leerListaDePrecios(filas: unknown[][]): LecturaLista {
  const r: LecturaLista = { precios: [], avisos: [] };
  let categoria = "";
  let detalle = "";
  filas.forEach((f, i) => {
    const [a, b, c] = [0, 1, 2].map((j) => valorCelda(f?.[j]));
    const ta = String(a ?? "").trim();
    const tb = String(b ?? "").trim();
    if (!ta && !tb && (c === null || c === undefined || c === "")) return;
    if (typeof c === "number") {
      const nombre = ta === tb || !tb ? ta : `${ta} ${tb}`;
      r.precios.push({ categoria, nombre: detalle && ta === categoria ? `${nombre} (${detalle})` : nombre, precio: redondearMitadArriba(c * 100) });
      return;
    }
    if (typeof c === "string" && ta && c.trim() !== ta && c.trim() === tb) {
      // Encabezado con detalle: "TRIPLAY | ROSA MORADA - PAROTA - ENCINO | ROSA MORADA - PAROTA - ENCINO"
      categoria = ta;
      detalle = tb.toLowerCase();
      return;
    }
    if ((typeof c === "string" && c.trim() === ta) || c === null || c === undefined || c === "") {
      if (typeof c === "string" && c.trim() === ta) { categoria = ta; detalle = ""; return; }
    }
    r.avisos.push(`Renglón ${i + 1} (${ta || tb}): no tiene un precio válido; no se importó.`);
  });
  return r;
}

export function importarLista(db: DatabaseSync, lectura: LecturaLista) {
  db.exec("BEGIN");
  try {
    db.exec("UPDATE precios SET activo = 0");
    const ins = db.prepare("INSERT INTO precios (categoria, nombre, precio_centavos) VALUES (?, ?, ?)");
    for (const p of lectura.precios) ins.run(p.categoria, p.nombre, p.precio);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** Cómo aparece en el buscador y en la cotización: "KIT BARNIZ GALON", "BISAGRA DE CAZOLETA". */
export function etiquetaPrecio(p: Pick<Precio, "categoria" | "nombre">): string {
  const primera = p.categoria.split(/\s+/)[0]?.toLowerCase() ?? "";
  if (!p.categoria || p.categoria === "HERRAJES" || p.nombre.toLowerCase().includes(primera)) return p.nombre;
  return `${p.categoria} ${p.nombre}`;
}
