# Despliegue — Control del taller

Guía para poner la app en el servidor de Pacific.

## Servidor actual (Hostinger)

VPS KVM 1 (1 CPU, 4 GB, 50 GB), Ubuntu 24.04, centro de datos Boston. Lo prepara solo `despliegue/post-instalacion.sh` (registro en `/post_install.log`): Node 22, nginx, certbot, tesseract (español), Google Chrome, firewall, fail2ban, swap de 2 GB, usuario `pacific`, servicio `pacific`, cron de respaldo y Drive, y `/srv/pacific/privado/pacific.env` con un `SESION_SECRETO` generado en el propio servidor.

Desde la terminal del navegador de Hostinger (como root):

```bash
pacific-instalar usuario/repositorio   # inicia sesión en GitHub con código en pantalla, descarga, compila y arranca
pacific-https pacificwoodworks.cloud   # cuando el dominio ya apunte a la IP del VPS
pacific-usuarios                       # claves de Omar y Leska (se escriben ahí, no se guardan)
pacific-actualizar                     # cada vez que haya cambios en GitHub
```

En este servidor las variables viven en `/srv/pacific/privado/pacific.env` (no en `.env.local`).

## Otro servidor (a mano)

## Qué necesita el servidor

- Linux (Ubuntu 24.04 o similar), 2 GB de RAM, 20 GB de disco.
- Node.js 22.13 o más nuevo (trae SQLite integrado).
- `tesseract-ocr` y `tesseract-ocr-spa` (leer el monto de los comprobantes; sin ellos se captura a mano).
- `chromium` o `google-chrome` (convertir documentos a PDF para la copia en Drive).
- Un dominio o subdominio con HTTPS (por ejemplo `control.pacificwoodworks.mx`), con nginx o Caddy enfrente.

```bash
sudo apt install -y tesseract-ocr tesseract-ocr-spa chromium
```

## Carpetas (fuera del código)

| Variable | Qué guarda | Ejemplo |
|---|---|---|
| `PACIFIC_DB` | Base de datos | `/srv/pacific/datos/pacific.db` |
| `PACIFIC_ARCHIVOS` | Fotos de comprobantes y evidencia | `/srv/pacific/datos/archivos` |
| `PACIFIC_RESPALDOS` | Respaldos diarios | `/srv/pacific/respaldos` |
| `PACIFIC_FIRMA` | Firma de Omar (PNG transparente) | `/srv/pacific/privado/firma-omar.png` |

El resto de variables está en `.env.ejemplo`. Se copian a `/srv/pacific/app/.env.local` con permisos `600`. `SESION_SECRETO` debe ser una cadena larga al azar (`openssl rand -hex 32`).

## Instalar y arrancar

```bash
cd /srv/pacific/app
npm ci
npm run build
TZ=America/Bahia_Banderas npm start -- -p 3000     # detrás de nginx en 443
```

Servicio `systemd` (`/etc/systemd/system/pacific.service`):

```ini
[Service]
WorkingDirectory=/srv/pacific/app
EnvironmentFile=/srv/pacific/app/.env.local
Environment=TZ=America/Bahia_Banderas NODE_ENV=production
ExecStart=/usr/bin/npm start -- -p 3000
Restart=always
User=pacific
```

## Primeros datos

1. Usuarios: `PACIFIC_CLAVE_OMAR` y `PACIFIC_CLAVE_LESKA` en `.env.local`, y una vez: `node --experimental-strip-types scripts/crear-usuarios.ts`.
2. Histórico real: `npm run importar -- /ruta/al/maestro.xlsx` (con `PACIFIC_DB` apuntando a la base del servidor).
3. Omar captura en **Configuración** sus datos para contratos, aprueba (o corrige) las cláusulas nuevas y captura los métodos para las fichas.

## Tareas programadas (cron del usuario `pacific`)

```cron
# Respaldo diario 2:30 am (conserva 30 días)
30 2 * * *  cd /srv/pacific/app && set -a && . ./.env.local && node --experimental-strip-types scripts/respaldo.ts
# Copia al Drive cada 15 minutos (no hace nada mientras Omar no conecte su cuenta)
*/15 * * * * cd /srv/pacific/app && set -a && . ./.env.local && node --experimental-strip-types scripts/sincronizar-drive.ts
```

Además, copiar `PACIFIC_RESPALDOS` fuera del servidor (lo más simple: la misma copia a Drive, o `rclone`).

**Probar la restauración** (una vez al mes): copiar el último `pacific-AAAA-MM-DD.db` como `PACIFIC_DB` en una carpeta de prueba, arrancar la app con él y abrir tres proyectos.

## Google Drive

1. Eduardo crea un proyecto en Google Cloud (gratis), habilita *Google Drive API* y crea un cliente OAuth tipo "Aplicación web" con la URI de redirección `https://<dominio>/drive/regreso`. Permiso: `drive.file`.
2. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `PACIFIC_URL` en `.env.local`.
3. Omar entra a **Configuración → Conectar Drive** con la cuenta dueña del Drive de Pacific y pulsa "Permitir".

## WhatsApp

Mientras no haya acceso a la API de Meta, la app arma los mensajes y abre WhatsApp con el texto listo; Leska revisa y envía. Nada se manda solo.
