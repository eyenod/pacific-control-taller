import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { guardarPrecio, importarLista, leerListaDePrecios, listaDePrecios } from "@/lib/precios";

// Misma forma que la hoja "Lista de precios fin de 2026" (precios de ejemplo).
const HOJA = [
  ["TRIPLAY", "MADERA A - MADERA B", "MADERA A - MADERA B"],
  ["TRIPLAY", "18mm", 870],
  ["TRIPLAY", "6mm", 450],
  ["HERRAJES", "HERRAJES", "HERRAJES"],
  ["BISAGRA DE CAZOLETA", "BISAGRA DE CAZOLETA", 58],
  ["KIT BARNIZ", "KIT BARNIZ", "KIT BARNIZ"],
  ["GALON", "GALON", 1720],
  ["0.5 LTS", "0.5 LTS", { formula: "C7*B8", result: { error: "#VALUE!" } }],
];

describe("lista de precios", () => {
  it("lee categorías y productos, y avisa lo que no tiene precio", () => {
    const r = leerListaDePrecios(HOJA);
    expect(r.precios).toEqual([
      { categoria: "TRIPLAY", nombre: "TRIPLAY 18mm (madera a - madera b)", precio: 87000 },
      { categoria: "TRIPLAY", nombre: "TRIPLAY 6mm (madera a - madera b)", precio: 45000 },
      { categoria: "HERRAJES", nombre: "BISAGRA DE CAZOLETA", precio: 5800 },
      { categoria: "KIT BARNIZ", nombre: "GALON", precio: 172000 },
      { categoria: "KIT BARNIZ", nombre: "0.5 LTS", precio: 86000 }, // galón × 0.5
    ]);
    expect(r.avisos).toEqual([]);
  });

  it("al reimportar reemplaza la lista; solo Omar edita", () => {
    const db = abrirBase(":memory:");
    importarLista(db, leerListaDePrecios(HOJA));
    importarLista(db, leerListaDePrecios(HOJA));
    expect(listaDePrecios(db)).toHaveLength(5);
    expect(() => guardarPrecio(db, { categoria: "X", nombre: "Y", precio: 1 }, { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" })).toThrow(/Omar/);
  });
});
