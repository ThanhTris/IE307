#!/usr/bin/env python3
"""Local server timeout worker. Never resets/migrates a database or reads votes."""
import importlib.util
import hashlib
import hmac
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time

ROOT=Path(__file__).resolve().parents[1]
# ADR-032: the active set is grouped by feature; the numbered history is archived.
CURRENT_MIGRATIONS=ROOT/"supabase/migrations"
ARCHIVED_MIGRATIONS=ROOT/"supabase/archive/migrations-2026-11"
DEFINITION=re.compile(
    r"alter\s+function\s+([\w.]+)\s*\([^;]*?\)\s+rename\s+to\s+(\w+)\s*;"
    r"|create(?:\s+or\s+replace)?\s+function\s+([\w.]+)\s*\(.*?\bas\s+(\$\w*\$)(.*?)\4", re.I | re.S)


def current_definitions(directory=CURRENT_MIGRATIONS):
    """Final body of every function after replaying creates and renames of the active migrations."""
    bodies={}
    for path in sorted(directory.glob("*.sql")):
        for old,new,name,_,body in DEFINITION.findall(path.read_text(encoding="utf-8")):
            if old:
                old=old.lower()
                if old in bodies: bodies[old.rsplit(".",1)[0]+"."+new.lower()]=bodies.pop(old)
            else:
                bodies[name.lower()]=body
    return bodies


def detect_source_set(db):
    """'archive' for a database built from the pre-ADR-032 files, otherwise 'baseline'."""
    if db.psql("select to_regclass('supabase_migrations.schema_migrations') is not null;").strip()!="t":
        return "baseline"
    first=db.psql("select name from supabase_migrations.schema_migrations where version='0001';").strip()
    return "archive" if first.endswith("core_schema") else "baseline"


def run_hidden_process(args, **kwargs):
    """Keep recurring Docker calls from opening console windows on Windows."""
    if os.name == 'nt':
        kwargs['creationflags'] = kwargs.get('creationflags', 0) | subprocess.CREATE_NO_WINDOW
    return subprocess.run(args, **kwargs)


class QAContainerDB:
    """Read/tick only the explicitly named, project-labeled v4 QA container."""
    def __init__(self,container,project_id=None,workdir=None):
        project_id=project_id or container.removeprefix("supabase_db_")
        expected_suffix=re.sub(r"^supabase_db_ie307-dish-v4-qa-", "", container)
        if (not re.fullmatch(r"supabase_db_ie307-dish-v4-qa-[0-9]{8}(?:-[0-9]+-[0-9]+)?",container)
                or project_id!="ie307-dish-v4-qa-"+expected_suffix
                or container!="supabase_db_"+project_id
                or not re.fullmatch(r"ie307-dish-v4-qa-[0-9]{8}(?:-[0-9]+-[0-9]+)?",project_id)):
            raise ValueError("QA worker accepts only the dedicated IE307 dish-v4 QA container")
        result=run_hidden_process(["docker","inspect",container],capture_output=True,text=True,encoding="utf-8",timeout=15)
        if result.returncode: raise RuntimeError("QA_DB_CONTAINER_NOT_FOUND")
        info=json.loads(result.stdout)[0]
        labels=info.get("Config",{}).get("Labels") or {}
        actual_workdir=Path(labels.get("com.supabase.cli.workdir","")).resolve()
        if info.get("Name")!="/"+container or not info.get("State",{}).get("Running"):
            raise RuntimeError("QA_DB_CONTAINER_NOT_RUNNING")
        workdir_parts=re.split(r"[/\\]",str(actual_workdir))
        if (labels.get("com.supabase.cli.project")!=project_id
                or workdir_parts[-2:]!=["review-results",project_id.removeprefix("ie307-")]
                or not (actual_workdir.is_relative_to(ROOT/".work"/"ci") or actual_workdir.is_relative_to(ROOT/"review-results"))):
            raise RuntimeError("QA_DB_CONTAINER_OWNERSHIP_MISMATCH")
        if workdir and Path(workdir).resolve()!=actual_workdir:
            raise RuntimeError("QA_DB_WORKDIR_MISMATCH")
        config=(actual_workdir/"supabase"/"config.toml").read_text(encoding="utf-8")
        if (not re.search(r'^project_id\s*=\s*"'+re.escape(project_id)+r'"\s*$',config,re.M)
                or not re.search(r'^port\s*=\s*54361\s*$',config,re.M)
                or not re.search(r'^port\s*=\s*54362\s*$',config,re.M)):
            raise RuntimeError("QA_DB_CONFIG_MISMATCH")
        image=info.get("Config",{}).get("Image","")
        if not image.startswith(("public.ecr.aws/supabase/postgres:17","ghcr.io/supabase/postgres:17","supabase/postgres:17")):
            raise RuntimeError("QA_DB_POSTGRES17_REQUIRED")
        self.container=container
        self.database="postgres"
        self.is_dish_v4_qa=True
        self.qa_project_id=project_id
        if not self.psql("select current_setting('server_version');").strip().startswith("17."):
            raise RuntimeError("QA_DB_POSTGRES17_REQUIRED")

    def psql(self,sql):
        result=run_hidden_process(["docker","exec","-i",self.container,"psql","-X","-q","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-v","VERBOSITY=sqlstate","-At"],input=sql,capture_output=True,text=True,encoding="utf-8",timeout=30)
        if result.returncode:
            code=re.search(r"ERROR:\s+([0-9A-Z]{5})(?:[:\s]|$)",result.stderr)
            raise RuntimeError("QA_PSQL_ERROR_"+(code.group(1) if code else "PROCESS"))
        return result.stdout

    def transaction(self,sql):
        return self.psql(sql)


