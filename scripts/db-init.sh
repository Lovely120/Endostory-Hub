#!/bin/sh
# Équivalent Linux/macOS de db-init.ps1 (utile sur le serveur).  Usage : sh scripts/db-init.sh [--no-seed]
set -e
cd "$(dirname "$0")/.."
for f in supabase/migrations/*.sql $( [ "$1" = "--no-seed" ] || echo supabase/seed.sql ); do
  echo "-> $f"
  docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < "$f"
done
echo "Base initialisée."
