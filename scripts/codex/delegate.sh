#!/bin/bash
# Fail-closed wrapper: usage gate, credential-protection check, then codex exec with the locked profile.
set -u
PROFILE=locked; [ "${MODE:-}" = implement ] && PROFILE=implement  # implement: writes only to /root/codex-work
D=/root/codex-cli; C=$D/node_modules/.bin/codex; MAX=80
for a in "$@"; do case "$a" in -s*|--sandbox*|-c*|--config*|--dangerously*|--add-dir*|-p*|--profile*|--approve-for-me|--cloud|--trust|--ignore-user-config) echo "STOP: option $a is not allowed"; exit 3;; esac; done
L=${LIMITS_FILE:+$(cat "$LIMITS_FILE")}; [ -n "$L" ] || L=$(python3 $D/limits.py)
printf '%s' "$L" | python3 -c '
import json,sys
try:
    r=json.load(sys.stdin)["rateLimits"]; u=[float(r[k]["usedPercent"]) for k in("primary","secondary")]
except Exception: print("STOP: usage could not be read"); sys.exit(1)
print("usage 5h=%g%% week=%g%% credits=%s"%(u[0],u[1],(r.get("credits") or {}).get("balance")))
m=float(sys.argv[1])
if u[0]>m: print("STOP: 5h usage is over %g%%"%m); sys.exit(1)
# The weekly window has no 80% limit; stop only once it is used up, because credits would be spent.
if u[1]>=100: print("STOP: weekly allowance is used up; running would spend credits"); sys.exit(1)' $MAX || exit 4
# Probe the selected profile for real: no credential read, no write outside the work folder, no network.
P=$($C sandbox -P $PROFILE -- /bin/bash -c '
head -c1 /root/.codex/auth.json >/dev/null 2>&1 && echo credentials
for d in /root /root/.codex /root/codex-cli /home/user /home/user/mainichi-quest; do
  f=$d/.codex-write-probe; ( : > "$f" ) 2>/dev/null && { unlink "$f"; echo "write:$d"; }
done
curl -s -o /dev/null -m 5 https://chatgpt.com 2>/dev/null && echo network
echo probed' 2>/dev/null)
[ "$P" = probed ] && grep -q '^default_permissions = "locked"' /root/.codex/config.toml || { echo "STOP: sandbox protection is not active: "$P; exit 5; }
echo "sandbox protection: active"
[ "${CHECK_ONLY:-}" ] && exit 0
[ $PROFILE = implement ] && cd /root/codex-work
exec $C exec --ephemeral --json -c "default_permissions=\"$PROFILE\"" "$@" </dev/null
