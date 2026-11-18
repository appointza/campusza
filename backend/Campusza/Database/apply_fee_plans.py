"""Apply add_fee_plans_and_receipts.sql. Does not print the connection password."""
import json
import pathlib
import psycopg2

root = pathlib.Path(__file__).resolve().parents[1]
settings = json.loads((root / "appsettings.json").read_text(encoding="utf-8"))
raw = settings["ApplicationSettings"]["postgresqlconnection"]
parts = {}
for piece in raw.split(";"):
    if "=" not in piece:
        continue
    key, value = piece.split("=", 1)
    parts[key.strip().lower()] = value.strip()

sql = (pathlib.Path(__file__).resolve().parent / "migrations" / "add_fee_plans_and_receipts.sql").read_text(encoding="utf-8")
conn = psycopg2.connect(
    host=parts["host"],
    port=int(parts.get("port", "5432")),
    dbname=parts["database"],
    user=parts["username"],
    password=parts["password"],
)
conn.autocommit = True
cur = conn.cursor()
cur.execute(sql)
cur.execute("SELECT to_regclass('public.fee_receipts')")
print("fee_receipts", cur.fetchone()[0])
cur.close()
conn.close()
print("fee plans migration applied")
