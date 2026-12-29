#!/usr/bin/env bash
# Synthetic only: requires built Next app, embedded PostgreSQL and Synapse in
# an isolated Python environment. Starts no public listener and never uses
# the application's database or homeserver credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
: "${SENIORS_SYNAPSE_PYTHON:?Set isolated Synapse Python executable}"
: "${SENIORS_EMBEDDED_PG_MODULE:?Set isolated embedded PostgreSQL module}"
PY="$SENIORS_SYNAPSE_PYTHON"
W="$(mktemp -d)"
PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || :; wait "$PID" 2>/dev/null || :; fi; rm -rf -- "$W"; }
trap cleanup EXIT
cd "$W"
"$PY" -m synapse.app.homeserver --server-name portal.synthetic.invalid --config-path homeserver.yaml --generate-config --report-stats=no >/dev/null
"$PY" - <<'PY'
import secrets,yaml
p='homeserver.yaml';c=yaml.safe_load(open(p));c.update({
'listeners':[{'port':8398,'type':'http','tls':False,'bind_addresses':['127.0.0.1'],'resources':[{'names':['client'],'compress':False}]}],
'enable_registration':False,'federation_domain_whitelist':[],'trusted_key_servers':[],'allow_public_rooms_without_auth':False,'allow_public_rooms_over_federation':False,'allow_guest_access':False,'url_preview_enabled':False,'registration_shared_secret':secrets.token_hex(32)})
with open(p,'w') as f: yaml.safe_dump(c,f)
PY
"$PY" -m synapse.app.homeserver --config-path homeserver.yaml > server.log 2>&1 &
PID=$!
for i in $(seq 1 90); do
 if curl -fsS http://127.0.0.1:8398/_matrix/client/versions >/dev/null 2>&1;then break;fi
 kill -0 "$PID" 2>/dev/null || { echo 'Disposable Synapse stopped before readiness' >&2; exit 1; }; sleep 1
done
curl -fsS http://127.0.0.1:8398/_matrix/client/versions >/dev/null
PASSWORD="$("$PY" -c 'import secrets;print(secrets.token_hex(32))')"
"$PY" -m synapse._scripts.register_new_matrix_user --config homeserver.yaml --user syntheticportaladmin --password "$PASSWORD" --admin http://127.0.0.1:8398 >/dev/null
export SENIORS_PORTAL_TEST_SYNAPSE_ADMIN_TOKEN="$(SYNTHETIC_PASSWORD="$PASSWORD" "$PY" - <<'PY'
import os,json,urllib.request
data=json.dumps({'type':'m.login.password','identifier':{'type':'m.id.user','user':'syntheticportaladmin'},'password':os.environ['SYNTHETIC_PASSWORD']}).encode()
req=urllib.request.Request('http://127.0.0.1:8398/_matrix/client/v3/login',data=data,headers={'Content-Type':'application/json'})
with urllib.request.urlopen(req,timeout=20) as r: print(json.load(r)['access_token'])
PY
)"
unset PASSWORD
export SENIORS_PORTAL_TEST_SYNAPSE_ORIGIN='http://127.0.0.1:8398'
export SENIORS_PORTAL_TEST_SYNAPSE_SERVER='portal.synthetic.invalid'
cd "$ROOT"
node scripts/verify-seniors-messages-portal.mjs "$ROOT"
