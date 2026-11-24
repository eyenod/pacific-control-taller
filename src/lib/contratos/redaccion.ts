/**
 * Redacción del contrato a partir de lo que se eligió en pantalla.
 * Base: machote de noviembre validado por Omar (contrato 1148.F).
 * Montos, letra, porcentajes y fechas se calculan; nadie los escribe a mano.
 *
 * Correcciones respecto al machote (para que Omar las vea):
 *  - El título dice CONTRATO, no COTIZACIÓN.
 *  - Una sola fecha límite de anticipo (el machote decía 11 en una parte y 12 en otra).
 *  - Montos siempre con dos decimales ($43,126.50, no $43,126.5).
 *  - "PROOVEDOR" → "PROVEEDOR".
 * Las cláusulas de tres pagos y de apartado son REDACCIÓN PROPUESTA hasta que Omar la apruebe.
 */
import { formatoPesos, porcentaje, repartir, type Centavos } from "../dinero.ts";
import { MESES, diaDeLaSemana, diasNaturales, fechaEntrega, fechaLarga, plazoEnTexto, sumarDias, type Fecha, type Plazo } from "../fechas.ts";
import { enteroALetras, montoEnLetra } from "../letra.ts";

export type Esquema = "60/40" | "50/30/20" | "personalizado";
export type FormaPago = "transferencia" | "mercado_pago" | "efectivo" | "terminal";
export type TipoEntrega = "con_instalacion" | "solo_entrega" | "fuera_vallarta";

export const FORMAS_PAGO: Record<FormaPago, string> = {
  transferencia: "Transferencia",
  mercado_pago: "Mercado Pago",
  efectivo: "Efectivo",
  terminal: "Terminal (tarjeta)",
};
const FORMA_EN_CONTRATO: Record<FormaPago, string> = {
  transferencia: "transferencia bancaria",
  mercado_pago: "pago a través de Mercado Pago",
  efectivo: "pago en efectivo",
  terminal: "pago con tarjeta en terminal",
};
export const TIPOS_ENTREGA: Record<TipoEntrega, string> = {
  con_instalacion: "Con instalación",
  solo_entrega: "Solo entrega",
  fuera_vallarta: "Instalación fuera de Vallarta",
};

export interface PartidaContrato {
  folioCotizacion: string; // "1148.F cot"
  titulo: string;
  descripcion: string;
  total: Centavos;
}

export interface DatosContrato {
  partidas: PartidaContrato[];
  esquema: Esquema;
  porcentajes: number[]; // solo cuenta en "personalizado"
  apartado: boolean;
  formaPago: FormaPago;
  plazo: Plazo;
  fechaFirma: Fecha;
  fechaLimiteAnticipo: Fecha;
  /** Solo Omar la cambia; si es null se usa la calculada. */
  entregaManual: { fecha: Fecha; motivo: string } | null;
  entrega: TipoEntrega;
  materialCliente: boolean;
  fase: number | null;
}

export interface Persona {
  nombre: string;
  domicilio: string;
}

export interface Proveedor extends Persona {
  representante: string;
  rfc: string;
  telefono: string;
  correo: string;
  ciudad: string; // "Puerto Vallarta, Jalisco"
}

export interface Pago {
  numero: number;
  concepto: string;
  pct: number;
  monto: Centavos;
  cuando: string;
}

export type Parrafo = string | { lista: string[] };
export interface Clausula {
  titulo: string;
  parrafos: Parrafo[];
  propuesta?: boolean;
}

export const PORCENTAJE_APARTADO = 20;

export function porcentajesDe(d: Pick<DatosContrato, "esquema" | "porcentajes">): number[] {
  if (d.esquema === "60/40") return [60, 40];
  if (d.esquema === "50/30/20") return [50, 30, 20];
  return d.porcentajes;
}

export function totalContrato(d: Pick<DatosContrato, "partidas">): Centavos {
  return d.partidas.reduce((s, p) => s + p.total, 0);
}

