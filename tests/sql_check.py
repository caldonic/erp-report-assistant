"""把 js/queries.js 裡的每一支 SQL Server 查詢，在 SQLite 上用同一份示範資料跑一遍，
跟網頁版（js/reports.js）的答案逐筆對數字。

需要 sqlglot（把 T-SQL 轉成 SQLite 語法）：
    pip install sqlglot
    node tests/sql_cases.js > /tmp/cases.json
    python tests/sql_check.py /tmp/cases.json

這只是開發時的對答案工具；正式環境的查詢是直接在客戶的 SQL Server 上跑。
"""
import json
import re
import sqlite3
import sys
from calendar import monthrange
from datetime import date
from pathlib import Path

import sqlglot
from decimal import ROUND_HALF_UP, Decimal

ROOT = Path(__file__).resolve().parent.parent


def load_data():
    js = (ROOT / "js" / "data.js").read_text(encoding="utf-8")
    m = re.search(r"var ERP_DATA = (\{.*\});\n", js, re.S)
    return json.loads(m.group(1))


def eomonth(d, add=0):
    y, m = int(d[:4]), int(d[5:7]) - 1 + int(add)
    y, m = y + m // 12, m % 12 + 1
    return date(y, m, monthrange(y, m)[1]).isoformat()


def sql_round(x, n):
    if x is None:
        return None
    q = Decimal(1).scaleb(-int(n))
    v = Decimal(repr(round(x, 6))).quantize(q, rounding=ROUND_HALF_UP)
    return float(v) if int(n) > 0 else int(v)


def build_db(data):
    con = sqlite3.connect(":memory:")
    con.create_function("EOMONTH_", 2, eomonth)
    # SQL Server 的 decimal 是精確小數；SQLite 用浮點數，0.5 進位可能差 1。這裡換成精確的四捨五入。
    con.create_function("ROUND", 2, sql_round)
    con.create_function("YEAR", 1, lambda d: int(d[:4]))
    con.create_function("MONTH", 1, lambda d: int(d[5:7]))
    for name, t in data["tables"].items():
        cols = t["columns"]
        con.execute(f"CREATE TABLE {name} ({', '.join(cols)})")
        con.executemany(f"INSERT INTO {name} VALUES ({', '.join('?' * len(cols))})", t["rows"])
    return con


def to_sqlite(sql, params):
    sql = sql.replace("dbo.", "").replace("EOMONTH(", "EOMONTH_(").replace("N'", "'")
    for k, v in params.items():
        sql = re.sub(rf"@{k}\b", f"'{v}'", sql)
    return sqlglot.transpile(sql, read="tsql", write="sqlite")[0]


def same(a, b):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) < 1e-6
    return a == b


def main(path):
    cases = json.loads(Path(path).read_text(encoding="utf-8"))
    con = build_db(load_data())
    bad = 0
    for c in cases:
        q = to_sqlite(c["sql"], c["params"])
        got = [list(r) for r in con.execute(q).fetchall()]
        exp = c["rows"]
        ok = len(got) == len(exp) and all(len(g) == len(e) and all(same(x, y) for x, y in zip(g, e)) for g, e in zip(got, exp))
        if not ok:
            bad += 1
            print(f"✗ {c['id']} {c['params']}  SQL {len(got)} 筆 / 網頁 {len(exp)} 筆")
            for g, e in zip(got, exp):
                if not (len(g) == len(e) and all(same(x, y) for x, y in zip(g, e))):
                    print("   SQL :", g)
                    print("   網頁:", e)
                    break
        else:
            print(f"✓ {c['id']} {c['params']}  {len(got)} 筆")
    print(f"\n{len(cases) - bad}/{len(cases)} 組一致")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cases.json")
