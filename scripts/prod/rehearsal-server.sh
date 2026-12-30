#!/usr/bin/env bash
# Construye y levanta una versión de la app contra la COPIA, sin ninguna clave de servicios.
# La copia tiene fotos, emails y teléfonos de verdad: con claves, borraría fotos o les escribiría a personas.
#   bash scripts/prod/rehearsal-server.sh . 3150             la app nueva
#   bash scripts/prod/rehearsal-server.sh ../w5-old 3151     la app de hoy
set -euo pipefail
APP="$(cd "${1:?Falta la carpeta de la app}" && pwd)"
PORT="${2:?Falta el puerto}"
cd "$(dirname "$0")/../.."
MAIN_ROOT="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
[ "$APP" != "$MAIN_ROOT" ] || { echo "✗ En la carpeta principal no se levanta la app: ahí están las claves de producción."; exit 1; }
if [ -n "$(find "$APP" -maxdepth 1 -name '.env.production*')" ]; then
  echo "✗ Hay un .env.production* en $APP. Next lo cargaría. Sacalo antes de seguir."
  exit 1
fi
# Vacías y no sin definir: Next no pisa una variable que ya existe, aunque esté vacía.
export R2_ACCOUNT_ID= R2_ACCESS_KEY_ID= R2_SECRET_ACCESS_KEY= R2_BUCKET= R2_ENDPOINT= R2_PUBLIC_BASE_URL=
export VAPID_PUBLIC_KEY= VAPID_PRIVATE_KEY= VAPID_SUBJECT=
export EMAIL_HOST= EMAIL_PORT= EMAIL_USER= EMAIL_PASSWORD= EMAIL_FROM= RESEND_API_KEY=
export CRON_SECRET= OPENAI_API_KEY= ADMIN_EMAILS=
export APP_URL="http://localhost:$PORT" WEEK_COUNTS_DAYS_FROM="${WEEK_COUNTS_DAYS_FROM:-}"  # contra una base que no es local tiene que quedar vacía: con valor, el arranque falla (week-config.ts)
JWT_SECRET="$(openssl rand -hex 32)"
export JWT_SECRET
exec bash scripts/prod/with-db.sh preview bash -c 'cd "$1" && npx prisma generate && npx next build && exec npx next start -p "$2"' _ "$APP" "$PORT"
