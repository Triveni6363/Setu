import json
import os
from contextlib import contextmanager
from dotenv import load_dotenv
import mysql.connector

load_dotenv()


def get_db_connection(include_database: bool = True):
    """Create a MySQL connection using credentials from environment variables."""
    config = {
        "host": os.getenv("MYSQL_HOST", "127.0.0.1"),
        "port": int(os.getenv("MYSQL_PORT", "3306")),
        "user": os.getenv("MYSQL_USER", "root"),
        "password": os.getenv("MYSQL_PASSWORD", ""),
        "charset": "utf8mb4",
    }
    if include_database:
        config["database"] = os.getenv("MYSQL_DATABASE", "setu_db")
    return mysql.connector.connect(**config)


@contextmanager
def db_cursor(dictionary: bool = True):
    conn = get_db_connection(include_database=True)
    cursor = conn.cursor(dictionary=dictionary)
    try:
        yield conn, cursor
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


def _parse_json_field(value, default):
    if value is None:
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (ValueError, TypeError):
        return default


def fetch_all_schemes():
    with db_cursor() as (_, cur):
        cur.execute("SELECT * FROM schemes ORDER BY id ASC")
        rows = cur.fetchall()
        schemes = []
        for row in rows:
            sid = row["id"]
            cur.execute(
                "SELECT document_name FROM scheme_documents WHERE scheme_id = %s ORDER BY id ASC",
                (sid,),
            )
            docs = [d["document_name"] for d in cur.fetchall()]

            cur.execute(
                "SELECT source_label AS label, source_url AS url FROM scheme_sources WHERE scheme_id = %s ORDER BY id ASC",
                (sid,),
            )
            sources = cur.fetchall()

            schemes.append(
                {
                    "id": sid,
                    "scheme_code": row["scheme_code"],
                    "scheme_name": row["scheme_name"],
                    "agency": row["agency"],
                    "level": row["level"],
                    "state": row["state"],
                    "description": row["description"],
                    "scheme_types": _parse_json_field(row["scheme_types"], []),
                    "eligible_categories": _parse_json_field(row["eligible_categories"], []),
                    "gender": row["gender"],
                    "min_age": row["min_age"],
                    "max_age": row["max_age"],
                    "max_family_income": float(row["max_family_income"])
                    if row["max_family_income"] is not None
                    else None,
                    "min_loan": float(row["min_loan"]) if row["min_loan"] is not None else None,
                    "max_loan": float(row["max_loan"]) if row["max_loan"] is not None else None,
                    "interest": row["interest"],
                    "repayment": row["repayment"],
                    "benefits": _parse_json_field(row["benefits"], []),
                    "eligibility_requirements": _parse_json_field(
                        row["eligibility_requirements"], []
                    ),
                    "documents": docs,
                    "sources": sources,
                    "available_through_private_lenders": (
                        None
                        if row["available_through_private_lenders"] is None
                        else bool(row["available_through_private_lenders"])
                    ),
                    "verification": row["verification"],
                    "notes": row["notes"],
                    "last_checked": str(row["last_checked"]) if row["last_checked"] else None,
                }
            )
        return schemes


def fetch_scheme_by_code(scheme_code: str):
    for s in fetch_all_schemes():
        if s["scheme_code"] == scheme_code:
            return s
    return None


def fetch_user_profile(user_id: int):
    with db_cursor() as (_, cur):
        cur.execute("SELECT * FROM user_profiles WHERE user_id = %s", (user_id,))
        row = cur.fetchone()
        if not row:
            return None
        row["annual_family_income"] = (
            float(row["annual_family_income"])
            if row["annual_family_income"] is not None
            else None
        )
        row["is_pwd"] = bool(row.get("is_pwd", 0))
        row["is_artisan"] = bool(row.get("is_artisan", 0))
        row["is_street_vendor"] = bool(row.get("is_street_vendor", 0))
        return row


def is_profile_complete(profile) -> bool:
    if not profile:
        return False
    return bool(
        profile.get("mobile_number")
        and profile.get("age") is not None
        and profile.get("district")
        and profile.get("occupation")
        and profile.get("annual_family_income") is not None
        and profile.get("category")
    )


def log_activity(user_id: int, action_type: str, summary: str, scheme_code=None):
    with db_cursor() as (_, cur):
        cur.execute(
            "INSERT INTO user_activity (user_id, action_type, summary, scheme_code) VALUES (%s, %s, %s, %s)",
            (user_id, action_type, summary[:300], scheme_code),
        )


