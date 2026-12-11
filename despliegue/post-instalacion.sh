#!/bin/bash
# Preparación del servidor de "Control del taller" (Pacific Woodworks).
# Corre una sola vez al instalar el VPS (Ubuntu 24.04). Registro: /post_install.log
# No contiene secretos: SESION_SECRETO se genera aquí, en el servidor.
set -uo pipefail
export DEBIAN_FRONTEND=noninteractive
paso() { echo; echo "=== $(date '+%F %T') $* ==="; }

paso "Zona horaria y swap"
timedatectl set-timezone America/Bahia_Banderas || true
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

paso "Paquetes base"
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg git nginx certbot python3-certbot-nginx \
  tesseract-ocr tesseract-ocr-spa sqlite3 ufw fail2ban unattended-upgrades \
  fonts-dejavu fonts-liberation fonts-noto-core

paso "Node.js 22"
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
node -v

paso "Google Chrome (PDF para la copia al Drive)"
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /etc/apt/keyrings/google-chrome.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list

paso "GitHub CLI (descargar el código del repositorio privado)"
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli.gpg
chmod go+r /etc/apt/keyrings/githubcli.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/githubcli.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list
apt-get update -y
apt-get install -y google-chrome-stable gh

paso "Usuario y carpetas"
id pacific >/dev/null 2>&1 || useradd --system --create-home --home-dir /srv/pacific --shell /bin/bash pacific
install -d -o pacific -g pacific -m 0750 /srv/pacific /srv/pacific/datos /srv/pacific/datos/archivos \
  /srv/pacific/respaldos /srv/pacific/privado

ENV=/srv/pacific/privado/pacific.env
if [ ! -f "$ENV" ]; then
  cat > "$ENV" <<EOF
TZ=America/Bahia_Banderas
NODE_ENV=production
SESION_SECRETO=$(openssl rand -hex 32)
PACIFIC_DB=/srv/pacific/datos/pacific.db
PACIFIC_ARCHIVOS=/srv/pacific/datos/archivos
PACIFIC_RESPALDOS=/srv/pacific/respaldos
PACIFIC_FIRMA=/srv/pacific/privado/firma-omar.png
PACIFIC_URL=http://localhost
PACIFIC_URL_INTERNA=http://127.0.0.1:3000
CHROME_PATH=/usr/bin/google-chrome-stable
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EOF
  chown pacific:pacific "$ENV"; chmod 600 "$ENV"
fi

paso "Servicio systemd"
cat > /etc/systemd/system/pacific.service <<'EOF'
[Unit]
Description=Control del taller (Pacific Woodworks)
After=network.target

[Service]
User=pacific
WorkingDirectory=/srv/pacific/app
EnvironmentFile=/srv/pacific/privado/pacific.env
ExecStart=/usr/bin/npm start -- -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload

paso "nginx"
cat > /etc/nginx/sites-available/pacific <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    client_max_body_size 25m;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}
EOF
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/pacific /etc/nginx/sites-enabled/pacific
nginx -t && systemctl reload nginx

paso "Firewall"
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
systemctl enable --now fail2ban

paso "Tareas programadas"
cat > /etc/cron.d/pacific <<'EOF'
SHELL=/bin/bash
# Respaldo diario 2:30 am (conserva 30 días)
30 2 * * * pacific [ -d /srv/pacific/app ] && cd /srv/pacific/app && set -a && . /srv/pacific/privado/pacific.env && node --experimental-strip-types scripts/respaldo.ts >> /srv/pacific/respaldos/respaldo.log 2>&1
# Copia al Drive cada 15 minutos (no hace nada mientras Omar no conecte su cuenta)
*/15 * * * * pacific [ -d /srv/pacific/app ] && cd /srv/pacific/app && set -a && . /srv/pacific/privado/pacific.env && node --experimental-strip-types scripts/sincronizar-drive.ts >> /srv/pacific/datos/drive.log 2>&1
EOF
chmod 644 /etc/cron.d/pacific

paso "Comandos de administración"
# pacific-instalar <usuario/repo>: inicia sesión en GitHub (código en pantalla), descarga, compila y arranca.
cat > /usr/local/bin/pacific-instalar <<'EOF'
#!/bin/bash
set -euo pipefail
REPO="${1:?Uso: pacific-instalar usuario/repositorio}"
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
if [ ! -d /srv/pacific/app/.git ]; then
  git clone "https://github.com/$REPO.git" /srv/pacific/app
fi
git config --global --add safe.directory /srv/pacific/app
chown -R pacific:pacific /srv/pacific/app
pacific-actualizar --sin-descargar
EOF

# pacific-actualizar: baja lo último de GitHub, compila y reinicia.
cat > /usr/local/bin/pacific-actualizar <<'EOF'
#!/bin/bash
set -euo pipefail
cd /srv/pacific/app
if [ "${1:-}" != "--sin-descargar" ]; then
  git pull --ff-only
  chown -R pacific:pacific /srv/pacific/app
fi
sudo -u pacific -H bash -c 'cd /srv/pacific/app && npm ci && set -a && . /srv/pacific/privado/pacific.env && npm run build'
systemctl enable pacific >/dev/null 2>&1
systemctl restart pacific
sleep 3
systemctl --no-pager --lines=5 status pacific || true
echo "Listo: $(git log -1 --format='%h %s')"
EOF

# pacific-usuarios: crea a Omar y Leska. Las claves se escriben aquí y no se guardan en ningún archivo.
cat > /usr/local/bin/pacific-usuarios <<'EOF'
#!/bin/bash
set -euo pipefail
read -r -s -p "Clave inicial de Omar (10+ caracteres): " O; echo
read -r -s -p "Clave inicial de Leska (10+ caracteres): " L; echo
cd /srv/pacific/app
sudo -u pacific -H env PACIFIC_CLAVE_OMAR="$O" PACIFIC_CLAVE_LESKA="$L" bash -c \
  'set -a && . /srv/pacific/privado/pacific.env && set +a && export PACIFIC_CLAVE_OMAR PACIFIC_CLAVE_LESKA && node --experimental-strip-types scripts/crear-usuarios.ts'
EOF

# pacific-https <dominio>: pone el dominio, saca el certificado y actualiza PACIFIC_URL.
cat > /usr/local/bin/pacific-https <<'EOF'
#!/bin/bash
set -euo pipefail
D="${1:?Uso: pacific-https dominio}"
sed -i "s/server_name .*;/server_name $D;/" /etc/nginx/sites-available/pacific
nginx -t && systemctl reload nginx
certbot --nginx -d "$D" --non-interactive --agree-tos -m aloha@artwardo.com --redirect
sed -i "s#^PACIFIC_URL=.*#PACIFIC_URL=https://$D#" /srv/pacific/privado/pacific.env
systemctl restart pacific || true
echo "Listo: https://$D"
EOF
chmod 755 /usr/local/bin/pacific-*

paso "Fin. Siguiente: pacific-instalar usuario/repositorio"
