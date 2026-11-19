"""Apply add_scale_indexes.sql using the API connection string."""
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

sql = (pathlib.Path(__file__).resolve().parent / "migrations" / "add_scale_indexes.sql").read_text(encoding="utf-8")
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
cur.execute("SELECT COUNT(*) FROM student_attendance_totals")
print("attendance totals", cur.fetchone()[0])
cur.close()
conn.close()
print("scale indexes applied")
