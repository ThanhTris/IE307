#!/usr/bin/env python3
"""Prove that two migration sets build the same database (ADR-032).

The check starts one disposable Supabase stack, applies the reference set, takes a
snapshot, resets the database with the candidate set and compares both snapshots.
It covers schema definitions, privileges, function sources, triggers (all schemas),
RLS policies, publications, extensions, roles and the rows the migrations insert.

Usage (from the repository root, Docker running, `npm ci` done):
    python scripts/migration_baseline_check.py \
        --reference supabase/archive/migrations-2026-11 --candidate supabase/migrations

Exit code 0 means identical. The application database is never touched: the stack uses
its own project id and ports and is removed with `supabase stop --no-backup`.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / 'node_modules' / 'supabase' / 'dist' / 'supabase.js'
PROJECT = 'gcd-baseline-check'
CONTAINER = f'supabase_db_{PROJECT}'
PORTS = {'api': 54711, 'db': 54712, 'shadow': 54710}
EXCLUDE = ('realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,'
           'logflare,vector,supavisor,postgrest,kong')
# Schemas owned by this project. Everything else is only compared where migrations can reach it.
APP_SCHEMA = r"(nspname = 'public' or nspname ~ '^(gm[0-9]|dish_v)')"
# Managed by Supabase services and the CLI ledger itself.
IGNORED = "('pg_catalog','information_schema','supabase_migrations','_realtime','realtime')"
VOLATILE = r"(now\(\)|transaction_timestamp|clock_timestamp|statement_timestamp|CURRENT_TIMESTAMP|gen_random_uuid|uuid_generate|random\()"

QUERIES = {
    'schemas': f"""select n.nspname, pg_get_userbyid(n.nspowner),
        (select string_agg(x, ',' order by x) from (select coalesce(nullif(a.grantee::regrole::text,'-'),'public')||':'||a.privilege_type||':'||a.is_grantable x
          from aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a) s)
        from pg_namespace n where n.nspname not like 'pg\\_%' and n.nspname not in {IGNORED} order by 1""",
    'relations': f"""select n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner), c.relrowsecurity, c.relforcerowsecurity,
        coalesce(array_to_string(c.reloptions, ','), ''),
        (select string_agg(x, ',' order by x) from (select coalesce(nullif(a.grantee::regrole::text,'-'),'public')||':'||a.privilege_type||':'||a.is_grantable x
          from aclexplode(coalesce(c.relacl, acldefault(case when c.relkind='S' then 's'::"char" else 'r'::"char" end, c.relowner))) a) s)
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r','p','v','m','S','f') and n.nspname not like 'pg\\_%' and n.nspname not in {IGNORED} order by 1,2""",
    'columns': f"""select n.nspname, c.relname, a.attname, row_number() over (partition by c.oid order by a.attnum),
        format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated,
        coalesce(pg_get_expr(d.adbin, d.adrelid), ''), coalesce(co.collname, ''),
        coalesce((select string_agg(coalesce(nullif(x.grantee::regrole::text,'-'),'public')||':'||x.privilege_type, ',' order by 1) from aclexplode(a.attacl) x), '')
        from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
        left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
        left join pg_collation co on co.oid = a.attcollation and co.collname <> 'default'
        where a.attnum > 0 and not a.attisdropped and c.relkind in ('r','p','v','m','f') and {APP_SCHEMA} order by 1,2,4""",
    'constraints': f"""select n.nspname, coalesce(c.relname, t.typname), k.conname, k.contype, k.condeferrable, k.condeferred, k.convalidated,
        pg_get_constraintdef(k.oid)
        from pg_constraint k join pg_namespace n on n.oid = k.connamespace
        left join pg_class c on c.oid = k.conrelid left join pg_type t on t.oid = k.contypid
        where {APP_SCHEMA} order by 1,2,3""",
    'indexes': f"""select n.nspname, c.relname, pg_get_indexdef(i.indexrelid), i.indisvalid
        from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace
        where {APP_SCHEMA} order by 1,2""",
    'views': f"""select n.nspname, c.relname, pg_get_viewdef(c.oid, true) from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('v','m') and {APP_SCHEMA} order by 1,2""",
    'types': f"""select n.nspname, t.typname, t.typtype, pg_get_userbyid(t.typowner),
        coalesce((select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid), ''),
        coalesce(format_type(t.typbasetype, t.typtypmod), ''), coalesce(t.typdefault, ''), t.typnotnull
        from pg_type t join pg_namespace n on n.oid = t.typnamespace
        where t.typtype in ('e','d','c') and (t.typrelid = 0 or (select relkind from pg_class where oid = t.typrelid) = 'c') and {APP_SCHEMA} order by 1,2""",
    'functions': f"""select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid), pg_get_userbyid(p.proowner),
        pg_get_functiondef(p.oid),
        (select string_agg(x, ',' order by x) from (select coalesce(nullif(a.grantee::regrole::text,'-'),'public')||':'||a.privilege_type||':'||a.is_grantable x
          from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a) s)
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where p.prokind in ('f','p') and n.nspname not like 'pg\\_%' and n.nspname not in {IGNORED} order by 1,2,3""",
    'default_privileges': """select pg_get_userbyid(d.defaclrole), coalesce(n.nspname, ''), d.defaclobjtype,
        (select string_agg(x, ',' order by x) from (select coalesce(nullif(a.grantee::regrole::text,'-'),'public')||':'||a.privilege_type||':'||a.is_grantable x
          from aclexplode(d.defaclacl) a) s)
        from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace order by 1,2,3""",
    'triggers': f"""select n.nspname, c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid)
        from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
        where not t.tgisinternal and n.nspname not in {IGNORED} order by 1,2,3""",
    'policies': """select schemaname, tablename, policyname, permissive, roles::text, cmd, coalesce(qual, ''), coalesce(with_check, '')
        from pg_policies where schemaname not in ('realtime') order by 1,2,3""",
    'publications': """select p.pubname, p.puballtables, p.pubinsert, p.pubupdate, p.pubdelete, p.pubtruncate,
        coalesce((select string_agg(schemaname||'.'||tablename, ',' order by 1) from pg_publication_tables t where t.pubname = p.pubname and t.schemaname <> 'realtime'), '')
        from pg_publication p order by 1""",
    'extensions': """select e.extname, n.nspname, e.extversion from pg_extension e join pg_namespace n on n.oid = e.extnamespace order by 1""",
    'roles': """select rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls,
        coalesce((select string_agg(pg_get_userbyid(m.roleid), ',' order by 1) from pg_auth_members m where m.member = r.oid), '')
        from pg_roles r where rolname not like 'pg\\_%' order by 1""",
    'role_settings': """select coalesce(pg_get_userbyid(s.setrole), ''), coalesce(d.datname, ''), array_to_string(s.setconfig, ',')
        from pg_db_role_setting s left join pg_database d on d.oid = s.setdatabase order by 1,2,3""",
    'comments': f"""select (i).type, (i).identity, de.description from (
        select pg_identify_object(d.classoid, d.objoid, d.objsubid) i, d.description from pg_description d
        where d.classoid in ('pg_class'::regclass,'pg_proc'::regclass,'pg_namespace'::regclass,'pg_type'::regclass,'pg_constraint'::regclass,'pg_trigger'::regclass,'pg_policy'::regclass)) de
        where coalesce((i).schema, (i).identity) ~ '^(public|gm[0-9]|dish_v)' order by 1,2""",
}


