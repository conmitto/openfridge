#!/usr/bin/env bash
# Applies every pending migration in prisma/migrations to the database DATABASE_URL names, then
# prints what is applied. A second run applies nothing. On release day DATABASE_URL is the
# openfridge_migrate user's connection string, never the app's.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?Set DATABASE_URL to the openfridge_migrate connection string}"
npx prisma migrate deploy
npx prisma migrate status
