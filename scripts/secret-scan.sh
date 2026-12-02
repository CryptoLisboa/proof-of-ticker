#!/usr/bin/env bash
# Fails (exit 1) if a tracked or staged file looks like it holds a secret.
# Prints file:line only, never the matched value.
set -u

cd "$(git rev-parse --show-toplevel)" || exit 1

# Pattern for the banned project word, built so this file never holds it.
BANNED="mir""ror"

PATTERNS=(
  'sk-an[t]-'
  'CG-[A-Za-z0-9]{20,}'
  'AKIA[0-9A-Z]{16}'
  '-----BEGIN .*PRIVATE KEY-{5}'
  'xox[bp]-'
  'ghp_[A-Za-z0-9]{30,}'
)

fail=0

files=$( { git ls-files; git diff --cached --name-only --diff-filter=ACMR; } | sort -u )

while IFS= read -r f; do
  [ -z "$f" ] && continue
  [ -f "$f" ] || continue

  base=$(basename "$f")
  case "$base" in
    .env.example) ;;
    .env|.env.*)
      echo "$f:1 (forbidden env file)"
      fail=1
      ;;
  esac

  for p in "${PATTERNS[@]}"; do
    out=$(grep -nIE -e "$p" -- "$f" 2>/dev/null | cut -d: -f1)
    if [ -n "$out" ]; then
      while IFS= read -r n; do
        echo "$f:$n"
      done <<EOF
$out
EOF
      fail=1
    fi
  done

  out=$(grep -nIi -e "$BANNED" -- "$f" 2>/dev/null | cut -d: -f1)
  if [ -n "$out" ]; then
    while IFS= read -r n; do
      echo "$f:$n"
    done <<EOF
$out
EOF
    fail=1
  fi
done <<EOF
$files
EOF

if [ "$fail" -ne 0 ]; then
  echo "secret-scan: FAILED" >&2
  exit 1
fi

echo "secret-scan: clean"
exit 0
