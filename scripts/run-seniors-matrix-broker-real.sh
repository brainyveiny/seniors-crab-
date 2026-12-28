#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
: "${SENIORS_SYNAPSE_PYTHON:?Set isolated Synapse python executable}"
PY="$SENIORS_SYNAPSE_PYTHON"
W="$(mktemp -d "$PWD/.broker-synapse.XXXXXX")"
cd "$W"
"$PY" -m synapse.app.homeserver --server-name broker.synthetic.invalid --config-path homeserver.yaml --generate-config --report-stats=no >/dev/null
"$PY" - <<'PY'
import yaml
p='homeserver.yaml';c=yaml.safe_load(open(p));c.update({
'listeners':[{'port':8397,'type':'http','tls':False,'bind_addresses':['127.0.0.1'],'resources':[{'names':['client'],'compress':False}]}],
'enable_registration':False,'federation_domain_whitelist':[],'trusted_key_servers':[],'allow_public_rooms_without_auth':False,'allow_public_rooms_over_federation':False,'allow_guest_access':False,'url_preview_enabled':False,'registration_shared_secret':'synthetic-broker-local-only-no-external-service'})
open(p,'w').write(yaml.safe_dump(c))
PY
"$PY" -m synapse.app.homeserver --config-path homeserver.yaml > server.log 2>&1 &
PID=$!
trap 'kill "$PID" 2>/dev/null || :; wait "$PID" 2>/dev/null || :' EXIT
for i in $(seq 1 120); do
 if curl -fsS http://127.0.0.1:8397/_matrix/client/versions >/dev/null 2>&1;then break;fi
 sleep 1
done
curl -fsS http://127.0.0.1:8397/_matrix/client/versions >/dev/null
"$PY" -m synapse._scripts.register_new_matrix_user --config homeserver.yaml --user syntheticbrokeradmin --password 'SyntheticBrokerAdmin1!' --admin http://127.0.0.1:8397 >/dev/null
cd "$ROOT"
node scripts/test-seniors-matrix-broker-real.mjs