def fetch_channel_partners(district=None, taluk=None, partner_type=None):
    sql = "SELECT * FROM channel_partners WHERE 1=1"
    params = []
    if district and district != "All":
        sql += " AND LOWER(district) = LOWER(%s)"
        params.append(district)
    if taluk and taluk != "All":
        sql += " AND LOWER(taluk) = LOWER(%s)"
        params.append(taluk)
    if partner_type and partner_type != "All":
        sql += " AND partner_type = %s"
        params.append(partner_type)
    sql += " ORDER BY id ASC"
    with db_cursor() as (_, cur):
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
        for r in rows:
            r["latitude"] = float(r["latitude"])
            r["longitude"] = float(r["longitude"])
            r["is_demo_data"] = bool(r["is_demo_data"])
        return rows


def ensure_admin_tables():
    """Ensure users.role and admin_settings exist on existing MySQL databases."""
    with db_cursor() as (_, cur):
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS admin_settings (
              setting_key VARCHAR(120) PRIMARY KEY,
              setting_value TEXT NOT NULL,
              updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB
            """
        )
        cur.execute(
            """
            SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'
            """
        )
        if not cur.fetchone():
            cur.execute(
                "ALTER TABLE users ADD COLUMN role ENUM('citizen', 'admin') NOT NULL DEFAULT 'citizen' AFTER password_hash"
            )


def get_admin_setting(key: str):
    ensure_admin_tables()
    with db_cursor() as (_, cur):
        cur.execute("SELECT setting_value FROM admin_settings WHERE setting_key = %s", (key,))
        row = cur.fetchone()
        return row["setting_value"] if row else None


def set_admin_setting(key: str, value: str):
    ensure_admin_tables()
    with db_cursor() as (_, cur):
        cur.execute(
            """
            INSERT INTO admin_settings (setting_key, setting_value)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
            """,
            (key, value),
        )


def upsert_admin_user(email: str, full_name: str, password_hash: str):
    ensure_admin_tables()
    email_norm = email.strip().lower()
    with db_cursor() as (_, cur):
        cur.execute("SELECT id, full_name, email FROM users WHERE email = %s", (email_norm,))
        existing = cur.fetchone()
        if existing:
            cur.execute(
                "UPDATE users SET role = 'admin', full_name = %s, password_hash = %s WHERE id = %s",
                (full_name, password_hash, existing["id"]),
            )
            return {"id": existing["id"], "full_name": full_name, "email": email_norm, "role": "admin"}
        cur.execute(
            "INSERT INTO users (full_name, email, password_hash, role, accepted_terms) VALUES (%s, %s, %s, 'admin', 1)",
            (full_name, email_norm, password_hash),
        )
        return {"id": cur.lastrowid, "full_name": full_name, "email": email_norm, "role": "admin"}


def fetch_admin_analytics():
    ensure_admin_tables()
    schemes = fetch_all_schemes()
    partners = fetch_channel_partners()
    with db_cursor() as (_, cur):
        cur.execute("SELECT COUNT(*) AS c FROM users WHERE role = 'citizen'")
        total_citizens = cur.fetchone()["c"]
        cur.execute(
            """
            SELECT COUNT(*) AS c FROM user_profiles p
            JOIN users u ON u.id = p.user_id
            WHERE u.role = 'citizen'
              AND p.mobile_number IS NOT NULL AND p.age IS NOT NULL
              AND p.district IS NOT NULL AND p.occupation IS NOT NULL
              AND p.annual_family_income IS NOT NULL AND p.category IS NOT NULL
            """
        )
        completed_profiles = cur.fetchone()["c"]
        cur.execute("SELECT COUNT(*) AS c FROM recommendation_history")
        total_recommendations = cur.fetchone()["c"]
        cur.execute("SELECT COUNT(*) AS c FROM user_activity WHERE action_type = 'eligibility_check'")
        total_eligibility = cur.fetchone()["c"]
        cur.execute("SELECT COUNT(*) AS c FROM user_activity WHERE action_type = 'rag_question'")
        total_rag = cur.fetchone()["c"]

        cur.execute(
            """
            SELECT u.id, u.full_name, u.email, u.created_at,
                   p.district, p.category, p.occupation, p.annual_family_income,
                   p.mobile_number, p.age,
                   (SELECT COUNT(*) FROM recommendation_history r WHERE r.user_id = u.id) AS rec_count
            FROM users u
            LEFT JOIN user_profiles p ON p.user_id = u.id
            WHERE u.role = 'citizen'
            ORDER BY u.id DESC
            LIMIT 50
            """
        )
        users = cur.fetchall()

        cur.execute(
            """
            SELECT a.summary, a.scheme_code, a.created_at, u.full_name
            FROM user_activity a
            JOIN users u ON u.id = a.user_id
            ORDER BY a.id DESC
            LIMIT 15
            """
        )
        recent_activity = cur.fetchall()

    return {
        "metrics": {
            "total_citizens": total_citizens,
            "completed_profiles": completed_profiles,
            "total_schemes": len(schemes),
            "official_schemes": sum(1 for s in schemes if s["verification"] == "Official"),
            "needs_check_schemes": sum(1 for s in schemes if s["verification"] == "Needs Check"),
            "total_partners": len(partners),
            "verified_partners": sum(1 for p in partners if not p["is_demo_data"]),
            "total_recommendations": total_recommendations,
            "total_eligibility_checks": total_eligibility,
            "total_rag_questions": total_rag,
        },
        "users": users,
        "recent_activity": recent_activity,
    }


def create_scheme_record(data: dict):
    with db_cursor() as (_, cur):
        cur.execute(
            """
            INSERT INTO schemes (
              scheme_code, scheme_name, agency, level, state, description,
              scheme_types, eligible_categories, gender, min_age, max_age,
              max_family_income, min_loan, max_loan, interest, repayment,
              benefits, eligibility_requirements, verification, notes, last_checked
            ) VALUES (
              %s, %s, %s, %s, %s, %s,
              %s, %s, %s, %s, %s,
              %s, %s, %s, %s, %s,
              %s, %s, %s, %s, CURDATE()
            )
            """,
            (
                data["scheme_code"],
                data["scheme_name"],
                data["agency"],
                data["level"],
                data.get("state"),
                data["description"],
                json.dumps(data["scheme_types"]),
                json.dumps(data["eligible_categories"]),
                data.get("gender"),
                data.get("min_age"),
                data.get("max_age"),
                data.get("max_family_income"),
                data.get("min_loan"),
                data.get("max_loan"),
                data.get("interest"),
                data.get("repayment"),
                json.dumps(data["benefits"]),
                json.dumps(data["eligibility_requirements"]),
                data["verification"],
                data.get("notes"),
            ),
        )
        scheme_id = cur.lastrowid
        for doc in data["documents"]:
            cur.execute(
                "INSERT INTO scheme_documents (scheme_id, document_name, is_mandatory) VALUES (%s, %s, 1)",
                (scheme_id, doc),
            )
        for src in data["sources"]:
            cur.execute(
                "INSERT INTO scheme_sources (scheme_id, source_label, source_url) VALUES (%s, %s, %s)",
                (scheme_id, src["label"], src["url"]),
            )


def update_scheme_verification(scheme_code: str, verification: str):
    with db_cursor() as (_, cur):
        cur.execute(
            "UPDATE schemes SET verification = %s, last_checked = CURDATE() WHERE scheme_code = %s",
            (verification, scheme_code),
        )


def delete_scheme_record(scheme_code: str):
    with db_cursor() as (_, cur):
        cur.execute("DELETE FROM schemes WHERE scheme_code = %s", (scheme_code,))


def create_channel_partner_record(data: dict):
    with db_cursor() as (_, cur):
        cur.execute(
            """
            INSERT INTO channel_partners (
              partner_name, partner_type, district, taluk, address,
              contact_phone, contact_email, latitude, longitude, supported_schemes, is_demo_data
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                data["partner_name"],
                data["partner_type"],
                data["district"],
                data["taluk"],
                data["address"],
                data["contact_phone"],
                data.get("contact_email"),
                data["latitude"],
                data["longitude"],
                data.get("supported_schemes"),
                0 if data.get("verified", True) else 1,
            ),
        )


def update_partner_verification(partner_id: int, verified: bool):
    with db_cursor() as (_, cur):
        cur.execute(
            "UPDATE channel_partners SET is_demo_data = %s WHERE id = %s",
            (0 if verified else 1, partner_id),
        )


def delete_channel_partner_record(partner_id: int):
    with db_cursor() as (_, cur):
        cur.execute("DELETE FROM channel_partners WHERE id = %s", (partner_id,))