class ManifestQAContainerDB:
    """Read/tick only the project named by a sealed GM-03 runtime manifest."""
    def __init__(self, manifest_path, worker_nonce):
        self.manifest_path = Path(manifest_path).resolve(strict=True)
        self.manifest = json.loads(self.manifest_path.read_text(encoding='utf-8'))
        self._verify_manifest_file()
        if not re.fullmatch(r'[0-9a-f-]{36}', worker_nonce or ''):
            raise ValueError('QA_WORKER_NONCE_INVALID')
        self.worker_nonce = worker_nonce
        self.container = self.manifest.get('containerName')
        self.database = 'postgres'
        self.is_dish_v4_qa = True
        self.qa_project_id = self.manifest.get('projectId')
        self.run_id = self.manifest.get('runId')
        self.owner_uuid = self.manifest.get('ownerUuid')
        if not re.fullmatch(r'supabase_db_gm03qa-[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?', self.container or ''):
            raise ValueError('QA_CONTAINER_NAME_INVALID')
        if not re.fullmatch(r'gm03qa-[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?', self.qa_project_id or ''):
            raise ValueError('QA_PROJECT_ID_INVALID')
        if not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?', self.run_id or ''):
            raise ValueError('QA_RUN_ID_INVALID')
        if not re.fullmatch(r'[0-9a-f-]{36}', self.owner_uuid or ''):
            raise ValueError('QA_OWNER_UUID_INVALID')
        result = run_hidden_process(['docker', 'inspect', self.container], capture_output=True, text=True,
                                    encoding='utf-8', timeout=20)
        if result.returncode:
            raise RuntimeError('QA_DB_CONTAINER_NOT_FOUND')
        info = json.loads(result.stdout)[0]
        labels = info.get('Config', {}).get('Labels') or {}
        expected_workdir = str(self.manifest.get('workdir', '')).replace('\\', '/').rstrip('/').casefold()
        actual_workdir = str(labels.get('com.supabase.cli.workdir', '')).replace('\\', '/').rstrip('/').casefold()
        if (info.get('Name') != '/' + self.container or not info.get('State', {}).get('Running')
                or labels.get('com.supabase.cli.project') != self.qa_project_id or actual_workdir != expected_workdir):
            raise RuntimeError('QA_DB_CONTAINER_OWNERSHIP_MISMATCH')
        image = info.get('Config', {}).get('Image', '')
        if not image.startswith(('public.ecr.aws/supabase/postgres:17', 'ghcr.io/supabase/postgres:17', 'supabase/postgres:17')):
            raise RuntimeError('QA_DB_POSTGRES17_REQUIRED')
        if not self.psql("select current_setting('server_version');").strip().startswith('17.'):
            raise RuntimeError('QA_DB_POSTGRES17_REQUIRED')
        self.verify_manifest_runtime()

    def psql(self, sql):
        result = run_hidden_process(['docker', 'exec', '-i', self.container, 'psql', '-X', '-q', '-U', 'postgres',
                                     '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', '-At'],
                                    input=sql, capture_output=True, text=True, encoding='utf-8', timeout=60)
        if result.returncode:
            code = re.search(r'ERROR:\s+([0-9A-Z]{5})(?:[:\s]|$)', result.stderr)
            suffix = code.group(1) if code else 'PROCESS_' + str(result.returncode)
            raise RuntimeError('QA_PSQL_ERROR_' + suffix)
        return result.stdout

    def transaction(self, sql):
        return self.psql(sql)

    def _verify_manifest_file(self):
        manifest = self.manifest
        if manifest.get('format') != 'gm03-qa-manifest-v1' or manifest.get('schemaVersion') != '0.9.2':
            raise ValueError('QA_MANIFEST_VERSION_INVALID')
        if manifest.get('contractVersion') != 'dish-session-v4/roadmap-v2/GM-07.B':
            raise ValueError('QA_MANIFEST_CONTRACT_INVALID')
        expected = manifest.get('sealSha256')
        body = {key: value for key, value in manifest.items() if key != 'sealSha256'}
        canonical = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        actual = hashlib.sha256(canonical.encode('utf-8')).hexdigest()
        if not expected or not hmac.compare_digest(expected, actual):
            raise ValueError('QA_MANIFEST_SEAL_INVALID')

    def verify_manifest_runtime(self):
        root = Path(__file__).resolve().parents[1]
        for relative, expected in self.manifest.get('sourceFiles', {}).items():
            path = (root / relative).resolve(strict=True)
            if not path.is_relative_to(root) or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
                raise RuntimeError('QA_SOURCE_HASH_DRIFT')
        ledger_sql = "select coalesce(json_agg(json_build_object('version',version::text,'name',name) order by version),'[]'::json)::text from supabase_migrations.schema_migrations;"
        schema_sql = "select coalesce(json_agg(to_jsonb(v) order by v.schema_version),'[]'::json)::text from public.schema_versions v;"
        function_sql = (root / 'scripts/gm03_function_inventory.sql').read_text(encoding='utf-8')
        catalogue_sql = "select coalesce(json_agg(json_build_object('id',id,'sourceSha256',source_sha,'cardCount',jsonb_array_length(cards),'testOnly',test_only,'active',active) order by id),'[]'::json)::text from dish_v3_private.catalogues;"
        actual = {
            'migrationLedger': json.loads(self.psql(ledger_sql)),
            'schemaVersions': json.loads(self.psql(schema_sql)),
            'functions': json.loads(self.psql(function_sql)),
            'catalogues': json.loads(self.psql(catalogue_sql)),
        }
        canonical = lambda value: json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        if canonical(actual['migrationLedger']) != canonical(self.manifest.get('migrationLedger')):
            raise RuntimeError('QA_DATABASE_MIGRATION_LEDGER_DRIFT')
        if canonical(actual['schemaVersions']) != canonical(self.manifest.get('schemaVersions')):
            raise RuntimeError('QA_DATABASE_SCHEMA_VERSIONS_DRIFT')
        if canonical(actual['functions']) != canonical(self.manifest.get('functions')):
            raise RuntimeError('QA_DATABASE_FUNCTION_DEFINITION_OR_ACL_DRIFT')
        expected_catalogues = self.manifest.get('catalogues', {}).get('observed')
        if canonical(actual['catalogues']) != canonical(expected_catalogues):
            raise RuntimeError('QA_DATABASE_CATALOGUE_DRIFT')
        marker = self.psql("select owner_uuid::text from gm03_qa_private.owner_manifest where run_id='" + self.run_id + "';").strip()
        if marker != self.owner_uuid:
            raise RuntimeError('QA_DATABASE_OWNER_MARKER_MISMATCH')


