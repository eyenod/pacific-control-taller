# CLAUDE.md, Control del taller (Pacific Woodwork)

Contexto del proyecto para Claude Code. Lee esto al arrancar. Lo largo está en los
documentos de referencia; aquí va solo lo que necesitas siempre.

## Qué es esto

Sistema web de administración para Pacific Woodwork, el taller de carpintería y
muebles a medida de Omar (zona Vallarta: cocinas, closets, puertas, camas Murphy,
restauraciones). Eduardo se lo vendió a Omar y lo construye contigo.

- Precio pactado: $9,000 MXN. Omar ya pagó $4,000 de anticipo; los $5,000 restantes
  aún no tienen esquema de liquidación definido.
- Usuarios del sistema: Omar (dueño, aprueba todo) y Leska (administración).
- Estado: vendido, en arranque de construcción. Mes 1 = construir y probar con
  reporte al final; la meta es dejarlo optimizado en unos 3 meses.

## Cómo trabajar con Eduardo

- Antes de escribir código, propón el plan y espera su OK. Sin plan aprobado no
  hay edición.
- Si falta un dato, dilo y pregunta. Nunca rellenes huecos inventando.
- Todo se verifica antes de darse por terminado (ver sección de verificación).
- Español en la interfaz y los documentos del sistema.

## Decisiones confirmadas por Eduardo (22 nov 2026)

1. Todo será una app web. Nada de instalaciones locales.
2. El rediseño de plantillas (cotización, contrato, recibos, presentación) entra
   en los $9,000. Originalmente estaba excluido; Eduardo decidió incluirlo.
3. Hosting pedido a Omar: VPS KVM 1 de Hostinger a 24 meses. Omar aún no confirma
   la contratación. No compres nada.
4. Dominio por decidir: pacificwoodworks.mx aparece disponible (Akky ~$689 MXN/año
   con IVA); también existe pacificwoodworkmx.com en GoDaddy. Nada registrado.
5. Histórico a considerar: los últimos 3 años, según Omar.
6. Alcance de los $9,000: captación y seguimiento de prospectos con WhatsApp como
   centro operativo (IG deriva a WhatsApp), precotizaciones que solo salen con
   aprobación de Omar, semáforo de capacidad con notificaciones, y cierre de
   proyectos con fotos de entrega.

## Decisiones del 23 nov 2026 (Eduardo) y plan vigente

El plan de ejecución del mes 1 está en PLAN.md (misma carpeta). Léelo antes de
construir: trae calendario, etapas, datos reales por etapa y criterios de aceptación.

1. Arranque 23 nov; entrega alrededor del 23 dic; demo con evidencia cada viernes.
2. Mes 1: ocho módulos. Completos: folios, cotización básica, contratos, recibos,
   prospectos, semáforo y dashboard. Básicos: fichas técnicas (3 métodos) y propuesta.
3. Orden: base y folios, cotización, contratos y recibos, prospectos, semáforo,
   fichas y propuesta, entrega. WhatsApp real al final y sujeto a la validación de Meta.
4. Cotización y contrato son documentos separados, con título correcto.
5. Pagos por proyecto: 60/40 por defecto, apartado 20% opcional con recibo, hasta
   tres pagos en proyectos grandes. El recibo refleja el pago real.
6. IVA general: 16%.
7. Semáforo en horas por área (armado y pintura). Taller: 55 h/semana; chico 18 h,
   mediano 50 h, grande 110 h (dato de Omar, 18 nov).
8. Stack: Next.js + TypeScript, SQLite con respaldo diario, PDF desde plantillas HTML.
   Desarrollo en local hasta que exista el VPS.
9. Histórico real solo en ambiente privado; desarrollo con datos ficticios.
10. Inglés, carta de conformidad y carátula de planos: después del mes 1.
11. Repositorio privado en GitHub: pendiente de crear (Eduardo).
12. Corrección: los datos ficticios de la demo se generan en la etapa 0; la sección 08
    del paquete v4 es el prompt de arranque, no un juego de datos.
13. Respuestas de Omar (23 nov): consumibles 10% y administrativos 15%; IVA siempre;
    plazo 6-8 semanas (2-3 en chicos); tres pagos 50/30/20 en proyectos de 6-8 semanas;
    apartado 20% solo reserva fecha; mediano = 30 h armado + 20 h pintura; contrato
    validado por Omar; la lista de precios la manda Omar (no usar la del Drive).
    Detalle y puntos por confirmar en PLAN.md.
