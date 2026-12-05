"""Lance du SQL sur le ClickHouse de l'équipe.
    .venv/bin/python scripts/ch.py "SELECT count() FROM series"
    .venv/bin/python scripts/ch.py < sql/grid_load.sql   # plusieurs requêtes séparées par ;
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ahead.data import ch_client  # noqa: E402

sql = sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()
cl = ch_client()
for stmt in [s.strip() for s in sql.split(";") if s.strip()]:
    t = time.time()
    if stmt.upper().startswith(("SELECT", "SHOW", "DESC", "WITH")):
        r = cl.query(stmt)
        for row in r.result_rows:
            print(*row, sep="\t")
        print(f"-- {len(r.result_rows)} lignes · {1000 * (time.time() - t):.0f} ms · {r.summary.get('read_rows', '?')} lignes lues")
    else:
        cl.command(stmt)
        print(f"-- OK ({stmt.split(chr(10))[0][:60]}…) · {1000 * (time.time() - t):.0f} ms")
