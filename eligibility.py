import re


def evaluate_scheme(scheme: dict, profile: dict) -> dict:
    matched = []
    missing = []
    disqualifying = []
    advisory = []

    age = profile.get("age")
    income = profile.get("annual_family_income")
    category = profile.get("category")
    gender = profile.get("gender")
    district = profile.get("district") or "Bagalkote"
    occupation = (profile.get("occupation") or "").strip()
    occ_lower = occupation.lower()

    is_woman = gender == "Female"
    is_pwd = bool(profile.get("is_pwd"))
    is_artisan = bool(profile.get("is_artisan")) or bool(
        re.search(
            r"artisan|weaver|carpenter|tailor|potter|blacksmith|goldsmith|cobbler|craft|handloom|mason|barber",
            occ_lower,
        )
    )
    is_vendor = bool(profile.get("is_street_vendor")) or bool(
        re.search(r"vendor|hawker|street|cart|stall|vegetable|fruit seller", occ_lower)
    )
    is_safai = bool(re.search(r"safai|sanitation|waste|scavenger", occ_lower))

    # Age checks
    if scheme.get("min_age") is not None:
        if age is None:
            missing.append(f"Age (minimum {scheme['min_age']} years required)")
        elif age < scheme["min_age"]:
            disqualifying.append(
                f"Age {age} is below the minimum requirement of {scheme['min_age']} years."
            )
        else:
            matched.append(f"Age {age} satisfies the minimum age of {scheme['min_age']} years.")

    if scheme.get("max_age") is not None:
        if age is None:
            missing.append(f"Age (maximum {scheme['max_age']} years allowed)")
        elif age > scheme["max_age"]:
            disqualifying.append(
                f"Age {age} exceeds the maximum limit of {scheme['max_age']} years."
            )
        else:
            matched.append(f"Age {age} is within the maximum limit of {scheme['max_age']} years.")

    # Strict gender check
    if scheme.get("gender") == "Female":
        if not gender or gender == "Prefer not to say":
            missing.append("Gender (scheme is exclusively for women entrepreneurs)")
        elif not is_woman:
            disqualifying.append("This scheme is exclusively available to female applicants.")
        else:
            matched.append("Meets the women entrepreneur criterion.")

    # Karnataka state check
    if scheme.get("state") == "Karnataka":
        if not district:
            missing.append("District / Karnataka residence verification")
        else:
            matched.append(f"District ({district}) aligns with Karnataka state scheme coverage.")

    code = scheme["scheme_code"]
    if code == "STANDUP-INDIA":
        if category in ("SC", "ST") or is_woman:
            matched.append("Qualifies under Stand-Up India SC/ST or Women target group.")
        elif not category or not gender or gender == "Prefer not to say":
            missing.append("Category (SC/ST) or Gender (Female) confirmation required")
        else:
            disqualifying.append("Stand-Up India requires SC/ST category or Women entrepreneur.")
        advisory.append("Must be a Greenfield (first-time) enterprise.")
    elif code == "NSFDC-TERM-LOAN":
        if not category:
            missing.append("Community Category (SC required)")
        elif category != "SC":
            disqualifying.append(f"NSFDC is exclusively for SC beneficiaries (profile: {category}).")
        else:
            matched.append("Scheduled Caste (SC) category matches NSFDC.")
    elif code == "NBCFDC-TERM-LOAN":
        if not category:
            missing.append("Community Category (OBC required)")
        elif category != "OBC":
            disqualifying.append(f"NBCFDC is exclusively for OBC beneficiaries (profile: {category}).")
        else:
            matched.append("OBC category matches NBCFDC.")
    elif code == "NBCFDC-EDUCATION":
        if not category:
            missing.append("Community Category (SC or OBC required)")
        elif category not in ("SC", "OBC"):
            disqualifying.append(f"Concessional education loan applies to SC/OBC students (profile: {category}).")
        else:
            matched.append(f"{category} category matches concessional education loan coverage.")
    elif code == "NSTFDC-TERM-LOAN":
        if not category:
            missing.append("Community Category (ST required)")
        elif category != "ST":
            disqualifying.append(f"NSTFDC is exclusively for ST beneficiaries (profile: {category}).")
        else:
            matched.append("Scheduled Tribe (ST) category matches NSTFDC.")
    elif code == "NMDFC-TERM-EDU":
        if not category:
            missing.append("Community Category (Notified Minority required)")
        elif category != "Minority":
            disqualifying.append(f"NMDFC applies to notified minority communities (profile: {category}).")
        else:
            matched.append("Minority category matches NMDFC eligibility.")
    elif code == "NDFDC-DIVYANGJAN":
        if not is_pwd:
            disqualifying.append("Requires >= 40% benchmark disability (UDID / Disability Certificate).")
        else:
            matched.append("Profile indicates Persons with Disabilities (PwD) eligibility.")
    elif code == "PM-VISHWAKARMA":
        if is_artisan:
            matched.append("Profile indicates traditional artisan / craftsperson activity.")
        else:
            missing.append("Confirmation of work in one of the 18 notified PM Vishwakarma artisan trades")
    elif code == "PM-SVANIDHI":
        if is_vendor:
            matched.append("Profile indicates street vending livelihood.")
        elif not occupation:
            missing.append("Occupation / Street Vendor status (ULB vending certificate required)")
        else:
            disqualifying.append("PM SVANidhi is dedicated to urban/peri-urban street vendors.")
    elif code == "NSKFDC-TERM-LOAN":
        if is_safai:
            matched.append("Occupation aligns with NSKFDC target group.")
        else:
            missing.append("Safai Karamchari / Dependent Identification Certificate required")
    else:
        if not category:
            missing.append("Category (helpful for subsidy slab determination)")
        else:
            matched.append(f"Open to {category} category applicants.")

    # Income check
    max_inc = scheme.get("max_family_income")
    if max_inc is not None:
        effective = 150000 if (code == "KA-UDYOGINI" and category not in ("SC", "ST")) else max_inc
        if income is None:
            missing.append(f"Annual family income (ceiling: ₹{int(effective):,})")
        elif income > effective:
            disqualifying.append(
                f"Annual family income (₹{int(income):,}) exceeds recorded ceiling of ₹{int(effective):,}."
            )
        else:
            matched.append(
                f"Annual family income (₹{int(income):,}) is within ₹{int(effective):,} ceiling."
            )
    else:
        matched.append("No maximum annual family income ceiling recorded.")

    if scheme.get("verification") == "Needs Check":
        advisory.append("Verification Status: Needs Check — confirm current circular on the official link.")

    if disqualifying:
        status = "not_eligible"
    elif missing:
        status = "potentially_eligible"
    else:
        status = "eligible"

    score = 100 if status == "eligible" else (55 if status == "potentially_eligible" else 10)
    if scheme.get("state") == "Karnataka":
        score += 8
    if scheme.get("verification") == "Official":
        score += 5

    return {
        "scheme": scheme,
        "status": status,
        "matched_reasons": matched,
        "missing_fields": missing,
        "disqualifying_reasons": disqualifying,
        "advisory_notes": advisory,
        "score": score,
    }


