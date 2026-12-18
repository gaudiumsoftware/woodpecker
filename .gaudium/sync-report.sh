#!/usr/bin/env bash
# Relatório de sincronização do fork da Gaudium com o upstream, em Markdown.
# Só lê: busca o upstream e compara. Não altera nenhuma branch.
#
# Uso: .gaudium/sync-report.sh [--no-fetch] [--base <commit>] [--target <ref>] > relatorio.md
#   --base    ponto do último sync (padrão: merge-base da gaudium com o upstream)
#   --target  até onde comparar (padrão: upstream/main)
set -euo pipefail

UPSTREAM_REMOTE=${UPSTREAM_REMOTE:-upstream}
FORK_BRANCH=${FORK_BRANCH:-gaudium}
LIMIT=${LIMIT:-150}
FETCH=1
BASE=""
TARGET="$UPSTREAM_REMOTE/main"

while [ $# -gt 0 ]; do
  case "$1" in
    --no-fetch) FETCH=0 ;;
    --base) BASE=$2; shift ;;
    --target) TARGET=$2; shift ;;
    -h|--help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "opção desconhecida: $1" >&2; exit 2 ;;
  esac
  shift
done

cd "$(git rev-parse --show-toplevel)"
REGISTRY=${REGISTRY:-.gaudium/README.md}

if [ "$FETCH" = 1 ]; then
  echo "buscando $UPSTREAM_REMOTE..." >&2
  git fetch --quiet "$UPSTREAM_REMOTE"
fi
# A pasta .gaudium e a branch gaudium têm nomes parecidos: use sempre o commit da branch.
FORK=$(git rev-parse --verify "refs/heads/$FORK_BRANCH")
[ -n "$BASE" ] || BASE=$(git merge-base "$FORK" "$TARGET")

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

short() { git rev-parse --short "$1"; }
section() { printf '\n## %s\n\n' "$1"; }
# Lista no máximo LIMIT linhas e avisa quando cortar.
cap() { awk -v n="$LIMIT" 'NR<=n {print} END {if (NR>n) print "- … mais " NR-n " linhas"}'; }
# Imprime o arquivo, ou "Nada." se estiver vazio.
show() { if [ -s "$1" ]; then cat "$1"; else echo "_Nada._"; fi; }

UP_COUNT=$(git rev-list --count --no-merges "$BASE..$TARGET")
OURS_COUNT=$(git rev-list --count --no-merges "$TARGET..$FORK")

echo "# Relatório de sync: \`$FORK_BRANCH\` × \`$TARGET\`"
echo
echo "- Último sync (base): \`$(short "$BASE")\`, de $(git log -1 --format=%cs "$BASE")"
echo "- Upstream agora: \`$(short "$TARGET")\`, de $(git log -1 --format=%cs "$TARGET")"
echo "- Commits novos no upstream: **$UP_COUNT**"
echo "- Commits nossos na \`$FORK_BRANCH\`: $OURS_COUNT"
echo "- Gerado em $(date '+%Y-%m-%d %H:%M')"

if [ "$UP_COUNT" = 0 ]; then
  echo
  echo "Nada novo no upstream. Não há o que sincronizar."
  exit 0
fi

# 1 ---------------------------------------------------------------------------
section "1. Commits novos do upstream"
git log --no-merges --format='- `%h` %s (%cs)' "$BASE..$TARGET" | cap

# 2 ---------------------------------------------------------------------------
section "2. Arquivos mexidos dos dois lados (prováveis conflitos)"
git diff --name-only "$BASE" "$TARGET" -- | sort > "$TMP/theirs"
git diff --name-only "$BASE" "$FORK" -- | sort > "$TMP/ours"
comm -12 "$TMP/ours" "$TMP/theirs" | sed 's/.*/- `&`/' > "$TMP/both"
show "$TMP/both"

# 3 ---------------------------------------------------------------------------
section "3. Customizações afetadas"
: > "$TMP/reg"
{ grep -E '^\| *G-[0-9]+' "$REGISTRY" || true; } | while IFS='|' read -r _ id what _mine watch origin _rest; do
  id=$(echo "$id" | tr -d ' ')
  what=$(echo "$what" | sed 's/^ *//; s/ *$//')
  echo "$watch" | tr -d '`' | tr ',' '\n' | sed 's/^ *//; s/ *$//' | grep -v '^$' > "$TMP/paths" || true
  if [ -s "$TMP/paths" ]; then
    tr '\n' '\0' < "$TMP/paths" | xargs -0 git diff --name-status "$BASE" "$TARGET" -- > "$TMP/changed"
    if [ -s "$TMP/changed" ]; then
      {
        echo "- **$id** ($what): o upstream mexeu no que esta customização substitui. Porte o que fizer sentido."
        sed 's/^\([A-Z]\)[0-9]*	/\1 /; s/	/ → /; s/^/  - /' "$TMP/changed"
      } >> "$TMP/reg"
    fi
  fi
  pr=$(echo "$origin" | grep -oE '#[0-9]+' | head -1 || true)
  if [ -n "$pr" ]; then
    merged=$(git log --format='`%h` %s' --fixed-strings --grep="($pr)" "$BASE..$TARGET" | head -1)
    if [ -n "$merged" ]; then
      echo "- **$id** ($what): o upstream $pr entrou em $merged. A nossa cópia sai, e a linha do registro também." >> "$TMP/reg"
    fi
  fi
