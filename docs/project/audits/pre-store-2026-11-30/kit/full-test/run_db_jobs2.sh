# Re-run the history suites on the final 0015, then the database CI jobs not covered by the first script.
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

for suite in gm20_canonical gm21_canonical gm23_upgrade gm23_canonical; do
  step "$suite" python "scripts/${suite}_check.py"
  step "$suite-clean" python "scripts/${suite}_check.py" --cleanup
done

if fresh_backend gm06b; then
  step gm06-schema python scripts/gm06_schema_check.py --report "$tmp/gm06-schema.json"
fi
drop_backend

if fresh_backend gm08; then
  step gm08-import python scripts/gm08_import_check.py --report "$tmp/gm08-sql.json"
  step gm08-bundle python scripts/gm08_real_bundle_check.py --input supabase/seed/draft/gm08-survey-v0.4.1/bundle.json --report "$tmp/gm08-bundle.json" --readback "$tmp/gm08-readback.json"
fi
drop_backend

if fresh_backend gm18; then
  step gm18-sql python scripts/gm18_eligibility_check.py --report "$tmp/gm18-sql.json"
  GM18_PYTHON=python step gm18-http node scripts/gm18_http_check.mjs
  step gm18-dish python scripts/gm18_dish_check.py --report "$tmp/gm18-dish.json"
fi
drop_backend

if step gm40-start npm run qa:start -- --run-id gm40-h30 --api-port 54371 --db-port 54372; then
  step gm40-catalogue python scripts/gm40_catalogue_check.py --qa-manifest .work/qa/gm40-h30/manifest.json --report "$tmp/gm40.json"
fi
step gm40-stop npm run qa:stop -- --run-id gm40-h30
echo ALLDONE2
