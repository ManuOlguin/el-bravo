#!/usr/bin/env bash
# Copia de seguridad de producción, fuera del repositorio y legible solo por vos. Solo lee.
#   bash scripts/prod/with-db.sh production bash scripts/prod/backup.sh
set -euo pipefail
: "${DATABASE_URL:?Correlo con with-db.sh}"
export DATABASE_URL
DUMP="${MYSQLDUMP_BIN:-/opt/homebrew/opt/mysql@8.4/bin/mysqldump}"
DIR="${BACKUP_DIR:-$HOME/ElBravo-backups}"
umask 077
mkdir -p "$DIR"
OUT="$DIR/elbravo-$(date +%Y%m%d-%H%M%S).sql"
part() { node -e 'const u = new URL(process.env.DATABASE_URL); console.log({ host: u.hostname, port: u.port || "4000", user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password), db: u.pathname.slice(1) }[process.argv[1]])' "$1"; }
HOST="$(part host)"
# mysqldump --single-transaction usa SAVEPOINT entre tabla y tabla, y TiDB Cloud lo pierde
# ("SAVEPOINT sp does not exist"). En TiDB la foto de un mismo instante se pide con tidb_snapshot,
# que es lo que hace Dumpling: la sesión lee todo como estaba hace unos segundos y no puede escribir.
case "$HOST" in
  *.tidbcloud.com) MODES=("instantanea" "sin-instantanea") ;;
  *) MODES=("transaccion") ;;
esac
dump() {
  local consistency=()
  case "$1" in
    transaccion) consistency=(--single-transaction) ;;
    instantanea) consistency=(--skip-lock-tables "--init-command=SET @@tidb_snapshot = DATE_SUB(NOW(), INTERVAL 5 SECOND)") ;;
    sin-instantanea) consistency=(--skip-lock-tables) ;;
  esac
  MYSQL_PWD="$(part pass)" "$DUMP" \
    --host="$HOST" --port="$(part port)" --user="$(part user)" \
    --ssl-mode=VERIFY_IDENTITY --ssl-ca=/etc/ssl/cert.pem \
    "${consistency[@]}" --set-gtid-purged=OFF --column-statistics=0 --no-tablespaces \
    "$(part db)" > "$OUT.partial" && tail -1 "$OUT.partial" | grep -q "Dump completed"
}
DONE=""
for MODE in "${MODES[@]}"; do
  if dump "$MODE"; then DONE="$MODE"; break; fi
  echo "· El modo \"$MODE\" no terminó; lo de arriba es el motivo."
  rm -f "$OUT.partial"
done
[ -n "$DONE" ] || { echo "✗ No se pudo hacer la copia."; exit 1; }
mv "$OUT.partial" "$OUT"
echo "✓ $OUT ($(du -h "$OUT" | cut -f1), $(grep -c '^CREATE TABLE' "$OUT") tablas, modo: $DONE)"
[ "$DONE" != "sin-instantanea" ] || echo "  Ojo: sin foto de un mismo instante. Si alguien cargó algo en esos segundos, puede quedar a medias."
