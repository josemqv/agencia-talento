#!/usr/bin/env bash
# Publica dist/ en la rama deploy, la que descarga Hostinger. Se ejecuta desde el
# repositorio (lo usa .github/workflows/deploy.yml):  bash scripts/publish-deploy.sh dist
#
# Nunca sube uploads/ ni api/config.php, y nunca los borra: como no están en la
# rama, el `git pull` del hosting no los toca. El .gitignore de public/ viaja en
# la rama para que tampoco los borre un `git clean -fd`. No se usa --force: el hosting
# necesita que la rama conserve su historia.
set -euo pipefail

branch=${DEPLOY_BRANCH:-deploy}
dist=$(cd "${1:-dist}" && pwd)

die() {
  echo "ERROR: $*" >&2
  exit 1
}

for required in index.html .htaccess .gitignore modelo.php sitemap.php robots.php api/auth.php api/backup.php api/.user.ini; do
  [ -f "$dist/$required" ] || die "falta $required en $dist (¿se ejecutó npm run build?)"
done
forbidden=$(cd "$dist" && find . \( -ipath './uploads*' -o -iname '*.sql' \
  -o \( -ipath './api/config*' ! -name config.example.php \) \) -print)
[ -z "$forbidden" ] || die "dist/ contiene archivos que no se pueden publicar:
$forbidden"

temp=$(mktemp -d)
work="$temp/deploy"
local_branch="publicar-$$"
cleanup() {
  git worktree remove --force "$work" 2>/dev/null || true
  git branch -q -D "$local_branch" 2>/dev/null || true
  rm -rf "$temp"
}
trap cleanup EXIT

status=0
git ls-remote --exit-code --heads origin "$branch" >/dev/null || status=$?
case $status in
  0)
    git fetch -q origin "$branch"
    git worktree add -q -b "$local_branch" "$work" FETCH_HEAD
    ;;
  2) git worktree add -q --orphan -b "$local_branch" "$work" ;; # Primera publicación.
  *) die "no se pudo consultar la rama $branch en origin" ;;
esac

# Si alguien los subió a mano a la rama, quitarlos aquí los borraría del hosting.
tracked=$(git -C "$work" ls-files | grep -iE '^(uploads/|api/config\.php$)' || true)
[ -z "$tracked" ] || die "la rama $branch contiene archivos que solo deben estar en el hosting:
$tracked"

git -C "$work" rm -r -q --ignore-unmatch . >/dev/null
cp -a "$dist/." "$work/"
git -C "$work" add -A --force

if git -C "$work" diff --cached --quiet; then
  echo "Sin cambios que publicar."
  exit 0
fi
git -C "$work" -c user.name="github-actions[bot]" \
  -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit -q -m "Publicar ${GITHUB_SHA:-$(git rev-parse HEAD)}"
git -C "$work" push -q origin "HEAD:refs/heads/$branch"
echo "Publicado en la rama $branch."