def verify(db, source_set=None):
    source_set=source_set or detect_source_set(db)
    if source_set not in ("archive","baseline"):
        raise ValueError("Unknown migration source set")
    if db.psql("select to_regprocedure('dish_v3_private.tick()') is not null;").strip()!="t":
        raise RuntimeError("Apply/review the dish session migrations on the intended local DB first; this worker never applies them")
    if db.psql("select count(*) from public.schema_versions where schema_version='0.8.0' and contract_id='dish-session-v3/ADR-019';").strip()!="1":
        raise RuntimeError("Expected schema 0.8.0 is missing; review ledger before starting worker")
    has_v4=db.psql("select count(*) from public.schema_versions where schema_version='0.9.0' and contract_id='dish-session-v4/roadmap-v2/GM-07.B';").strip()=="1"
    has_v4_consent=db.psql("select count(*) from public.schema_versions where schema_version='0.9.1' and contract_id='dish-session-v4/roadmap-v2/GM-07.B';").strip()=="1"
    has_consent_policy_isolation=db.psql("select count(*) from public.schema_versions where schema_version='0.9.2' and contract_id='dish-session-v4/roadmap-v2/GM-07.B';").strip()=="1"
    has_canonical=db.psql("select count(*) from public.schema_versions where schema_version='0.12.0' and contract_id='dish-session-v4/roadmap-v2/GM-20.4';").strip()=="1"
    legacy_entrypoint="public.dish_session_unversioned_legacy" if has_v4 else "public.dish_session"
    legacy_names=[(legacy_entrypoint,"public.dish_session"),("dish_v3_private.tick","dish_v3_private.tick"),
      ("dish_v3_private.finish","dish_v3_private.finish"),("dish_v3_private.reconcile","dish_v3_private.reconcile"),
      ("dish_v3_private.view","dish_v3_private.view")]
    expected_sources={ARCHIVED_MIGRATIONS/"0026_dish_session_policy.sql":legacy_names}
    if has_v4:
        if db.psql("select to_regprocedure('dish_v4_private.tick()') is not null;").strip()!="t":
            raise RuntimeError("Schema 0.9.0 exists without the v4 policy worker entrypoint")
        expected_sources[ARCHIVED_MIGRATIONS/"0027_dish_session_v4.sql"]=[
          ("dish_v4_private.tick_baseline_0111" if has_canonical else "dish_v4_private.tick","dish_v4_private.tick")]
        if has_canonical:
            expected_sources[ARCHIVED_MIGRATIONS/"0027_dish_session_v4.sql"].append(
              ("dish_v4_private.finish_baseline_0111","dish_v4_private.finish"))
            expected_sources[ARCHIVED_MIGRATIONS/"0035_gm20_canonical_writer.sql"]=[
              ("dish_v4_private.tick","dish_v4_private.tick"),("dish_v4_private.finish","dish_v4_private.finish"),
              ("gm20_canonical_private.finish","gm20_canonical_private.finish"),
              ("gm20_canonical_private.save_history","gm20_canonical_private.save_history"),
              ("gm20_canonical_private.dispatch","gm20_canonical_private.dispatch"),
              ("gm20_canonical_private.result_projection","gm20_canonical_private.result_projection"),
              ("public.dish_session","public.dish_session")]
        if not has_v4_consent:
            raise RuntimeError("Schema 0.9.0 is missing the 0.9.1 account-consent snapshot migration")
        expected_sources[ARCHIVED_MIGRATIONS/"0029_dish_v4_history_consent.sql"]=[
          ("dish_v4_private.account_history_consent","dish_v4_private.account_history_consent"),
          ("dish_v4_private.member_history_default","dish_v4_private.member_history_default"),
          ("dish_v4_private.has_locked_history_consent","dish_v4_private.has_locked_history_consent"),
          ("dish_v4_private.pin_history_consent_scopes","dish_v4_private.pin_history_consent_scopes"),
          ("dish_v4_private.save_history","dish_v4_private.save_history")]
        consent_source="0031_history_consent_policy_isolation.sql" if has_consent_policy_isolation else "0029_dish_v4_history_consent.sql"
        expected_sources.setdefault(ARCHIVED_MIGRATIONS/consent_source,[]).append(
          ("gm21_private.prepare_consents","gm21_private.prepare_consents"))
    # Forward migrations replace or wrap these functions. Pin every wrapper as
    # well as its renamed predecessor; never accept the deployed body as source.
    upgrades = [
        ('0.23.0', '0047_dish_v4_podium_tiebreak.sql', [
            ('dish_v4_private.finish_baseline_0111', None),
            ('public.dish_session', 'public.dish_session_before_pace')]),
        ('0.24.0', '0048_canonical_podium_tiebreak.sql', [
            ('gm20_canonical_private.finish', None)]),
        ('0.25.0', '0049_round_two_cap_ceil.sql', [
            ('gm20_canonical_private.dispatch', None)]),
        ('0.26.0', '0050_preference_ranking.sql', [
            ('gm20_canonical_private.dispatch', None)]),
        ('0.30.0', '0054_room_rejoin_round_one.sql', [
            ('public.dish_session', 'public.dish_session_before_rejoin')]),
        ('0.31.0', '0055_lobby_ready.sql', [
            ('public.dish_session', 'public.dish_session_before_ready')]),
        ('0.31.1', '0056_ready_hardening.sql', [
            ('public.dish_session', None)]),
        ('0.31.2', '0057_ready_v4_only.sql', [
            ('public.dish_session', None)]),
        ('0.31.3', '0058_gm42_history_participants.sql', [
            ('public.dish_session', 'public.dish_session_before_gm42'),
            ('gm20_canonical_private.save_history', 'gm20_canonical_private.save_history_before_gm42')]),
        ('0.31.5', '0060_gm44_active_room.sql', [
            ('public.dish_session', 'public.dish_session_before_gm44')]),
        ('0.31.6', '0061_gm45_room_realtime.sql', [
            ('gm45_private.publish_room_version', None)]),
        ('0.31.7', '0062_gm46_has_recent_history.sql', [
            ('public.dish_session', 'public.dish_session_before_gm46')]),
    ]
    if has_canonical:
        for version, filename, changes in upgrades:
            applied = db.psql("select count(*) from public.schema_versions where schema_version='" + version + "';").strip()
            if applied != '1':
                continue
            for function, renamed in changes:
                for entries in expected_sources.values():
                    for entry in list(entries):
                        if entry[0] == function:
                            entries.remove(entry)
                            if renamed:
                                entries.append((renamed, entry[1]))
                expected_sources.setdefault(ARCHIVED_MIGRATIONS/filename, []).append((function, function))
    # Both sets check the same function names. The baseline files already use the final names, so their
    # bodies come from replaying the active migrations (which also follows later renames and replacements).
    bodies=current_definitions() if source_set=="baseline" else {}
    checks=[]
    for source_path,functions in expected_sources.items():
      if source_set=="baseline":
        for name,_ in functions:
          if name not in bodies: raise RuntimeError("Cannot verify source function "+name)
          checks.append((name,bodies[name]))
        continue
      source=source_path.read_text(encoding="utf-8")
      for name,source_name in functions:
        found=re.search(r"create(?: or replace)? function "+re.escape(source_name)+r"\(.*? as \$\$(.*?)\$\$;",source,re.S)
        if not found: raise RuntimeError("Cannot verify source function "+source_name)
        checks.append((name,found[1]))
    for name,body in checks:
        expected=hashlib.sha256(body.encode("utf-8")).hexdigest()
        actual=db.psql("select encode(extensions.digest(convert_to(replace(p.prosrc,chr(13)||chr(10),chr(10)),'UTF8'),'sha256'),'hex') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='"+name.split(".")[0]+"' and p.proname='"+name.split(".")[1]+"';").strip()
        if actual!=expected:
            raise RuntimeError("Deployed function differs from checked source: "+name+"; reconcile draft/ledger before running")
        safe=db.psql("select p.prosecdef and p.proconfig @> array['search_path=pg_catalog'] from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='"+name.split(".")[0]+"' and p.proname='"+name.split(".")[1]+"';").strip()
        if safe!="t": raise RuntimeError("Deployed security/search_path differs: "+name)
    return has_v4


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--qa-db-container",help="Explicit disposable v4 QA container; rejects application DB names")
    parser.add_argument("--qa-manifest",help="Sealed GM-03 QA manifest; verifies source, ledger, definitions and ownership")
    parser.add_argument("--worker-nonce",help="Run-scoped process nonce required with --qa-manifest")
    parser.add_argument("--qa-project-id",help="Exact Supabase project id reported by Docker labels")
    parser.add_argument("--qa-workdir",help="Exact isolated Supabase workdir; must be under .work/ci or review-results")
    args=parser.parse_args()
    legacy_args = (args.qa_db_container, args.qa_project_id, args.qa_workdir)
    if args.qa_manifest:
        if any(legacy_args) or not args.worker_nonce:
            parser.error("--qa-manifest requires --worker-nonce and cannot be combined with CI QA arguments")
        db=ManifestQAContainerDB(args.qa_manifest,args.worker_nonce)
    elif any(legacy_args):
        if not all(legacy_args) or args.worker_nonce:
            parser.error("CI QA requires --qa-db-container, --qa-project-id and --qa-workdir")
        db=QAContainerDB(args.qa_db_container,args.qa_project_id,args.qa_workdir)
    else:
        if args.worker_nonce:
            parser.error("--worker-nonce requires --qa-manifest")
        spec=importlib.util.spec_from_file_location("dish_food_db",ROOT/"supabase/seed/import_food_data.py")
        food=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(food)
        db=food.LocalDB()
    has_v4=verify(db)
    if args.qa_manifest and not has_v4:
        raise RuntimeError("GM03 QA manifest requires the v4 policy runtime")
    # GM-22's real-HTTP TTL race uses an owned QA-only marker to freeze the
    # background expiry tick while it measures admission side effects. The
    # marker is resolved inside the already-verified QA workdir; local/app
    # worker mode does not honor it.
    pause_marker = (Path(args.qa_workdir) / ".gm22-pause-policy-worker") if args.qa_db_container and args.qa_workdir else None
    print("Dish policy worker: verified local Supabase, heartbeat and timeout reconcile every second")
    try:
        while True:
            if pause_marker and pause_marker.is_file():
                time.sleep(0.1)
                continue
            db.psql("select dish_v3_private.tick();")
            if has_v4:
                db.psql("select dish_v4_private.tick();")
            time.sleep(1)
    except KeyboardInterrupt:
        print("Dish policy worker stopped")


if __name__=="__main__":
    main()
