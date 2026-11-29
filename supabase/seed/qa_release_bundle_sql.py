"""QA only: write the SQL that loads and activates a release catalogue bundle (GM-18.2 projection).

Used by `npm run qa:start -- ... --release-bundle <path>` so that an owned QA stack carries the full
release catalogue before its manifest is sealed. It never connects to a database itself.
"""
import hashlib
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import import_gm18_catalogue as projection  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    bundle_path, sql_path = (Path(value) for value in (argv or sys.argv[1:]))
    raw = bundle_path.read_bytes()
    bundle = json.loads(raw)
    digest = hashlib.sha256(raw).hexdigest()
    cards = projection.cards(bundle)
    sql_path.write_text(projection.import_sql(bundle, digest, activate=True), encoding='utf-8', newline='\n')
    print(json.dumps({'releaseId': projection.release_id(bundle), 'sourceSha256': digest, 'count': len(cards)}))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
