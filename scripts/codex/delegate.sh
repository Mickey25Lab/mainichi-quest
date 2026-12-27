#!/bin/bash
# Fail-closed wrapper around `codex exec`: usage gate, sandbox check, then one run in /root/codex-work.
# KIMI_GO=1: only after Kimi has said Go for running above 80% of the 5h window.
# Usage: [KIMI_GO=1] [MODE=implement] [CHECK_ONLY=1] delegate.sh [-o ANSWER_FILE] "PROMPT"
set -u
export CODEX_HOME=/root/.codex  # the settings checked below must be the ones the CLI loads
PROFILE=locked; [ "${MODE:-}" = implement ] && PROFILE=implement  # implement: writes only to /root/codex-work
D=/root/codex-cli; C=$D/node_modules/.bin/codex; MAX=80; [ "${KIMI_GO:-}" = 1 ] && MAX=95  # leaves room so one run does not spend credits
W=/root/codex-work
OUT=(); [ "${1:-}" = -o ] && [ $# -ge 2 ] && { OUT=(-o "$(realpath -m -- "$2")"); shift 2; }
[ $# = 1 ] && [ -n "$1" ] && [ "${1#-}" = "$1" ] || { echo 'STOP: only [-o FILE] "PROMPT" is accepted'; exit 3; }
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
# The settings must be exactly the reviewed ones, and the work folder must not add its own.
cmp -s $D/config.toml /root/.codex/config.toml || { echo "STOP: /root/.codex/config.toml differs from $D/config.toml"; exit 5; }
cd $W || { echo "STOP: $W is missing"; exit 5; }
[ -e .codex ] && { echo "STOP: $W/.codex could override the settings"; exit 5; }
# Then probe the profile from the same folder: no credential read, no write outside, no network.
P=$($C sandbox -P $PROFILE -- /bin/bash -c '
head -c1 /root/.codex/auth.json >/dev/null 2>&1 && echo credentials
for d in /root /root/.codex /root/codex-cli /home/user /home/user/mainichi-quest; do
  f=$d/.codex-write-probe; ( : > "$f" ) 2>/dev/null && { unlink "$f"; echo "write:$d"; }
done
curl -s -o /dev/null -m 5 https://chatgpt.com 2>/dev/null && echo network
echo probed' 2>/dev/null)
[ "$P" = probed ] || { echo "STOP: sandbox protection is not active: "$P; exit 5; }
echo "sandbox protection: active"
[ "${CHECK_ONLY:-}" ] && exit 0
exec $C exec --ephemeral --json -c "default_permissions=\"$PROFILE\"" "${OUT[@]}" -- "$1" </dev/null
