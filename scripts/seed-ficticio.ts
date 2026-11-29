/**
 * Llena data/pacific.db con proyectos FICTICIOS para desarrollo y demos.
 * Pasa por el mismo lector del maestro que los datos reales, así las demos prueban el importador.
 */
import { abrirBase } from "../src/lib/db/index.ts";
import { leerHojaMaestro } from "../src/lib/importacion/maestro.ts";
import { guardarImportacion } from "../src/lib/importacion/guardar.ts";
import { asegurarUsuarios, type Usuario } from "../src/lib/sesion.ts";
import { abrirBorrador, aprobar, crearProyecto, documento, enviarARevision, guardarBorrador } from "../src/lib/cotizacion/documentos.ts";
import { importarLista } from "../src/lib/precios.ts";
import { agregarFotosEspacio, crearProspecto, marcarCotizacionEnviada, registrarContacto } from "../src/lib/prospectos.ts";
import { abrirBorradorContrato, contrato, guardarContrato, guardarProveedor } from "../src/lib/contratos/documentos.ts";

const NOMBRES = [
  "Lucía Arena", "Marco Duna", "Sofía Brisa", "Tomás Coral", "Valeria Ola", "Iván Faro",
  "Renata Palma", "Diego Marea", "Paula Concha", "Andrés Bahía", "Elena Velero", "Hugo Malecón",
];
const MUEBLES = [
  "Cocina integral", "Clóset de 3 puertas", "Mesa de comedor de parota", "Credenza", "Puerta principal",
  "Librero", "Cama con cabecera", "Vanity de baño", "Barra de cocina", "Repisas flotantes",
];
const MESES = ["Agosto", "Septiembre", "Octubre", "Noviembre"];

const filas: unknown[][] = [
  ["# CONTRATO", "NOMBRE", "FECHA DE COTIZACION", "DESCRIPCION", "FECHA DE ANTICIPO", "TOTAL A PAGAR",
   "CANT. DE ANTICIPO", "FECHA DE ENTREGA ESTIMADA", "FECHA DE ENTREGA FINAL", "Comissiones", null],
];
const colores: Array<string | null> = [null];
let folio = 9001; // rango que nunca usará Pacific
let semilla = 7;
const azar = (n: number) => ((semilla = (semilla * 9301 + 49297) % 233280), Math.floor((semilla / 233280) * n));

MESES.forEach((mes, m) => {
  filas.push([mes.toUpperCase()]);
  colores.push(null);
  for (let k = 0; k < 6; k++) {
    const total = (25 + azar(300)) * 1000;
    const dia = 1 + azar(27);
    const mesNum = 8 + m;
    const avance = m + azar(2); // los meses viejos van más avanzados
    const anticipo = avance >= 1 ? Math.round(total * 0.6) : null;
    const entregado = avance >= 3;
    filas.push([
      String(folio++),
      NOMBRES[azar(NOMBRES.length)],
      `${dia}/${mesNum}/2026`,
      MUEBLES[azar(MUEBLES.length)],
      anticipo ? `${Math.min(dia + 3, 28)}/${mesNum}/2026` : null,
      total,
      anticipo,
      anticipo ? `${Math.min(dia + 3, 28)}/${Math.min(mesNum + 2, 12)}/2026` : null,
      entregado ? `${Math.min(dia + 1, 28)}/${Math.min(mesNum + 2, 12)}/2026` : null,
      entregado ? Math.round(total * 0.03) : null,
      azar(10) === 0 ? "pausado por el cliente" : null,
    ]);
    colores.push(entregado ? "FF00FF00" : anticipo ? "FFFFFF00" : null);
  }
});

// Algunas mañas del Excel real, para que la demo muestre la pantalla de revisión.
filas.push(
  ["9010", "Clara Muelle", "2/11/2026", "Buró", null, "ver nota: falta medir", null, null, null, null, null],
  ["924", "Nico Arrecife", "3 de nov", "Banca exterior", "5/11/2026", 18000, 25000, null, null, null, null],
  ["9025", null, null, null, null, null, null, null, null, null, null],
);
colores.push("FFFF0000", null, null);

const db = abrirBase();
const resumen = guardarImportacion(db, [leerHojaMaestro(filas, "ficticio 2026", 2026, colores)]);
// Usuarios de desarrollo. En el servidor real las claves vienen de variables de entorno.
asegurarUsuarios(db, {
  omar: process.env.PACIFIC_CLAVE_OMAR || "taller-demo",
  leska: process.env.PACIFIC_CLAVE_LESKA || "taller-demo",
});
console.log(`Datos ficticios listos: ${resumen.proyectos} proyectos, ${resumen.clientes} clientes.`);
console.log("Por etapa:", resumen.porEtapa);

