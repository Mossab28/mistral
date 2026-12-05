#!/usr/bin/env bash
# Publie deploy-cf/dist/worker.js sur Cloudflare Workers (API REST, sans wrangler) et active l'adresse *.workers.dev.
# Besoin : CLOUDFLARE_API_TOKEN (droit Workers Scripts: Edit). CF_ACCOUNT_ID facultatif (sinon le premier compte).
set -euo pipefail
cd "$(dirname "$0")"
NAME="${CF_WORKER_NAME:-tenir-le-reseau}"
API=https://api.cloudflare.com/client/v4
AUTH=(-H "Authorization: Bearer $CLOUDFLARE_API_TOKEN")
ACC="${CF_ACCOUNT_ID:-$(curl -s "${AUTH[@]}" "$API/accounts" | python3 -c 'import json,sys;print(json.load(sys.stdin)["result"][0]["id"])')}"

# Première publication : migration qui crée la classe Room ; ensuite, plus de migration.
HAS=$(curl -s -o /dev/null -w '%{http_code}' "${AUTH[@]}" "$API/accounts/$ACC/workers/scripts/$NAME/settings")
MIG='"migrations":{"new_tag":"v1","new_sqlite_classes":["Room"]},'
[ "$HAS" = 200 ] && MIG=''
META='{"main_module":"worker.js","compatibility_date":"2025-01-01",'"$MIG"'"bindings":[{"type":"durable_object_namespace","name":"ROOM","class_name":"Room"}]}'

curl -s -X PUT "${AUTH[@]}" "$API/accounts/$ACC/workers/scripts/$NAME" \
  -F "metadata=$META;type=application/json" \
  -F "worker.js=@dist/worker.js;type=application/javascript+module" \
  | python3 -c 'import json,sys;d=json.load(sys.stdin);print("upload:",d["success"],d.get("errors"))'

curl -s -X POST "${AUTH[@]}" -H 'Content-Type: application/json' "$API/accounts/$ACC/workers/scripts/$NAME/subdomain" \
  -d '{"enabled":true,"previews_enabled":false}' >/dev/null
SUB=$(curl -s "${AUTH[@]}" "$API/accounts/$ACC/workers/subdomain" | python3 -c 'import json,sys;print(json.load(sys.stdin)["result"]["subdomain"])')
echo "https://$NAME.$SUB.workers.dev"
