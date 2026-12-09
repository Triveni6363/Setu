import json
import os
import re
import secrets
from functools import wraps
from dotenv import load_dotenv
from flask import (
    Flask,
    abort,
    flash,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from werkzeug.security import check_password_hash, generate_password_hash

from urllib.parse import urlparse
from db import (
    create_channel_partner_record,
    create_scheme_record,
    db_cursor,
    delete_channel_partner_record,
    delete_scheme_record,
    fetch_admin_analytics,
    fetch_all_schemes,
    fetch_channel_partners,
    fetch_scheme_by_code,
    fetch_user_profile,
    get_admin_setting,
    is_profile_complete,
    log_activity,
    set_admin_setting,
    update_partner_verification,
    update_scheme_verification,
    upsert_admin_user,
)
from eligibility import evaluate_all_schemes, rank_recommendations
from rag import answer_question

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY") or secrets.token_hex(32)


# ========================
# CSRF & AUTH HELPERS
# ========================
def get_csrf_token() -> str:
    if "_csrf_token" not in session:
        session["_csrf_token"] = secrets.token_hex(32)
    return session["_csrf_token"]


app.jinja_env.globals["csrf_token"] = get_csrf_token


def verify_csrf():
    token = session.get("_csrf_token")
    form_token = request.form.get("csrf_token")
    if not token or not form_token or not secrets.compare_digest(token, form_token):
        abort(403, description="Invalid CSRF token. Please refresh and try again.")


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            flash("Please sign in to access this page.", "warning")
            return redirect(url_for("login"))
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session or session.get("role") != "admin":
            flash("Administrator login required.", "warning")
            return redirect(url_for("admin_login"))
        return fn(*args, **kwargs)

    return wrapper


def get_admin_config_state():
    env_pass = (os.getenv("ADMIN_PASSCODE") or "").strip()
    env_email = (os.getenv("ADMIN_EMAIL") or "admin@setu.local").strip().lower()
    if env_pass:
        return {"source": "env", "admin_email": env_email}
    claimed_hash = get_admin_setting("admin_passcode_hash")
    claimed_email = get_admin_setting("admin_email")
    if claimed_hash and claimed_email:
        return {"source": "claimed", "admin_email": claimed_email}
    return {"source": "unclaimed", "admin_email": env_email}


@app.template_filter("inr")
def format_inr(value):
    if value is None:
        return "Not specified"
    try:
        return f"₹{int(round(float(value))):,}"
    except (ValueError, TypeError):
        return "Not specified"


# ========================
# PUBLIC & AUTH ROUTES
# ========================
@app.route("/")
def home():
    schemes = fetch_all_schemes()
    partners = fetch_channel_partners()
    return render_template(
        "home.html",
        total_schemes=len(schemes),
        partners_count=len(partners),
        featured_schemes=schemes[:6],
    )


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        verify_csrf()
        full_name = (request.form.get("full_name") or "").strip()
        email = (request.form.get("email") or "").strip().lower()
        password = request.form.get("password") or ""
        confirm = request.form.get("confirm_password") or ""
        terms = request.form.get("accepted_terms") == "on"

        if len(full_name) < 2:
            flash("Full name must be at least 2 characters.", "danger")
        elif not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            flash("Please enter a valid email address.", "danger")
        elif len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
            flash("Password must be at least 8 characters and include letters and numbers.", "danger")
        elif password != confirm:
            flash("Passwords do not match.", "danger")
        elif not terms:
            flash("You must accept the terms and conditions.", "danger")
        else:
            with db_cursor() as (_, cur):
                cur.execute("SELECT id FROM users WHERE email = %s", (email,))
                if cur.fetchone():
                    flash("An account with this email is already registered.", "danger")
                else:
                    pw_hash = generate_password_hash(password)
                    cur.execute(
                        "INSERT INTO users (full_name, email, password_hash, accepted_terms) VALUES (%s, %s, %s, 1)",
                        (full_name, email, pw_hash),
                    )
                    user_id = cur.lastrowid
                    session["user_id"] = user_id
                    session["full_name"] = full_name
                    session["email"] = email
                    session["role"] = "citizen"
                    log_activity(user_id, "account_created", "Registered SETU citizen account.")
                    flash("Account created. Please complete your citizen profile.", "success")
                    return redirect(url_for("profile"))
    return render_template("register.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        verify_csrf()
        email = (request.form.get("email") or "").strip().lower()
        password = request.form.get("password") or ""
        with db_cursor() as (_, cur):
            cur.execute("SELECT id, full_name, email, role, password_hash FROM users WHERE email = %s", (email,))
            user = cur.fetchone()
        if user and check_password_hash(user["password_hash"], password):
            session["user_id"] = user["id"]
            session["full_name"] = user["full_name"]
            session["email"] = user["email"]
            session["role"] = user.get("role") or "citizen"
            log_activity(user["id"], "login", "Signed in to SETU portal.")
            if session["role"] == "admin":
                return redirect(url_for("admin_dashboard"))
            prof = fetch_user_profile(user["id"])
            if not is_profile_complete(prof):
                return redirect(url_for("profile"))
            return redirect(url_for("dashboard"))
        flash("Invalid email address or password.", "danger")
    return render_template("login.html")


@app.route("/logout", methods=["POST"])
@login_required
def logout():
    verify_csrf()
    session.clear()
    flash("You have been signed out.", "info")
    return redirect(url_for("home"))


# ========================
# DASHBOARD & PROFILE
# ========================
@app.route("/dashboard")
@login_required
def dashboard():
    user_id = session["user_id"]
    prof = fetch_user_profile(user_id)
    complete = is_profile_complete(prof)
    schemes = fetch_all_schemes()
    partners = fetch_channel_partners()
    evaluation = evaluate_all_schemes(schemes, prof or {})

    with db_cursor() as (_, cur):
        cur.execute(
            "SELECT COUNT(*) AS c FROM recommendation_history WHERE user_id = %s",
            (user_id,),
        )
        rec_count = cur.fetchone()["c"]
        cur.execute(
            "SELECT summary, scheme_code, created_at FROM user_activity WHERE user_id = %s ORDER BY id DESC LIMIT 8",
            (user_id,),
        )
        activities = cur.fetchall()

    return render_template(
        "dashboard.html",
        profile=prof,
        profile_complete=complete,
        total_schemes=len(schemes),
        eligible_count=len(evaluation["eligible"]),
        potentially_count=len(evaluation["potentially_eligible"]),
        rec_count=rec_count,
        partners_count=len(partners),
        top_eligible=evaluation["eligible"][:4],
        activities=activities,
    )


@app.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    user_id = session["user_id"]
    prof = fetch_user_profile(user_id)
    complete = is_profile_complete(prof)
    edit_mode = (request.args.get("edit") == "1") or (not complete)

    if request.method == "POST":
        verify_csrf()
        mobile = (request.form.get("mobile_number") or "").strip()
        age_raw = (request.form.get("age") or "").strip()
        gender = request.form.get("gender") or "Female"
        district = (request.form.get("district") or "Bagalkote").strip()
        occupation = (request.form.get("occupation") or "").strip()
        income_raw = (request.form.get("annual_family_income") or "").strip()
        category = request.form.get("category") or "General"
        is_pwd = 1 if request.form.get("is_pwd") == "on" else 0
        is_artisan = 1 if request.form.get("is_artisan") == "on" else 0
        is_vendor = 1 if request.form.get("is_street_vendor") == "on" else 0

        if not re.match(r"^[6-9]\d{9}$", mobile):
            flash("Enter a valid 10-digit Indian mobile number.", "danger")
            edit_mode = True
        else:
            try:
                age_val = int(age_raw)
                income_val = float(income_raw)
            except ValueError:
                flash("Age and Annual Family Income must be valid numbers.", "danger")
                return render_template("profile.html", profile=prof, profile_complete=complete, edit_mode=True)

            with db_cursor() as (_, cur):
                if prof:
                    cur.execute(
                        """
                        UPDATE user_profiles SET
                            mobile_number=%s, age=%s, gender=%s, district=%s,
                            occupation=%s, annual_family_income=%s, category=%s,
                            is_pwd=%s, is_artisan=%s, is_street_vendor=%s
                        WHERE user_id=%s
                        """,
                        (mobile, age_val, gender, district, occupation, income_val, category, is_pwd, is_artisan, is_vendor, user_id),
                    )
                    log_activity(user_id, "profile_updated", f"Updated citizen profile ({district}, {category}).")
                else:
                    cur.execute(
                        """
                        INSERT INTO user_profiles (
                            user_id, mobile_number, age, gender, district,
                            occupation, annual_family_income, category,
                            is_pwd, is_artisan, is_street_vendor
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (user_id, mobile, age_val, gender, district, occupation, income_val, category, is_pwd, is_artisan, is_vendor),
                    )
                    log_activity(user_id, "profile_completed", f"Completed citizen profile ({district}, {category}).")
            flash("Profile saved successfully.", "success")
            return redirect(url_for("profile"))

    return render_template("profile.html", profile=prof, profile_complete=complete, edit_mode=edit_mode)


# ========================
# SCHEMES DIRECTORY
# ========================
DIRECTORY_FILTERS = [
    "All", "SC", "ST", "OBC", "Women", "General", "Minority",
    "Persons with Disabilities", "Artisan", "Street Vendors",
    "Education loans", "Business loans", "Microfinance schemes",
]


@app.route("/schemes")
def schemes():
    q = (request.args.get("q") or "").strip().lower()
    active_filter = request.args.get("filter") or "All"
    verification = request.args.get("verification") or "All"

    all_schemes = fetch_all_schemes()
    filtered = []
    for s in all_schemes:
        if q:
            hay = " ".join(
                [s["scheme_name"], s["agency"], s["scheme_code"], s["description"]]
                + s["eligible_categories"]
                + s["scheme_types"]
            ).lower()
            if q not in hay:
                continue
        if active_filter != "All":
            if active_filter not in s["eligible_categories"] and active_filter not in s["scheme_types"]:
                continue
        if verification != "All" and s["verification"] != verification:
            continue
        filtered.append(s)

    return render_template(
        "schemes.html",
        schemes=filtered,
        filters=DIRECTORY_FILTERS,
        q=request.args.get("q") or "",
        active_filter=active_filter,
        verification=verification,
    )


@app.route("/schemes/<scheme_code>")
def scheme_detail(scheme_code):
    scheme = fetch_scheme_by_code(scheme_code)
    if not scheme:
        abort(404)
    return render_template("scheme_detail.html", scheme=scheme)


# ========================
# ELIGIBILITY CHECKER
# ========================
@app.route("/eligibility", methods=["GET", "POST"])
def eligibility():
    prof = fetch_user_profile(session["user_id"]) if "user_id" in session else {}
    eval_input = dict(prof or {})

    if request.method == "POST":
        verify_csrf()
        eval_input["age"] = int(request.form["age"]) if request.form.get("age") else None
        eval_input["annual_family_income"] = (
            float(request.form["annual_family_income"])
            if request.form.get("annual_family_income")
            else None
        )
        eval_input["category"] = request.form.get("category") or None
        eval_input["gender"] = request.form.get("gender") or None
        eval_input["occupation"] = (request.form.get("occupation") or "").strip() or None
        eval_input["is_pwd"] = request.form.get("is_pwd") == "on"
        eval_input["is_artisan"] = request.form.get("is_artisan") == "on"
        eval_input["is_street_vendor"] = request.form.get("is_street_vendor") == "on"

    evaluation = evaluate_all_schemes(fetch_all_schemes(), eval_input)
    if "user_id" in session:
        log_activity(
            session["user_id"],
            "eligibility_check",
            f"Checked eligibility: {len(evaluation['eligible'])} eligible, {len(evaluation['potentially_eligible'])} potentially eligible.",
        )

    return render_template("eligibility.html", evaluation=evaluation, eval_input=eval_input)


# ========================
# AI RECOMMENDER
# ========================
@app.route("/recommendations", methods=["GET", "POST"])
@login_required
def recommendations():
    user_id = session["user_id"]
    prof = fetch_user_profile(user_id)
    ranked = None
    purpose = "Start a new small business / micro-enterprise"
    desired_amount = 250000

    if request.method == "POST":
        verify_csrf()
        if not is_profile_complete(prof):
            flash("Please complete your profile before generating recommendations.", "warning")
            return redirect(url_for("profile"))

        purpose = (request.form.get("funding_purpose") or purpose).strip()
        amt_raw = (request.form.get("desired_loan_amount") or "").strip()
        desired_amount = float(amt_raw) if amt_raw else None
        ranked = rank_recommendations(fetch_all_schemes(), prof, purpose, desired_amount)

        codes = [r["result"]["scheme"]["scheme_code"] for r in ranked]
        elig_c = sum(1 for r in ranked if r["result"]["status"] == "eligible")
        pot_c = sum(1 for r in ranked if r["result"]["status"] == "potentially_eligible")

        with db_cursor() as (_, cur):
            cur.execute(
                """
                INSERT INTO recommendation_history (
                    user_id, funding_purpose, desired_loan_amount,
                    eligible_count, potentially_eligible_count, recommended_scheme_codes
                ) VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (user_id, purpose, desired_amount, elig_c, pot_c, json.dumps(codes)),
            )
        log_activity(user_id, "recommendation_generated", f"Generated {len(ranked)} recommendations for {purpose}.")

    with db_cursor() as (_, cur):
        cur.execute(
            "SELECT * FROM recommendation_history WHERE user_id = %s ORDER BY id DESC LIMIT 10",
            (user_id,),
        )
        history = cur.fetchall()

    return render_template(
        "recommendations.html",
        profile=prof,
        profile_complete=is_profile_complete(prof),
        ranked=ranked,
        purpose=purpose,
        desired_amount=desired_amount,
        history=history,
    )


# ========================
# RAG SCHEME ASSISTANT
# ========================
@app.route("/assistant", methods=["GET", "POST"])
def assistant():
    result = None
    question = ""
    if request.method == "POST":
        verify_csrf()
        question = (request.form.get("question") or "").strip()
        if len(question) >= 3:
            prof = fetch_user_profile(session["user_id"]) if "user_id" in session else None
            result = answer_question(fetch_all_schemes(), question, profile=prof)
            if "user_id" in session:
                log_activity(session["user_id"], "rag_question", f"Asked Assistant: {question[:80]}")
        else:
            flash("Please enter a question about government schemes.", "warning")
    return render_template("assistant.html", question=question, result=result)


# ========================
# EMI CALCULATOR & MAP
# ========================
@app.route("/emi")
def emi():
    return render_template("emi.html")


@app.route("/partners")
def partners():
    taluk = request.args.get("taluk") or "All"
    partner_type = request.args.get("partner_type") or "All"
    all_partners = fetch_channel_partners()
    filtered = fetch_channel_partners(taluk=taluk, partner_type=partner_type)
    taluks = sorted({p["taluk"] for p in all_partners})
    partner_types = sorted({p["partner_type"] for p in all_partners})
    return render_template(
        "partners.html",
        partners=filtered,
        taluks=taluks,
        partner_types=partner_types,
        selected_taluk=taluk,
        selected_type=partner_type,
    )


# ========================
# ADMIN PORTAL ROUTES
# ========================
@app.route("/admin/login", methods=["GET", "POST"])
def admin_login():
    state = get_admin_config_state()
    if request.method == "POST":
        verify_csrf()
        if state["source"] == "unclaimed":
            full_name = (request.form.get("full_name") or "SETU Administrator").strip()
            email = (request.form.get("email") or "").strip().lower()
            password = request.form.get("password") or ""
            confirm = request.form.get("confirm_password") or ""
            if len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
                flash("Admin password must be at least 8 characters with letters and numbers.", "danger")
            elif password != confirm:
                flash("Passwords do not match.", "danger")
            elif not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                flash("Enter a valid admin email address.", "danger")
            else:
                pw_hash = generate_password_hash(password)
                set_admin_setting("admin_email", email)
                set_admin_setting("admin_name", full_name)
                set_admin_setting("admin_passcode_hash", pw_hash)
                admin_user = upsert_admin_user(email, full_name, pw_hash)
                session["user_id"] = admin_user["id"]
                session["full_name"] = admin_user["full_name"]
                session["email"] = admin_user["email"]
                session["role"] = "admin"
                log_activity(admin_user["id"], "admin_setup", "Initialized SETU Administrator account.")
                flash("Administrator account initialized.", "success")
                return redirect(url_for("admin_dashboard"))
        else:
            email = (request.form.get("email") or "").strip().lower()
            password = request.form.get("password") or ""
            valid = False
            if email == state["admin_email"].lower():
                if state["source"] == "env":
                    valid = secrets.compare_digest(password, (os.getenv("ADMIN_PASSCODE") or "").strip())
                else:
                    stored_hash = get_admin_setting("admin_passcode_hash") or ""
                    valid = check_password_hash(stored_hash, password)
            if valid:
                admin_name = get_admin_setting("admin_name") or "SETU Administrator"
                admin_user = upsert_admin_user(email, admin_name, generate_password_hash(password))
                session["user_id"] = admin_user["id"]
                session["full_name"] = admin_user["full_name"]
                session["email"] = admin_user["email"]
                session["role"] = "admin"
                log_activity(admin_user["id"], "admin_login", "Signed in to SETU Admin Portal.")
                return redirect(url_for("admin_dashboard"))
            flash("Invalid administrator email or password.", "danger")

    return render_template("admin_login.html", admin_state=state)


@app.route("/admin")
@admin_required
def admin_dashboard():
    analytics = fetch_admin_analytics()
    all_schemes = fetch_all_schemes()
    all_partners = fetch_channel_partners()
    return render_template(
        "admin_dashboard.html",
        analytics=analytics,
        schemes=all_schemes,
        partners=all_partners,
    )


@app.route("/admin/schemes/add", methods=["POST"])
@admin_required
def admin_add_scheme():
    verify_csrf()
    code = (request.form.get("scheme_code") or "").strip().upper()
    name = (request.form.get("scheme_name") or "").strip()
    agency = (request.form.get("agency") or "").strip()
    level = request.form.get("level") or "State"
    state = (request.form.get("state") or "Karnataka").strip() if level == "State" else None
    description = (request.form.get("description") or "").strip()
    verification = request.form.get("verification") or "Official"
    source_label = (request.form.get("source_label") or "Official Portal").strip()
    source_url = (request.form.get("source_url") or "").strip()

    parsed_url = urlparse(source_url)
    if not code or not name or not agency or len(description) < 15:
        flash("Please complete required scheme fields (code, name, agency, description).", "danger")
        return redirect(url_for("admin_dashboard"))
    if parsed_url.scheme not in ("http", "https") or not parsed_url.netloc:
        flash("Source URL must be a valid https:// or http:// link.", "danger")
        return redirect(url_for("admin_dashboard"))
    if fetch_scheme_by_code(code):
        flash(f"Scheme code {code} already exists.", "danger")
        return redirect(url_for("admin_dashboard"))

    def _lines(field_name, fallback):
        items = [ln.strip() for ln in (request.form.get(field_name) or "").splitlines() if ln.strip()]
        return items or fallback

    def _num(field_name, cast):
        raw = (request.form.get(field_name) or "").strip()
        return cast(raw) if raw else None

    scheme_types = [s.strip() for s in (request.form.get("scheme_types") or "Business Loan").split(",") if s.strip()]
    categories = [c.strip() for c in (request.form.get("eligible_categories") or "General,OBC,SC,ST").split(",") if c.strip()]

    create_scheme_record(
        {
            "scheme_code": code,
            "scheme_name": name,
            "agency": agency,
            "level": level if level in ("Central", "State") else "State",
            "state": state,
            "description": description,
            "scheme_types": scheme_types,
            "eligible_categories": categories,
            "gender": (request.form.get("gender") or "").strip() or None,
            "min_age": _num("min_age", int),
            "max_age": _num("max_age", int),
            "max_family_income": _num("max_family_income", float),
            "min_loan": _num("min_loan", float),
            "max_loan": _num("max_loan", float),
            "interest": (request.form.get("interest") or "").strip() or None,
            "repayment": (request.form.get("repayment") or "").strip() or None,
            "benefits": _lines("benefits", ["Government-backed financial assistance"]),
            "eligibility_requirements": _lines("eligibility_requirements", ["As per official scheme circular"]),
            "documents": _lines("documents", ["Aadhaar Card", "Bank Passbook"]),
            "sources": [{"label": source_label, "url": source_url}],
            "verification": verification if verification in ("Official", "Secondary", "Needs Check") else "Official",
            "notes": (request.form.get("notes") or "").strip() or None,
        }
    )
    log_activity(session["user_id"], "admin_scheme_added", f"Added scheme {name} ({verification}).", code)
    flash(f"Scheme '{name}' added and published live.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/schemes/<scheme_code>/verify", methods=["POST"])
@admin_required
def admin_verify_scheme(scheme_code):
    verify_csrf()
    verification = request.form.get("verification") or "Official"
    if verification in ("Official", "Secondary", "Needs Check"):
        update_scheme_verification(scheme_code, verification)
        log_activity(session["user_id"], "admin_scheme_verified", f"Set {scheme_code} verification to {verification}.", scheme_code)
        flash(f"Updated {scheme_code} verification to {verification}.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/schemes/<scheme_code>/delete", methods=["POST"])
@admin_required
def admin_delete_scheme(scheme_code):
    verify_csrf()
    delete_scheme_record(scheme_code)
    log_activity(session["user_id"], "admin_scheme_deleted", f"Deleted scheme {scheme_code}.")
    flash(f"Removed scheme {scheme_code}.", "info")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/partners/add", methods=["POST"])
@admin_required
def admin_add_partner():
    verify_csrf()
    try:
        lat = float(request.form.get("latitude") or "16.185")
        lng = float(request.form.get("longitude") or "75.696")
    except ValueError:
        flash("Latitude and Longitude must be valid numbers.", "danger")
        return redirect(url_for("admin_dashboard"))

    partner_name = (request.form.get("partner_name") or "").strip()
    if len(partner_name) < 3:
        flash("Channel partner name is required.", "danger")
        return redirect(url_for("admin_dashboard"))

    create_channel_partner_record(
        {
            "partner_name": partner_name,
            "partner_type": (request.form.get("partner_type") or "Lead Bank Office").strip(),
            "district": (request.form.get("district") or "Bagalkote").strip(),
            "taluk": (request.form.get("taluk") or "Bagalkote").strip(),
            "address": (request.form.get("address") or "").strip(),
            "contact_phone": (request.form.get("contact_phone") or "").strip(),
            "contact_email": (request.form.get("contact_email") or "").strip() or None,
            "latitude": lat,
            "longitude": lng,
            "supported_schemes": (request.form.get("supported_schemes") or "").strip() or None,
            "verified": request.form.get("verified") == "on",
        }
    )
    log_activity(session["user_id"], "admin_partner_added", f"Added channel partner {partner_name}.")
    flash(f"Channel partner '{partner_name}' added and published live.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/partners/<int:partner_id>/verify", methods=["POST"])
@admin_required
def admin_verify_partner(partner_id):
    verify_csrf()
    verified = request.form.get("verified") == "1"
    update_partner_verification(partner_id, verified)
    log_activity(session["user_id"], "admin_partner_verified", f"Updated partner #{partner_id} verification.")
    flash("Updated channel partner verification status.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/partners/<int:partner_id>/delete", methods=["POST"])
@admin_required
def admin_delete_partner(partner_id):
    verify_csrf()
    delete_channel_partner_record(partner_id)
    log_activity(session["user_id"], "admin_partner_deleted", f"Deleted channel partner #{partner_id}.")
    flash("Removed channel partner.", "info")
    return redirect(url_for("admin_dashboard"))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
