# Control del taller · Pacific Woodworks

Sistema interno para Omar y Leska: proyectos, cotizaciones, contratos, pagos y evidencia.

## Arrancar en local

```bash
npm install
cp .env.ejemplo .env.local      # y pon un SESION_SECRETO largo
npm run db:seed                 # datos FICTICIOS + usuarios omar / leska (clave de desarrollo: taller-demo)
npm run dev
```

## Histórico real (solo en un ambiente privado)

```bash
PACIFIC_DB=/ruta/privada/pacific.db npm run importar -- /ruta/privada/maestro.xlsx
```
El script se niega a correr sin `PACIFIC_DB`, y solo imprime conteos y folios, nunca nombres.
La carpeta `data/` y cualquier `.env.local` están fuera del repositorio.

## Pruebas

```bash
npm test          # dinero, letra, fechas, folios, importador, motor de cotización, sesión
npm run typecheck
npm run build
```

## Dónde está cada cosa

- `src/lib/dinero.ts`, `letra.ts`, `fechas.ts`, `folios.ts`: reglas base (centavos, montos en letra, plazos, folios 1148 / 1106-2 / .F).
- `src/lib/importacion/`: lectura del resumen maestro (hojas 2025 y 2026, colores, folios a mano).
- `src/lib/cotizacion/motor.ts`: fórmula de cotización y lámina de inversión de la propuesta.
- `src/lib/db/esquema.sql`: tablas. Montos en centavos.
- `src/app/`: pantallas (entrar, proyectos, ficha, revisión del histórico).
