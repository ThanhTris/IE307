# Run the remaining database CI jobs one at a time, each on a fresh local database, like CI does.
cd /c/Code/IE307/Project || exit 1
export PYTHONUTF8=1
OUT=.work/full-test
tmp="$OUT/ci-tmp"; mkdir -p "$tmp"
step() { name="$1"; shift; "$@" > "$OUT/ci-$name.log" 2>&1; code=$?; echo "$name exit $code"; return $code; }
fresh_backend() {
  step "start-$1" npm run backend:start || return 1
}
drop_backend() {
  npm run backend:stop >> "$OUT/ci-stop.log" 2>&1
  # Only the volume this run just created.
  docker volume rm supabase_db_gi-cung-duoc-local >> "$OUT/ci-stop.log" 2>&1
}

fresh_backend policy && step dish-policy python scripts/dish_policy_sql_check.py
drop_backend

if fresh_backend history; then
  step gm21-sql python scripts/gm21_history_check.py --report "$tmp/gm21-sql.json"
  GM21_PYTHON=python step gm21-http node scripts/gm21_http_check.mjs
  GM21_PYTHON=python step gm21-lifecycle node scripts/gm21_lifecycle_check.mjs
  GM20_PYTHON=python step gm21-upstream node scripts/gm21_upstream_regression.mjs gm20
  step gm17-access python scripts/gm17_access_check.py --report "$tmp/gm21-access.json"
fi
drop_backend

if fresh_backend schema; then
  step gm06-smoke npm run backend:smoke
  step gm06-canonical python scripts/gm06_canonical_check.py --report "$tmp/gm06-canonical.json"
  step gm06-http python scripts/gm06_isolated_http_check.py --report "$tmp/gm06-http.json"
  step gm06-tap npm run backend:test
fi
drop_backend

GM_V4_PYTHON=python GM_V4_REPORT_PATH="$tmp/dish-v4-api.json" step dish-v4 python scripts/dish_v4_ci.py run
step dish-v4-cleanup python scripts/dish_v4_ci.py cleanup

if step gm48-start npm run qa:start -- --run-id gm48-ci --api-port 55481 --db-port 55482; then
  step gm48-tick python scripts/gm48_hosted_tick_check.py --qa-manifest .work/qa/gm48-ci/manifest.json --cron
fi
step gm48-stop npm run qa:stop -- --run-id gm48-ci
echo ALLDONE