export function entregaCalculada(d: Pick<DatosContrato, "fechaLimiteAnticipo" | "plazo">): Fecha {
  return fechaEntrega(d.fechaLimiteAnticipo, d.plazo);
}

export function entregaComprometida(d: DatosContrato): Fecha {
  return d.entregaManual?.fecha ?? entregaCalculada(d);
}

const pesos = (c: Centavos) => `${formatoPesos(c)} MXN`;
const conLetra = (c: Centavos) => `${pesos(c)} (${montoEnLetra(c)})`;

/** Fecha intermedia para pagos entre el anticipo y la liquidación: reparte el plazo en partes iguales. */
function fechaIntermedia(d: DatosContrato, indice: number, cuantos: number): Fecha {
  const dias = diasNaturales(d.plazo);
  return sumarDias(d.fechaLimiteAnticipo, Math.round((dias * indice) / (cuantos - 1)));
}

export function calcularPagos(d: DatosContrato): Pago[] {
  const pcts = porcentajesDe(d);
  const montos = repartir(totalContrato(d), pcts);
  return pcts.map((pct, i) => {
    const primero = i === 0;
    const ultimo = i === pcts.length - 1;
    const concepto = primero ? `${pct}% de anticipo` : ultimo ? `${pct}% para liquidación` : `${pct}% de pago intermedio`;
    const cuando = primero
      ? "pagadera al momento de la firma del presente contrato"
      : ultimo
        ? "pagadera contra entrega, una vez que “EL PROVEEDOR” notifique a “EL CLIENTE” que los muebles se encuentran terminados y listos para su entrega" +
          (d.entrega === "solo_entrega" ? "" : " e instalación")
        : `pagadera a más tardar el ${fechaLarga(fechaIntermedia(d, i, pcts.length))}, a mitad del proceso de fabricación`;
    return { numero: i + 1, concepto, pct, monto: montos[i], cuando };
  });
}

const ORDINALES = ["PRIMERA", "SEGUNDA", "TERCERA", "CUARTA", "QUINTA", "SEXTA", "SÉPTIMA", "OCTAVA", "NOVENA", "DÉCIMA"];
const ORDINAL_PAGO = ["Primer", "Segundo", "Tercer", "Cuarto", "Quinto"];

