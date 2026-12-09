#!/bin/bash
set -e

npm install --ignore-scripts 2>/dev/null || true

cd server && (npx ts-node ./scripts/apply-schema.ts || echo "Schema apply skipped (database unreachable from this environment)")
