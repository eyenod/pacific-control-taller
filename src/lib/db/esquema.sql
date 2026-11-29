-- Control del taller · Pacific Woodworks
-- Montos en centavos enteros. Fechas como texto AAAA-MM-DD. Momentos como texto ISO.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY,
  usuario       TEXT NOT NULL UNIQUE,          -- "omar", "leska"
  nombre        TEXT NOT NULL,
  rol           TEXT NOT NULL CHECK (rol IN ('dueno', 'administracion')),
  clave_hash    TEXT NOT NULL,
  activo        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS clientes (
  id            INTEGER PRIMARY KEY,
  nombre        TEXT NOT NULL,
  telefono      TEXT,
  correo        TEXT,
  domicilio     TEXT,
  idioma        TEXT NOT NULL DEFAULT 'es',
  no_contactar  INTEGER NOT NULL DEFAULT 0,
  notas         TEXT,
  creado_en     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Quien pide no siempre es quien aprueba ("llama la novia, aprueba el novio").
CREATE TABLE IF NOT EXISTS contactos (
  id            INTEGER PRIMARY KEY,
  cliente_id    INTEGER NOT NULL REFERENCES clientes(id),
  nombre        TEXT NOT NULL,
  telefono      TEXT,
  papel         TEXT NOT NULL DEFAULT 'pide' CHECK (papel IN ('pide', 'aprueba', 'ambos')),
  canal         TEXT CHECK (canal IN ('whatsapp', 'instagram', 'llamada', 'en_persona', 'otro'))
);

CREATE TABLE IF NOT EXISTS proyectos (
  id                 INTEGER PRIMARY KEY,
  numero             INTEGER NOT NULL,             -- folio: 1148
  cliente_id         INTEGER REFERENCES clientes(id),
  descripcion        TEXT NOT NULL DEFAULT '',
  etapa              TEXT NOT NULL DEFAULT 'prospecto' CHECK (etapa IN (
                       'prospecto', 'cotizado', 'apartado', 'contratado', 'en_produccion',
                       'terminado', 'entregado', 'cerrado', 'pausado', 'cancelado')),
  tipo               TEXT CHECK (tipo IN ('chico', 'mediano', 'grande')),
  origen             TEXT,
  fecha_cotizacion   TEXT,
  fecha_anticipo     TEXT,
  entrega_estimada   TEXT,
  entrega_real       TEXT,
  total_centavos     INTEGER,
  comision_centavos  INTEGER,
  -- Importación del histórico: se conserva lo escrito a mano tal cual.
  importado          INTEGER NOT NULL DEFAULT 0,
  folio_original     TEXT,
  hoja_origen        TEXT,
  creado_en          TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Los folios nuevos no se repiten; los importados pueden venir duplicados y quedan señalados.
CREATE UNIQUE INDEX IF NOT EXISTS proyectos_numero_unico ON proyectos(numero) WHERE importado = 0;
CREATE INDEX IF NOT EXISTS proyectos_numero ON proyectos(numero);

CREATE TABLE IF NOT EXISTS partidas (
  id            INTEGER PRIMARY KEY,
  proyecto_id   INTEGER NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  indice        INTEGER NOT NULL,                  -- 1 = principal; 2 → "1106-2"
  nombre        TEXT NOT NULL DEFAULT '',
  UNIQUE (proyecto_id, indice)
);

CREATE TABLE IF NOT EXISTS documentos (
  id              INTEGER PRIMARY KEY,
  proyecto_id     INTEGER NOT NULL REFERENCES proyectos(id),
  partida_indice  INTEGER NOT NULL DEFAULT 1,
  fase            INTEGER,
  tipo            TEXT NOT NULL CHECK (tipo IN ('cotizacion', 'contrato', 'recibo', 'propuesta', 'ficha')),
  version         INTEGER NOT NULL DEFAULT 1,
  es_final        INTEGER NOT NULL DEFAULT 0,      -- se muestra como ".F"
  numero_pago     INTEGER,                         -- recibos: 1, 2, 3
  estado          TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN (
                    'borrador', 'en_revision', 'aprobado', 'enviado', 'anulado')),
  datos_json      TEXT NOT NULL DEFAULT '{}',      -- foto exacta de lo que se aprobó
  total_centavos  INTEGER,
  creado_por      INTEGER REFERENCES usuarios(id),
  aprobado_por    INTEGER REFERENCES usuarios(id),
  aprobado_en     TEXT,
  creado_en       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pagos (
  id                   INTEGER PRIMARY KEY,
  proyecto_id          INTEGER NOT NULL REFERENCES proyectos(id),
  concepto             TEXT NOT NULL CHECK (concepto IN ('apartado', 'anticipo', 'intermedio', 'liquidacion', 'otro')),
  monto_centavos       INTEGER NOT NULL CHECK (monto_centavos > 0),
  fecha                TEXT NOT NULL,
  forma                TEXT NOT NULL CHECK (forma IN ('transferencia', 'mercado_pago', 'efectivo', 'terminal')),
  comprobante          TEXT,                       -- ruta de la foto; obligatoria al generar recibo
  recibo_documento_id  INTEGER REFERENCES documentos(id),
  registrado_por       INTEGER REFERENCES usuarios(id),
  creado_en            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS evidencias (
  id            INTEGER PRIMARY KEY,
  proyecto_id   INTEGER NOT NULL REFERENCES proyectos(id),
  tipo          TEXT NOT NULL CHECK (tipo IN ('comprobante', 'espacio', 'terminado', 'instalado')),
  ruta          TEXT,                              -- foto en el servidor
  enlace        TEXT,                              -- video en Drive
  es_video      INTEGER NOT NULL DEFAULT 0,
  subido_por    INTEGER REFERENCES usuarios(id),
  creado_en     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Quién hizo qué y cuándo. Respalda la cláusula de retraso.
CREATE TABLE IF NOT EXISTS bitacora (
  id            INTEGER PRIMARY KEY,
  proyecto_id   INTEGER REFERENCES proyectos(id),
  evento        TEXT NOT NULL,
  detalle       TEXT,
  actor_id      INTEGER REFERENCES usuarios(id),
  creado_en     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Valores que Omar cambia sin tocar código.
CREATE TABLE IF NOT EXISTS parametros (
  clave         TEXT PRIMARY KEY,
  valor         TEXT NOT NULL,
  descripcion   TEXT NOT NULL
);

-- Lo que la importación encontró y conviene revisar.
CREATE TABLE IF NOT EXISTS avisos_importacion (
  id              INTEGER PRIMARY KEY,
  hoja            TEXT NOT NULL,
  fila            INTEGER,
  folio_original  TEXT,
  numero          INTEGER,
  tipo            TEXT NOT NULL,
  detalle         TEXT NOT NULL,
  creado_en       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Catálogo de métodos de construcción para las fichas técnicas (los dicta Omar).
CREATE TABLE IF NOT EXISTS metodos (
  id            INTEGER PRIMARY KEY,
  nombre        TEXT NOT NULL,
  pasos         TEXT NOT NULL DEFAULT '',          -- un paso por renglón
  materiales    TEXT NOT NULL DEFAULT '',
  herrajes      TEXT NOT NULL DEFAULT '',
  acabado       TEXT NOT NULL DEFAULT '',
  activo        INTEGER NOT NULL DEFAULT 1,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lo que ya se copió al Drive de Pacific (clave: "doc:12", "ev:5").
CREATE TABLE IF NOT EXISTS drive_sincronizado (
  clave         TEXT PRIMARY KEY,
  ruta_drive    TEXT NOT NULL,
  id_drive      TEXT,
  subido_en     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lista de precios de Omar (la usa el buscador de materiales de la cotización).
CREATE TABLE IF NOT EXISTS precios (
  id              INTEGER PRIMARY KEY,
  categoria       TEXT NOT NULL DEFAULT '',
  nombre          TEXT NOT NULL,
  precio_centavos INTEGER NOT NULL CHECK (precio_centavos >= 0),
  activo          INTEGER NOT NULL DEFAULT 1,
  actualizado_en  TEXT NOT NULL DEFAULT (datetime('now'))
);