/** Cláusulas fijas del machote de noviembre. Solo Omar las cambia (Configuración, con versión). */
export const CLAUSULAS_FIJAS_VERSION = "noviembre 2026";
export const CLAUSULAS_FIJAS: Clausula[] = [
  {
    titulo: "CLÁUSULA DE CANCELACIÓN",
    parrafos: [
      "El presente contrato podrá ser cancelado por el cliente bajo las siguientes condiciones:",
      {
        lista: [
          "Período de gracia: EL CLIENTE podrá cancelar el contrato dentro de los tres (3) días hábiles siguientes a la firma, en cuyo caso EL PROVEEDOR de servicios retendrá el 20% del monto total del contrato en concepto de gastos administrativos y planificación.",
          "Cancelación posterior al período de gracia: Si EL CLIENTE cancela después de los tres (3) días hábiles, EL PROVEEDOR tendrá derecho a retener el 40% del valor total del contrato, debido a los compromisos de compra de materiales, tiempo de producción y pérdida de oportunidades comerciales.",
          "Pausa del servicio por emergencia: En casos de emergencias debidamente justificadas, EL CLIENTE podrá solicitar una pausa temporal en la ejecución del servicio. Dicha pausa deberá solicitarse por escrito y ser aprobada por el prestador. En estos casos, se aplicará un recargo por reprogramación del 10% del valor total del contrato si la reanudación del servicio ocurre en un plazo máximo de tres (3) semanas, o del 15% del valor total del contrato si el reinicio ocurre después de un (1) mes.",
          "Exclusión de responsabilidad: EL PROVEEDOR se reserva el derecho de cancelar el contrato en caso de incumplimiento grave por parte del cliente (como falta de pago, negativa a colaborar o interferencia con la ejecución del trabajo), sin derecho del cliente a reembolso alguno.",
          "Las partes reconocen que, debido a la naturaleza artesanal y personalizada de los proyectos de carpintería fina, los tiempos de fabricación pueden verse afectados por factores operativos, disponibilidad de materiales, procesos de acabado, logística, condiciones climáticas, retrasos de proveedores externos o modificaciones solicitadas por el cliente durante el desarrollo del proyecto.",
        ],
      },
      "No obstante, en caso de existir un retraso que exceda el periodo anteriormente señalado y que sea atribuible exclusivamente a EL PROVEEDOR, sin existir causas justificadas o externas, la empresa otorgará al cliente una compensación equivalente al diez por ciento (10%) del valor total del proyecto, como garantía del compromiso adquirido y respaldo comercial.",
      "La presente penalización no aplicará en los siguientes casos:",
      {
        lista: [
          "Solicitudes de cambios, ajustes o ampliaciones por parte del cliente.",
          "Retrasos en pagos, anticipos o autorizaciones.",
          "Demoras derivadas de proveedores, paqueterías o materiales fuera del control razonable de EL PROVEEDOR.",
          "Reprogramaciones de instalación por disponibilidad del cliente.",
          "Casos fortuitos o de fuerza mayor.",
        ],
      },
      "EL PROVEEDOR se compromete a mantener comunicación constante con el cliente respecto al avance del proyecto y cualquier eventualidad que pudiera afectar los tiempos inicialmente estimados.",
    ],
  },
  {
    titulo: "AJUSTES DE PRESUPUESTO",
    parrafos: [
      "Cualquier cambio, modificación o ajuste solicitado por EL CLIENTE después de la firma de este contrato, ya sea en diseño, materiales, acabados, o alcance del trabajo, podrá implicar un ajuste en el costo total del servicio.",
      "EL PROVEEDOR informará por escrito al CLIENTE sobre el monto adicional o descuento correspondiente, antes de proceder con la ejecución de dichos cambios.",
      "Ningún cambio será realizado sin la aprobación previa y por escrito de EL CLIENTE. Los ajustes acordados se anexarán como adenda al presente contrato y formarán parte integral del mismo. En caso de que los ajustes requieran más tiempo para la entrega, las partes acordarán por escrito un nuevo plazo para la culminación del servicio.",
    ],
  },
  {
    titulo: "JURISDICCIÓN Y LEYES APLICABLES",
    parrafos: [
      "Para todos los efectos legales, las partes se someten a la jurisdicción de los tribunales competentes de Puerto Vallarta, Jalisco, renunciando a cualquier otro fuero que pudiera corresponderles por razón de sus domicilios presentes o futuros.",
      "Este contrato se regirá conforme a las disposiciones aplicables del Código Civil del Estado de Jalisco, especialmente lo relativo a los contratos de prestación de servicios, así como por las normas contenidas en el Código de Comercio para el Estado de Jalisco y demás legislaciones civiles y comerciales vigentes en el estado.",
      "Las partes declaran haber leído y comprendido el contenido de este contrato, aceptando en su totalidad los términos y condiciones aquí establecidos.",
    ],
  },
];

export interface Redaccion {
  partes: string;
  introduccion: string;
  clausulas: Clausula[];
  cierre: string;
  pagos: Pago[];
  total: Centavos;
  entrega: Fecha;
}