def evaluate_all_schemes(schemes: list, profile: dict) -> dict:
    results = sorted(
        [evaluate_scheme(s, profile) for s in schemes],
        key=lambda r: r["score"],
        reverse=True,
    )
    return {
        "eligible": [r for r in results if r["status"] == "eligible"],
        "potentially_eligible": [r for r in results if r["status"] == "potentially_eligible"],
        "not_eligible": [r for r in results if r["status"] == "not_eligible"],
        "all": results,
    }


def rank_recommendations(schemes: list, profile: dict, purpose: str, desired_amount=None) -> list:
    ev = evaluate_all_schemes(schemes, profile)
    candidates = ev["eligible"] + ev["potentially_eligible"]
    p_low = (purpose or "").lower()
    ranked = []

    for res in candidates:
        s = res["scheme"]
        types_str = " ".join(s.get("scheme_types", [])).lower()
        desc_str = f"{s['scheme_name']} {s['description']}".lower()

        if any(k in p_low for k in ("education", "study", "college", "degree")):
            purpose_match = "education" in types_str
        elif any(k in p_low for k in ("artisan", "craft", "weaving", "toolkit")):
            purpose_match = "artisan" in desc_str or "Artisan" in s.get("eligible_categories", [])
        elif any(k in p_low for k in ("vendor", "street", "micro")):
            purpose_match = "microfinance" in types_str
        else:
            purpose_match = "business" in types_str or "microfinance" in types_str

        bonus = 30 if purpose_match else -15
        if desired_amount:
            min_l = s.get("min_loan")
            max_l = s.get("max_loan")
            if (min_l is None or desired_amount >= min_l) and (max_l is None or desired_amount <= max_l):
                bonus += 25
            else:
                bonus -= 12

        if purpose_match or (res["score"] + bonus) >= 60:
            ranked.append(
                {
                    "result": res,
                    "rank_score": res["score"] + bonus,
                    "match_summary": (
                        f"{'Eligible' if res['status'] == 'eligible' else 'Potentially eligible'} "
                        f"and aligned with {purpose}."
                    ),
                }
            )

    ranked.sort(key=lambda x: x["rank_score"], reverse=True)
    return ranked[:6]
