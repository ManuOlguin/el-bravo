#!/usr/bin/env bash
# Corre un comando contra la base de producción o contra la copia, sin mostrar la clave.
#   bash scripts/prod/with-db.sh preview    npx prisma migrate deploy
#   bash scripts/prod/with-db.sh production npx prisma migrate status     (solo una persona, en su terminal)
set -euo pipefail
cd "$(dirname "$0")/../.."

TARGET="${1:?Falta el destino: production o preview}"
shift
[ $# -gt 0 ] || { echo "✗ Falta el comando"; exit 1; }
# Las claves de producción se quedan en la carpeta principal: en un worktree, Next las cargaría solo.
MAIN_ROOT="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
PROD_FILE="${PROD_ENV_FILE:-$MAIN_ROOT/.env.production.local}"
case "$TARGET" in
  production) FILE="$PROD_FILE" ;;
  preview) FILE=.env.preview.local ;;
  *) echo "✗ Destino desconocido: $TARGET"; exit 1 ;;
esac

read_url() { grep -E '^DATABASE_URL=' "$1" 2>/dev/null | head -1 | sed -E 's/^DATABASE_URL="?([^"]*)"?$/\1/'; }
URL="$(read_url "$FILE" || true)"
[[ "$URL" == mysql://* ]] || { echo "✗ No hay DATABASE_URL en el archivo de $TARGET"; exit 1; }

# <base>@<host>/<usuario>: lo mismo que piden los scripts en --confirm-db. La copia puede compartir base y host.
# La dirección va por el entorno y el error no la repite: el de `new URL` muestra la clave.
identity() {
  URL_TO_READ="$1" node -e '
    try {
      const u = new URL(process.env.URL_TO_READ);
      if (!u.hostname || `${u.pathname}${u.search}${u.hash}`.includes("@")) throw 0;
      console.log(`${u.pathname.slice(1)}@${u.hostname}/${decodeURIComponent(u.username)}`);
    } catch {
      console.error("✗ DATABASE_URL no se puede leer. Si la clave tiene caracteres como # / ? @ %, van escapados.");
      process.exit(1);
    }'
}
ID="$(identity "$URL")"
if [ "$TARGET" = preview ]; then
  PROD="$(read_url "$PROD_FILE" || true)"
  [ -n "$PROD" ] || { echo "✗ No encuentro la dirección de producción: no puedo comprobar que esto no sea producción."; exit 1; }
  A="$(identity "$PROD" | tr '[:upper:]' '[:lower:]')"
  B="$(printf '%s' "$ID" | tr '[:upper:]' '[:lower:]')"
  # Mismo host y usuario es el mismo cluster, aunque cambie el nombre de la base.
  if [ "${A#*@}" = "${B#*@}" ]; then
    echo "✗ La copia y producción tienen el mismo host y usuario. No corro nada."
    exit 1
  fi
fi

echo "Destino: $TARGET · $ID"
echo "Comando: $*"
if [ "$TARGET" = production ]; then
  [ -t 0 ] || { echo "✗ Esto lo corre una persona en su terminal."; exit 1; }
  read -r -p "Esto corre contra PRODUCCIÓN. Escribí 'si' para seguir: " OK
  [ "$OK" = "si" ] || { echo "Cancelado."; exit 1; }
fi
DATABASE_URL="$URL" "$@"