export function redactarContrato(d: DatosContrato, cliente: Persona, proveedor: Proveedor): Redaccion {
  const total = totalContrato(d);
  const pagos = calcularPagos(d);
  const anticipo = pagos[0];
  const liquidacion = pagos[pagos.length - 1];
  const entrega = entregaComprometida(d);
  const instala = d.entrega !== "solo_entrega";
  const servicio = instala ? "Fabricación e Instalación" : "Fabricación y Entrega";
  const folios = d.partidas.map((p) => p.folioCotizacion.replace(/ cot$/, "")).join(", ");

  const partes =
    `${cliente.nombre}, mayor de edad, con domicilio en ${cliente.domicilio}, en adelante “EL CLIENTE”; y ${proveedor.representante} ` +
    `en representación de la carpintería “${proveedor.nombre}” con el RFC: ${proveedor.rfc} y domicilio en ${proveedor.domicilio}; ` +
    `quien de ahora en adelante se identifica como “EL PROVEEDOR”.`;
  const introduccion = `Se acuerda el siguiente Contrato de Prestación de Servicios de ${servicio}, que se regirá por las siguientes cláusulas:`;

  const objeto: Clausula = {
    titulo: "OBJETO",
    parrafos: [
      "EL PROVEEDOR está de acuerdo en dar un servicio de carpintería que el cliente requiere, el cual incluye:",
      { lista: d.partidas.map((p) => `${p.titulo}${p.descripcion ? `. ${p.descripcion}` : ""}`) },
      ...(d.materialCliente
        ? ["Los materiales que aporte EL CLIENTE se utilizarán bajo su responsabilidad y no cuentan con garantía por parte de EL PROVEEDOR; la garantía aplica únicamente a la mano de obra y a los materiales suministrados por EL PROVEEDOR."]
        : []),
      `Costo total ${pesos(total)}.`,
    ],
  };

  const anticipoTexto: Parrafo[] = [
    `Por medio del presente contrato, “EL CLIENTE” se obliga a pagar a “EL PROVEEDOR” el precio total de ${conLetra(total)} por la fabricación, suministro y, en su caso, instalación de lo descrito en la cotización que forma parte integrante del presente contrato (número ${folios}).`,
    `Al momento de la firma, “EL CLIENTE” entregará a “EL PROVEEDOR” un anticipo equivalente al ${anticipo.pct}% del precio total, correspondiente a la cantidad de ${conLetra(anticipo.monto)}.`,
    "Este anticipo se aplicará al precio total del proyecto y permitirá a “EL PROVEEDOR” programar el trabajo, adquirir materiales e iniciar la fabricación de los muebles y servicios contratados.",
  ];

  const clausulaApartado: Clausula | null = d.apartado
    ? (() => {
        const monto = porcentaje(total, PORCENTAJE_APARTADO);
        return {
          titulo: "APARTADO DE FECHA",
          propuesta: true,
          parrafos: [
            `Para reservar la fecha de inicio del proyecto, “EL CLIENTE” podrá entregar un apartado del ${PORCENTAJE_APARTADO}% del precio total, equivalente a ${conLetra(monto)}. El apartado forma parte del anticipo señalado en la cláusula anterior y no es un pago adicional.`,
            `“EL CLIENTE” deberá completar el anticipo a más tardar el ${fechaLarga(d.fechaLimiteAnticipo)}. “EL PROVEEDOR” enviará recordatorios a partir de cinco (5) días naturales antes de esa fecha. Si “EL CLIENTE” avisa por escrito, al recibir el primer recordatorio, que no podrá completarlo, la fecha podrá reprogramarse por una sola vez conservando el apartado.`,
            "Si el anticipo no se completa en la fecha límite y no se solicitó la reprogramación, “EL PROVEEDOR” podrá liberar la fecha reservada y conservar el apartado por concepto de reserva y planificación.",
          ],
        };
      })()
    : null;

  const formaPago: Clausula = {
    titulo: "HONORARIOS Y FORMA DE PAGO",
    propuesta: pagos.length !== 2 || undefined,
    parrafos: [
      `Las partes acuerdan que el precio total del servicio será de ${conLetra(total)}, el cual será cubierto por “EL CLIENTE” mediante ${FORMA_EN_CONTRATO[d.formaPago]}, conforme al siguiente esquema:`,
      {
        lista: pagos.map((p) => `${ORDINAL_PAGO[p.numero - 1] ?? `Pago ${p.numero}`} pago — ${p.concepto}: la cantidad de ${conLetra(p.monto)}, ${p.cuando}.`),
      },
      "“EL PROVEEDOR” entregará a “EL CLIENTE” el comprobante correspondiente por cada pago recibido.",
      "En caso de que “EL CLIENTE” no realice cualquiera de los pagos en la fecha acordada, “EL PROVEEDOR” podrá suspender la fabricación, entrega y/o instalación del proyecto hasta que el pago pendiente sea cubierto en su totalidad. El periodo de suspensión no será considerado como retraso atribuible a “EL PROVEEDOR” y la fecha de entrega se recorrerá por un plazo equivalente al tiempo que permanezca pendiente el pago.",
    ],
  };

  const dias = diasNaturales(d.plazo);
  const plazo: Clausula = {
    titulo: "PLAZO DE ENTREGA",
    parrafos: [
      `El plazo para la fabricación, entrega y/o instalación del producto o servicio objeto del presente contrato será de ${plazoEnTexto(d.plazo)}, equivalentes a ${enteroALetras(dias)} días naturales, contadas a partir de la fecha en que “EL PROVEEDOR” reciba el anticipo del ${anticipo.pct}%, correspondiente a la cantidad de ${pesos(anticipo.monto)}, y se tengan aprobados por “EL CLIENTE” el diseño, las medidas, los materiales, los acabados y demás especificaciones necesarias para iniciar el proyecto.`,
      `Siempre que el anticipo sea recibido a más tardar el ${fechaLarga(d.fechaLimiteAnticipo)} y se cuente con las aprobaciones señaladas, “EL PROVEEDOR” se compromete a realizar la entrega${instala ? " y/o instalación" : ""} del proyecto a más tardar el ${fechaLarga(entrega)}.`,
      `Conforme al esquema establecido en la cláusula de forma de pago, el último pago, correspondiente al ${liquidacion.pct}% del precio total y equivalente a ${pesos(liquidacion.monto)}, deberá cubrirse contra entrega, una vez que “EL PROVEEDOR” notifique a “EL CLIENTE” que los muebles se encuentran terminados y listos para su entrega${instala ? " y/o instalación" : ""}.`,
      ...(d.entrega === "fuera_vallarta"
        ? ["La instalación se realizará en el domicilio que indique “EL CLIENTE” fuera de Puerto Vallarta. Las maniobras y el traslado se cobran conforme a la cotización aprobada."]
        : []),
      `Si el anticipo se recibe después del ${fechaLarga(d.fechaLimiteAnticipo)}, o si “EL CLIENTE” retrasa la aprobación del diseño, las medidas, los materiales, los acabados o cualquier información necesaria para comenzar o continuar los trabajos, la fecha de entrega será reprogramada en proporción al retraso ocasionado, sin que ello se considere incumplimiento imputable a “EL PROVEEDOR”.`,
      "Asimismo, la falta de pago de cualquiera de las parcialidades facultará a “EL PROVEEDOR” para suspender la fabricación, entrega y/o instalación hasta que el adeudo sea cubierto en su totalidad. El periodo de suspensión se añadirá al plazo originalmente acordado.",
      "El plazo podrá ser prorrogado por causas justificadas o por acuerdo entre ambas partes. Cualquier prórroga o modificación de la fecha de entrega deberá constar por escrito.",
    ],
  };

  const lista = [
    objeto,
    { titulo: "OBJETO DEL ANTICIPO", parrafos: anticipoTexto },
    ...(clausulaApartado ? [clausulaApartado] : []),
    formaPago,
    plazo,
    ...CLAUSULAS_FIJAS,
  ].map((c, i) => ({ ...c, titulo: `${ORDINALES[i]} – ${c.titulo}` }));

  const [a, m, dd] = d.fechaFirma.split("-").map(Number);
  const cierre = `En constancia de lo anterior, se firma el presente contrato en dos ejemplares del mismo documento, en ${proveedor.ciudad} a los ${dd} días del mes de ${MESES[m - 1]} del año ${a}.`;

  return { partes, introduccion, clausulas: lista, cierre, pagos, total, entrega };
}

export { diaDeLaSemana };