def run(command: list[str], *, cwd: Path = ROOT, capture: bool = True, timeout: int = 900) -> str:
    result = subprocess.run(command, cwd=cwd, capture_output=capture, text=True, encoding='utf-8', timeout=timeout)
    if result.returncode:
        tail = ((result.stderr or '') + (result.stdout or ''))[-3000:]
        raise RuntimeError(f"Command failed ({result.returncode}): {' '.join(command[:6])} ...\n{tail}")
    return result.stdout or ''


def psql(sql: str) -> str:
    return run(['docker', 'exec', '-i', CONTAINER, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'postgres',
                '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql])


def json_rows(sql: str) -> list:
    return json.loads(psql(f'select coalesce(json_agg(row_to_json(q)), \'[]\')::text from ({sql}) q') or '[]')


def data_snapshot() -> list[str]:
    tables = json_rows(f"""select n.nspname as s, c.relname as t,
        coalesce((select string_agg(quote_ident(a.attname), ',' order by a.attnum) from pg_attribute a
          left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
          where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
            and coalesce(pg_get_expr(d.adbin, d.adrelid), '') !~* '{VOLATILE}'), '') as cols
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r','p') and {APP_SCHEMA} and n.nspname <> 'gm03_qa_private' order by 1,2""")
    lines: list[str] = []
    for table in tables:
        name = f'"{table["s"]}"."{table["t"]}"'
        if not table['cols']:
            lines.append(f'{name}: count=' + psql(f'select count(*) from {name}').strip())
            continue
        rows = psql(f"select to_jsonb(x)::text from (select {table['cols']} from {name}) x order by 1").splitlines()
        lines.extend(f'{name}: {row}' for row in rows if row)
    return lines


def snapshot() -> dict[str, list[str]]:
    # row_to_json keeps repeated column names (to_jsonb would silently drop them) and prints one line per row.
    result = {key: [line for line in psql(f'select row_to_json(q)::text from ({sql}) q').splitlines() if line]
              for key, sql in QUERIES.items()}
    result['data'] = data_snapshot()
    return {key: [normalise(line) for line in lines] for key, lines in result.items()}


def normalise(line: str) -> str:
    # A Windows checkout applies CRLF files and a Linux one LF; that is not a schema difference.
    return line.replace('\\r\\n', '\\n')


def workdir(base: Path) -> Path:
    return base / 'stack'


BASELINE_LAST = 14  # 0001-0014 replace the archived history; later files are ordinary migrations.


def migration_files(directory: Path, last: int | None) -> list[Path]:
    files = sorted(directory.glob('*.sql'))
    return [path for path in files if last is None or int(path.name.split('_', 1)[0]) <= last]


def prepare(base: Path, migrations: Path, last: int | None = None) -> Path:
    target = workdir(base) / 'supabase'
    if (target / 'migrations').exists():
        shutil.rmtree(target / 'migrations')
    (target / 'migrations').mkdir(parents=True)
    for path in migration_files(migrations, last):
        shutil.copy2(path, target / 'migrations' / path.name)
    config = (ROOT / 'supabase' / 'config.toml').read_text(encoding='utf-8')
    config = re.sub(r'^project_id\s*=\s*"[^"]+"', f'project_id = "{PROJECT}"', config, flags=re.M)
    config = re.sub(r'(?m)^(port\s*=\s*)54321$', rf'\g<1>{PORTS["api"]}', config)
    config = re.sub(r'(?m)^(port\s*=\s*)54322$', rf'\g<1>{PORTS["db"]}', config)
    config = re.sub(r'(?m)^(shadow_port\s*=\s*)54320$', rf'\g<1>{PORTS["shadow"]}', config)
    (target / 'config.toml').write_text(config, encoding='utf-8')
    return workdir(base)


def cli(*args: str, base: Path) -> str:
    return run(['node', str(CLI), *args, '--workdir', str(workdir(base))])


def start(base: Path, migrations: Path) -> None:
    prepare(base, migrations)
    cli('start', '--exclude', EXCLUDE, base=base)


def reset(base: Path, migrations: Path, last: int | None = None) -> None:
    prepare(base, migrations, last)
    cli('db', 'reset', '--local', '--no-seed', '--yes', base=base)


def stop(base: Path) -> None:
    cli('stop', '--no-backup', base=base)


def compare(reference: dict[str, list[str]], candidate: dict[str, list[str]], limit: int) -> int:
    differences = 0
    for key in reference:
        left, right = reference[key], candidate[key]
        if left == right:
            print(f'  same      {key:<20} {len(left)} rows')
            continue
        diff = [line for line in difflib.unified_diff(left, right, 'reference', 'candidate', lineterm='', n=0)
                if line[:1] in '+-' and line[:3] not in ('+++', '---')]
        differences += len(diff)
        print(f'  DIFFERENT {key:<20} reference={len(left)} candidate={len(right)} changed={len(diff)}')
        for line in diff[:limit]:
            print('    ' + line[:600])
    return differences


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--reference', type=Path, default=ROOT / 'supabase/archive/migrations-2026-11')
    parser.add_argument('--candidate', type=Path, default=ROOT / 'supabase/migrations')
    parser.add_argument('--workdir', type=Path, default=ROOT / '.work/baseline-check')
    parser.add_argument('--keep', action='store_true', help='leave the stack running afterwards')
    parser.add_argument('--reuse', action='store_true', help='stack already runs and the reference snapshot is saved')
    parser.add_argument('--show', type=int, default=25, help='differing lines to print per section')
    parser.add_argument('--all-candidate', action='store_true', help=f'apply every candidate file, not only 0001-{BASELINE_LAST:04d}')
    args = parser.parse_args(argv)
    sys.stdout.reconfigure(encoding='utf-8')
    base = args.workdir.resolve()
    saved = base / 'reference.json'
    try:
        if args.reuse:
            reference = json.loads(saved.read_text(encoding='utf-8'))
        else:
            print(f'Applying reference set: {args.reference}')
            start(base, args.reference.resolve())
            reference = snapshot()
            saved.write_text(json.dumps(reference, ensure_ascii=False), encoding='utf-8')
        last = None if args.all_candidate else BASELINE_LAST
        print(f'Applying candidate set: {args.candidate}' + (f' (0001-{last:04d})' if last else ''))
        reset(base, args.candidate.resolve(), last)
        candidate = snapshot()
        (base / 'candidate.json').write_text(json.dumps(candidate, ensure_ascii=False), encoding='utf-8')
        differences = compare(reference, candidate, args.show)
    finally:
        if not args.keep:
            try:
                stop(base)
            except RuntimeError as error:
                print(f'warning: could not stop the check stack: {error}', file=sys.stderr)
    print('RESULT: identical' if differences == 0 else f'RESULT: {differences} differing lines')
    return 0 if differences == 0 else 1


if __name__ == '__main__':
    raise SystemExit(main())