done
show "$TMP/reg"

# 4 ---------------------------------------------------------------------------
section "4. Telas"
echo "**Views e componentes criados, apagados ou renomeados**"
echo
git diff --name-status -M "$BASE" "$TARGET" -- web/src/views web/src/components \
  | awk -F'\t' '$NF ~ /\.test\.ts$/ {next} /^A/ {print "- nova: `" $2 "`"} /^D/ {print "- apagada: `" $2 "`"} /^R/ {print "- renomeada: `" $2 "` → `" $3 "`"}' \
  | cap > "$TMP/views"
show "$TMP/views"
echo
echo "**Rotas (\`web/src/router.ts\`)**"
echo
git diff -U0 "$BASE" "$TARGET" -- web/src/router.ts | grep -E '^[+-][^+-].*(path:|name:|component:)' > "$TMP/routes" || true
if [ -s "$TMP/routes" ]; then echo '```diff'; cap < "$TMP/routes"; echo '```'; else echo "_Nada._"; fi

# 5 ---------------------------------------------------------------------------
section "5. Textos da interface (chaves de \`en.json\`)"
echo "Chave nova costuma ser coisa nova na tela. Chave removida costuma ser funcionalidade que saiu."
echo
if command -v python3 > /dev/null; then
  python3 -I - "$BASE" "$TARGET" "$LIMIT" <<'PY'
import json, subprocess, sys

base, target, limit = sys.argv[1], sys.argv[2], int(sys.argv[3])
path = 'web/src/assets/locales/en.json'


def keys(rev):
    r = subprocess.run(['git', 'show', f'{rev}:{path}'], capture_output=True)
    if r.returncode:
        return set()
    out = set()

    def walk(node, prefix):
        if isinstance(node, dict):
            for k, v in node.items():
                walk(v, prefix + [k])
        else:
            out.add('.'.join(prefix))

    walk(json.loads(r.stdout), [])
    return out


old, new = keys(base), keys(target)
for title, items in (('Novas', sorted(new - old)), ('Removidas', sorted(old - new))):
    print(f'**{title}** ({len(items)})\n')
    if not items:
        print('_Nenhuma._\n')
        continue
    for k in items[:limit]:
        print(f'- `{k}`')
    if len(items) > limit:
        print(f'- … mais {len(items) - limit}')
    print()
PY
else
  echo "_python3 não encontrado: comparação de chaves pulada._"
fi

# 6 ---------------------------------------------------------------------------
section "6. API, banco, configuração e dependências"
echo "**Rotas da API (\`server/router/api.go\`)**"
echo
git diff -U0 "$BASE" "$TARGET" -- server/router/api.go | grep -E '^[+-][^+-].*\.(GET|POST|PUT|PATCH|DELETE|Any)\(' > "$TMP/api" || true
if [ -s "$TMP/api" ]; then echo '```diff'; cap < "$TMP/api"; echo '```'; else echo "_Nada._"; fi
echo
echo "**Migrações novas do banco**"
echo
git diff --name-status "$BASE" "$TARGET" -- server/store/datastore/migration \
  | awk -F'\t' '/^A/ && $2 !~ /_test\.go$/ && $2 ~ /\.go$/ {print "- `" $2 "`"}' > "$TMP/mig"
show "$TMP/mig"
echo
echo "**Variáveis de ambiente \`WOODPECKER_*\`**"
echo
git diff -U0 "$BASE" "$TARGET" -- cmd | grep -E '^\+[^+]' | grep -oE '"WOODPECKER_[A-Z0-9_]+"' | tr -d '"' | sort -u > "$TMP/env_add" || true
git diff -U0 "$BASE" "$TARGET" -- cmd | grep -E '^-[^-]' | grep -oE '"WOODPECKER_[A-Z0-9_]+"' | tr -d '"' | sort -u > "$TMP/env_del" || true
{
  comm -23 "$TMP/env_add" "$TMP/env_del" | sed 's/.*/- nova: `&`/'
  comm -13 "$TMP/env_add" "$TMP/env_del" | sed 's/.*/- removida: `&`/'
} > "$TMP/env"
show "$TMP/env"
echo
echo "**Dependências**"
echo
git diff --stat "$BASE" "$TARGET" -- go.mod web/package.json | sed '$d' | sed 's/^ */- /' > "$TMP/deps"
show "$TMP/deps"

section "Próximo passo"
echo "Siga \`.gaudium/SYNC.md\` a partir do passo 2."
