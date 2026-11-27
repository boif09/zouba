#!/usr/bin/env bash
set -Eeuo pipefail

# ============================================================
# Despliegue de Zǒu ba en el servidor (patrón de repartos-app).
#   ./deploy-zouba.sh
# Los audios se generan en el PC y se suben aparte con tools/upload-media.sh.
# ============================================================

APP_DIR="${APP_DIR:-/var/www/zouba/app}"
PM2_APP="${PM2_APP:-zouba}"
DB_PATH="${DB_PATH:-/var/lib/zouba/zouba.db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/zouba}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3020/api/health}"

log() { printf '\n\033[1;34m[Zǒu ba]\033[0m %s\n' "$1"; }
error() { printf '\n\033[1;31m[ERROR]\033[0m %s\n' "$1" >&2; }

if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null
fi

on_error() {
  local exit_code=$?
  error "El despliegue ha fallado (código $exit_code). Logs: pm2 logs $PM2_APP --lines 100"
  exit "$exit_code"
}
trap on_error ERR

for cmd in git node npm pm2 curl sqlite3; do
  command -v "$cmd" >/dev/null 2>&1 || { error "No se encuentra el comando '$cmd'."; exit 1; }
done

cd "$APP_DIR"
[[ -d .git ]] || { error "$APP_DIR no es un repositorio Git."; exit 1; }
BRANCH="${BRANCH:-$(git branch --show-current)}"
BRANCH="${BRANCH:-main}"
log "Aplicación: $APP_DIR · rama $BRANCH · Node $(node -v)"

if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  error "Hay cambios locales en archivos controlados por Git:"
  git status --short
  exit 1
fi

git fetch origin "$BRANCH"
PREVIOUS_COMMIT="$(git rev-parse HEAD)"
REMOTE_COMMIT="$(git rev-parse "origin/$BRANCH")"

if [[ -f "$DB_PATH" ]]; then
  log "Copia de seguridad de la base de datos..."
  mkdir -p "$BACKUP_DIR"
  sqlite3 "$DB_PATH" ".backup '$BACKUP_DIR/zouba-$(date +%Y%m%d-%H%M%S).db'"
  ls -1t "$BACKUP_DIR"/zouba-*.db | tail -n +31 | xargs -r rm --
fi

if [[ "$PREVIOUS_COMMIT" != "$REMOTE_COMMIT" ]]; then
  log "Aplicando $PREVIOUS_COMMIT..$REMOTE_COMMIT:"
  git log --oneline "$PREVIOUS_COMMIT..$REMOTE_COMMIT"
  git pull --ff-only origin "$BRANCH"
else
  log "El código ya está al día; se recompila el contenido igualmente."
fi

log "Tests y compilación del contenido..."
npm test
npm run content:build

log "Reiniciando la aplicación..."
if pm2 describe "$PM2_APP" >/dev/null 2>&1; then
  pm2 restart ecosystem.config.cjs --only "$PM2_APP" --update-env
else
  pm2 start ecosystem.config.cjs
fi
pm2 save

for attempt in $(seq 1 15); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    log "Despliegue completado: $(git rev-parse --short HEAD) responde en $HEALTH_URL"
    exit 0
  fi
  sleep 1
done

error "La aplicación no responde en $HEALTH_URL."
pm2 logs "$PM2_APP" --lines 40 --nostream || true
error "Para volver atrás: cd $APP_DIR && git checkout $PREVIOUS_COMMIT && pm2 restart $PM2_APP"
exit 1