// Dos cotizaciones de ejemplo: una aprobada y otra esperando a Omar.
const omar = db.prepare("SELECT id, usuario, nombre, rol FROM usuarios WHERE usuario = 'omar'").get() as unknown as Usuario;
const leska = db.prepare("SELECT id, usuario, nombre, rol FROM usuarios WHERE usuario = 'leska'").get() as unknown as Usuario;
function ejemplo(cliente: string, mueble: string, materiales: Array<[string, number, number]>, manoDeObra: number, quien: Usuario) {
  const pid = crearProyecto(db, { cliente, descripcion: mueble, tipo: "mediano" }, leska);
  agregarFotosEspacio(db, pid, ["muestra/espacio-1.jpg", "muestra/espacio-2.jpg"], leska);
  const id = abrirBorrador(db, pid, leska);
  guardarBorrador(db, id, {
    ...documento(db, id)!.datos,
    materiales: materiales.map(([descripcion, cantidad, pesos]) => ({ descripcion, cantidad, precioUnitario: pesos * 100 })),
    manoDeObra: manoDeObra * 100,
    instalacion: 150000,
    notas: "Acabado en laca mate. Incluye instalación en sitio.",
  }, leska);
  enviarARevision(db, id, leska);
  if (quien === omar) aprobar(db, id, omar);
}
ejemplo("Mónica Atardecer", "Credenza de parota 160 cm", [["Triplay de parota 18 mm", 3, 1850], ["Parota sólida (pie tablón)", 22, 145], ["Correderas de cierre lento", 4, 390], ["Laca mate", 2.5, 620]], 9500, omar);
ejemplo("Rafael Estero", "Clóset con puertas corredizas", [["Triplay de pino 18 mm", 6, 980], ["Riel y herrajes corredizos", 2, 1450], ["Jaladeras", 4, 180]], 12000, leska);
console.log("Cotizaciones de ejemplo: 1 aprobada, 1 esperando a Omar.");

// Datos de Pacific FICTICIOS para desarrollo (los reales los captura Omar en Configuración).
guardarProveedor(db, { representante: "Representante Ficticio", rfc: "XAXX010101000", domicilio: "Av. Ejemplo 100, Col. Centro, Puerto Vallarta, Jalisco", telefono: "322 000 0000", correo: "demo@ejemplo.com" }, omar);
// Contrato en borrador sobre la cotización aprobada de la credenza.
const credenza = db.prepare("SELECT id FROM proyectos WHERE descripcion LIKE 'Credenza de parota%'").get() as { id: number };
const cid = abrirBorradorContrato(db, credenza.id, leska);
guardarContrato(db, cid, contrato(db, cid)!.datos, "Calle Ficticia 45, Col. Demo, Puerto Vallarta, Jalisco", leska);
console.log("Contrato de ejemplo en borrador.");

// Prospectos para que el tablero tenga algo que mostrar.
const nuevo = crearProspecto(db, { cliente: "Sara Oleaje", telefono: "322 100 2000", descripcion: "Vanity de baño", canal: "instagram", responsableId: leska.id }, leska);
db.prepare("UPDATE proyectos SET creado_en = datetime('now', '-50 minutes') WHERE id = ?").run(nuevo);
const vencido = crearProspecto(db, { cliente: "Pablo Médano", telefono: "322 300 4000", descripcion: "Puerta principal", canal: "llamada", responsableId: omar.id,
  siguientePaso: "Visita para medir", siguienteFecha: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10) }, leska);
registrarContacto(db, vencido, leska);
// La cotización aprobada se mandó hace 5 días: toca el seguimiento del día 4.
const aprobada = db.prepare("SELECT id FROM documentos WHERE tipo = 'cotizacion' AND estado = 'aprobado' LIMIT 1").get() as { id: number } | undefined;
if (aprobada) {
  const pid = (db.prepare("SELECT proyecto_id FROM documentos WHERE id = ?").get(aprobada.id) as { proyecto_id: number }).proyecto_id;
  const tieneContrato = db.prepare("SELECT 1 FROM documentos WHERE proyecto_id = ? AND tipo = 'contrato'").get(pid);
  if (!tieneContrato) {
    marcarCotizacionEnviada(db, aprobada.id, leska);
    db.prepare("UPDATE documentos SET enviado_en = date('now', '-5 days') WHERE id = ?").run(aprobada.id);
  }
}
console.log("Prospectos de ejemplo listos.");

// Lista de precios de ejemplo (la real se importa en el servidor desde la hoja de Omar).
importarLista(db, { avisos: [], precios: [
  ["TRIPLAY", "TRIPLAY 18mm (parota)", 900], ["TRIPLAY", "TRIPLAY 6mm (parota)", 500], ["HERRAJES", "BISAGRA DE CAZOLETA", 60],
  ["HERRAJES", "(45CM) CORREDERA OCULTA", 300], ["KIT BARNIZ", "GALON", 1800], ["KIT LUZ LED", "5 MTS", 1900],
].map(([categoria, nombre, pesos]) => ({ categoria: String(categoria), nombre: String(nombre), precio: Number(pesos) * 100 })) });
