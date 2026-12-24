#!/usr/bin/env bash
# Creates apps/web/.env.local for local development. Needs `pnpm db:start` first. Never overwrites an existing file.
set -euo pipefail
cd "$(dirname "$0")/.."
target=apps/web/.env.local
if [ -e "$target" ]; then echo "$target already exists; left as it is."; exit 0; fi
key=$(supabase status -o json 2>/dev/null | grep -o 'sb_secret_[A-Za-z0-9_-]*' | head -1) || true
if [ -z "$key" ]; then echo "Local Supabase is not running. Run pnpm db:start first." >&2; exit 1; fi
sed "s|^SUPABASE_SECRET_KEY=.*|SUPABASE_SECRET_KEY=$key|" .env.example > "$target"
echo "Created $target."