14. Drive (23 nov): la app es la fuente oficial y sube copia ordenada a una carpeta nueva
    "Control del taller" en el Drive de Pacific (subcarpeta por folio: PDF aprobados,
    comprobantes, evidencia, respaldo diario). No toca las carpetas existentes ni el
    maestro. Omar autoriza una vez con su cuenta de Google.

## Arquitectura acordada

- El código de proyecto es la llave universal: liga prospecto, cotización,
  contrato, recibos, compras, producción y entrega ("148 cot", "148 con",
  versiones .1, .2 hasta .F final).
- Nueve módulos: prospectos; cotización básica y pro; propuesta; contratos con
  machote de rangos editables y versionado; recibos regenerables desde el
  comprobante de pago; semáforo con 2 áreas; fichas técnicas desde un catálogo
  de métodos; dashboard para teléfono y computadora; fase 2 de campaña.
- Leyendas automáticas en documentos: vigencia 7 días, apartado de fecha 20% y anticipo 60% para arrancar
  (el 20% del apartado cuenta dentro del 60%),
  entrega 6-8 semanas, imágenes solo de referencia, cancelación 20/40%, pausa y
  resguardo.
- Fuera de la v1: leer SketchUp directamente. Las visualizaciones con IA y las
  presentaciones tipo Canva se quedan manuales, guiadas por personas.

## Reglas duras

- Nada sale sin el OK de Eduardo. Ningún mensaje a Omar ni a nadie en su nombre.
- Ninguna compra ni registro (dominio, hosting, herramientas): solo investigado,
  nada contratado.
- El Drive de Pacific es solo lectura. No modificar, mover ni borrar nada ahí.
- Regla del negocio: toda cotización formal sale solo con aprobación de Omar.
- Nada de secretos en el repo ni en el chat: los accesos de Pacific (IG, WhatsApp
  Business, Meta) llegan por un canal seguro, nunca por WhatsApp ni aquí.
- No copiar datos de clientes reales de Pacific a documentos para terceros.
  Demos y pruebas siempre con datos ficticios.

## Cómo verificar tu trabajo

- Corre la app localmente y prueba cada flujo punta a punta antes de dar un módulo
  por terminado; muestra evidencia (capturas o salida de pruebas).
- La demo usa datos ficticios (paquete de arranque v4, sección 08).
- Validaciones automáticas que el sistema debe tener, salidas de errores reales
  de los documentos del taller: monto en letra igual al número, folio consistente
  en todo el documento, fechas coherentes entre cláusulas, objeto del proyecto
  correcto.
- Los criterios de aceptación por módulo están en el paquete técnico.

## Documentos de referencia (pídelos si no abren)

- Handover completo del proyecto: https://files.instinct.com/rb7owc1fwdal-pacific-handover-para-claude
- Paquete técnico (la especificación, 9 módulos y 12 preguntas abiertas): https://files.instinct.com/u4o8lkcw23wz-control-del-taller-paquete-tecnico
- Plan ejecutivo (para Leska y Omar): https://files.instinct.com/41e6pywpiupv-control-del-taller-plan-ejecutivo
- Mapa del Drive de Pacific: https://files.instinct.com/6lx0eogofnhl-el-drive-de-pacific-mapeado
- El TXT v4 de arranque y la transcripción maestra de las grabaciones del taller
  están en el WhatsApp de Eduardo.

## Pendientes (no asumas, pregunta)

- Liquidación de los $5,000 restantes: esquema sin definir (el plan propone 60/40).
- Handoff de IG a WhatsApp y autorrespuesta: falta validación técnica contra las
  cuentas reales de Omar.
- Las carpetas vivas EN PROCESO, PAUSADOS y TERMINADOS no se compartieron; el
  semáforo operativo real no se ha visto.
- Métricas base (export de WhatsApp e IG, Excel, cotizaciones) no disponibles.
- Omar no ha contratado el VPS ni decidido dominio.
- Folios reales son de 4 dígitos con usos mixtos del decimal (subpartidas,
  versiones, fases): hace falta un esquema de numeración consistente.
- Cotización y contrato hoy son UN solo documento combinado; el plan los plantea
  separados. Anticipos reales varían (60%, 61.2%, "mayor al 60%").
- Comisiones de ~3% aparecen en el resumen maestro y no estaban en el plan.
