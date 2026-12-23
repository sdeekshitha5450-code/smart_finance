import json
from flask import Blueprint, current_app, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required

from models import Scheme, db
from utils import evaluate_scheme_eligibility

schemes_bp = Blueprint("schemes", __name__)

SCHEME_CATEGORIES = [
    "savings",
    "insurance",
    "pension",
    "health",
    "housing",
    "agriculture",
    "education",
    "women/child welfare",
]


@schemes_bp.route("/schemes")
@login_required
def list_schemes():
    keyword = request.args.get("q", "").strip().lower()
    category = request.args.get("category", "").strip()
    state = request.args.get("state", "").strip()

    query = Scheme.query
    if category:
        query = query.filter(Scheme.category == category)
    if state:
        query = query.filter((Scheme.state == state) | (Scheme.state == "All"))

    schemes = query.order_by(Scheme.name.asc()).all()
    if keyword:
        schemes = [
            s
            for s in schemes
            if keyword in s.name.lower()
            or keyword in s.description.lower()
            or keyword in s.benefits.lower()
        ]

    states = sorted({s.state for s in Scheme.query.all() if s.state})
    return render_template(
        "schemes.html",
        schemes=schemes,
        categories=SCHEME_CATEGORIES,
        states=states,
        selected_category=category,
        selected_state=state,
        keyword=request.args.get("q", ""),
    )


@schemes_bp.route("/schemes/for-me")
@login_required
def schemes_for_me():
    all_schemes = Scheme.query.order_by(Scheme.name.asc()).all()
    evaluated = []
    for s in all_schemes:
        result = evaluate_scheme_eligibility(current_user, s)
        evaluated.append({"scheme": s, **result})

    order = {"Eligible": 0, "Possibly eligible": 1, "Not eligible": 2}
    evaluated.sort(key=lambda item: (order.get(item["status"], 3), item["scheme"].name))

    return render_template("schemes_for_me.html", evaluated=evaluated)


@schemes_bp.route("/schemes/admin", methods=["GET", "POST"])
@login_required
def manage_schemes():
    if not current_user.is_admin:
        flash("Admin access is required to edit schemes.", "warning")
        return redirect(url_for("schemes.list_schemes"))

    if request.method == "POST":
        name = request.form.get("name", "").strip()
        category = request.form.get("category", "savings").strip()
        description = request.form.get("description", "").strip()
        benefits = request.form.get("benefits", "").strip()
        how_to_apply = request.form.get("how_to_apply", "").strip()
        official_url = request.form.get("official_url", "").strip()

        if not (official_url.startswith("https://") or official_url.startswith("http://")):
            flash("Official URL must start with https:// or http://.", "danger")
            return redirect(url_for("schemes.manage_schemes"))

        if not name or not description or not benefits:
            flash("Name, description, and benefits are required.", "danger")
            return redirect(url_for("schemes.manage_schemes"))

        min_age = int(request.form["min_age"]) if request.form.get("min_age") else None
        max_age = int(request.form["max_age"]) if request.form.get("max_age") else None
        max_income = float(request.form["max_annual_income"]) if request.form.get("max_annual_income") else None

        scheme = Scheme.query.filter_by(name=name).first()
        if not scheme:
            scheme = Scheme(name=name)
            db.session.add(scheme)

        scheme.category = category
        scheme.description = description
        scheme.min_age = min_age
        scheme.max_age = max_age
        scheme.max_annual_income = max_income
        scheme.occupations = request.form.get("occupations", "All").strip() or "All"
        scheme.gender = request.form.get("gender", "All").strip() or "All"
        scheme.state = request.form.get("state", "All").strip() or "All"
        scheme.bpl_required = request.form.get("bpl_required") == "on"
        scheme.benefits = benefits
        scheme.how_to_apply = how_to_apply
        scheme.official_url = official_url
        db.session.commit()

        # Persist back to data/schemes.json so seed stays up to date
        all_rows = []
        for s in Scheme.query.order_by(Scheme.id.asc()).all():
            all_rows.append({
                "name": s.name,
                "category": s.category,
                "description": s.description,
                "min_age": s.min_age,
                "max_age": s.max_age,
                "max_annual_income": s.max_annual_income,
                "occupations": [x.strip() for x in (s.occupations or "All").split(",")],
                "gender": s.gender,
                "state": s.state,
                "bpl_required": s.bpl_required,
                "social_categories": [x.strip() for x in (s.social_categories or "All").split(",")],
                "benefits": s.benefits,
                "how_to_apply": s.how_to_apply,
                "official_url": s.official_url,
            })
        with open(current_app.config["SCHEMES_JSON_PATH"], "w", encoding="utf-8") as f:
            json.dump(all_rows, f, indent=2, ensure_ascii=False)

        flash(f"Saved scheme '{name}' and updated schemes.json.", "success")
        return redirect(url_for("schemes.manage_schemes"))

    schemes = Scheme.query.order_by(Scheme.name.asc()).all()
    return render_template("scheme_admin.html", schemes=schemes, categories=SCHEME_CATEGORIES)
