"""
Initialize the MySQL database `setu_db` and import data/schemes.json and data/channel_partners.json.
Usage:
    python import_schemes.py
"""
import json
from pathlib import Path
from db import get_db_connection, db_cursor

ROOT = Path(__file__).resolve().parent
SCHEMA_PATH = ROOT / "database" / "setu_mysql_schema.sql"
SCHEMES_PATH = ROOT / "data" / "schemes.json"
PARTNERS_PATH = ROOT / "data" / "channel_partners.json"


def apply_schema():
    sql_text = SCHEMA_PATH.read_text(encoding="utf-8")
    conn = get_db_connection(include_database=False)
    cur = conn.cursor()
    try:
        for statement in sql_text.split(";"):
            stmt = statement.strip()
            if stmt and not stmt.startswith("--"):
                cur.execute(stmt)
        conn.commit()
        print("Applied MySQL schema successfully (database: setu_db).")
    finally:
        cur.close()
        conn.close()


def import_schemes():
    schemes = json.loads(SCHEMES_PATH.read_text(encoding="utf-8"))
    inserted = 0
    with db_cursor() as (_, cur):
        for s in schemes:
            cur.execute("SELECT id FROM schemes WHERE scheme_code = %s", (s["scheme_code"],))
            if cur.fetchone():
                continue

            cur.execute(
                """
                INSERT INTO schemes (
                    scheme_code, scheme_name, agency, level, state, description,
                    scheme_types, eligible_categories, gender, min_age, max_age,
                    max_family_income, min_loan, max_loan, interest, repayment,
                    benefits, eligibility_requirements, available_through_private_lenders,
                    verification, notes, last_checked
                ) VALUES (
                    %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    %s, %s, %s,
                    %s, %s, %s
                )
                """,
                (
                    s["scheme_code"],
                    s["scheme_name"],
                    s["agency"],
                    s["level"],
                    s.get("state"),
                    s["description"],
                    json.dumps(s.get("scheme_types", [])),
                    json.dumps(s.get("eligible_categories", [])),
                    s.get("gender"),
                    s.get("min_age"),
                    s.get("max_age"),
                    s.get("max_family_income"),
                    s.get("min_loan"),
                    s.get("max_loan"),
                    s.get("interest"),
                    s.get("repayment"),
                    json.dumps(s.get("benefits", [])),
                    json.dumps(s.get("eligibility_requirements", [])),
                    None
                    if s.get("available_through_private_lenders") is None
                    else (1 if s["available_through_private_lenders"] else 0),
                    s["verification"],
                    s.get("notes"),
                    s.get("last_checked"),
                ),
            )
            scheme_id = cur.lastrowid

            for doc in s.get("documents", []):
                cur.execute(
                    "INSERT INTO scheme_documents (scheme_id, document_name, is_mandatory) VALUES (%s, %s, 1)",
                    (scheme_id, doc),
                )
            for src in s.get("sources", []):
                cur.execute(
                    "INSERT INTO scheme_sources (scheme_id, source_label, source_url) VALUES (%s, %s, %s)",
                    (scheme_id, src["label"], src["url"]),
                )
            inserted += 1
    print(f"Imported {inserted} new schemes into MySQL.")


def import_partners():
    partners = json.loads(PARTNERS_PATH.read_text(encoding="utf-8"))
    with db_cursor() as (_, cur):
        cur.execute("SELECT COUNT(*) AS c FROM channel_partners")
        if cur.fetchone()["c"] > 0:
            print("Channel partners already seeded.")
            return
        for p in partners:
            cur.execute(
                """
                INSERT INTO channel_partners (
                    partner_name, partner_type, district, taluk, address,
                    contact_phone, contact_email, latitude, longitude, supported_schemes, is_demo_data
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    p["partner_name"],
                    p["partner_type"],
                    p["district"],
                    p["taluk"],
                    p["address"],
                    p["contact_phone"],
                    p.get("contact_email"),
                    p["latitude"],
                    p["longitude"],
                    p.get("supported_schemes"),
                    1 if p.get("is_demo_data", True) else 0,
                ),
            )
    print(f"Imported {len(partners)} Bagalkote demonstration channel partners into MySQL.")


if __name__ == "__main__":
    apply_schema()
    import_schemes()
    import_partners()
    print("SETU MySQL setup complete.")
