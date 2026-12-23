from flask import Blueprint, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required, login_user, logout_user

from models import Category, DEFAULT_CATEGORIES, User, db

auth_bp = Blueprint("auth", __name__)

INDIAN_STATES = [
    "Karnataka", "Maharashtra", "Tamil Nadu", "Kerala", "Telangana", "Andhra Pradesh",
    "Delhi", "Uttar Pradesh", "Gujarat", "Rajasthan", "West Bengal", "Bihar",
    "Madhya Pradesh", "Odisha", "Punjab", "Haryana", "Assam", "Jharkhand",
    "Chhattisgarh", "Uttarakhand", "Himachal Pradesh", "Goa", "Other",
]


@auth_bp.route("/register", methods=["GET", "POST"])
def register():
    if current_user.is_authenticated:
        return redirect(url_for("budget.dashboard"))

    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        name = request.form.get("name", "").strip()

        if not email or not password or not name:
            flash("Please fill in your name, email, and password.", "danger")
            return render_template("register.html", states=INDIAN_STATES)

        if len(password) < 6:
            flash("Password must be at least 6 characters long.", "danger")
            return render_template("register.html", states=INDIAN_STATES)

        if User.query.filter_by(email=email).first():
            flash("An account with this email already exists. Please login.", "warning")
            return redirect(url_for("auth.login"))

        try:
            age = max(1, min(110, int(request.form.get("age") or 30)))
            monthly_income = max(0.0, float(request.form.get("monthly_income") or 0))
            family_size = max(1, min(30, int(request.form.get("family_size") or 4)))
        except ValueError:
            flash("Please enter valid numbers for age, income, and family size.", "danger")
            return render_template("register.html", states=INDIAN_STATES)

        user = User(
            email=email,
            name=name,
            age=age,
            state=request.form.get("state", "Karnataka"),
            monthly_income=monthly_income,
            family_size=family_size,
            occupation=request.form.get("occupation", "salaried"),
            gender=request.form.get("gender", "Female"),
            social_category=request.form.get("social_category", "General"),
            is_bpl=request.form.get("is_bpl") == "on",
        )
        user.set_password(password)
        db.session.add(user)
        db.session.flush()

        for cat_name, kind in DEFAULT_CATEGORIES:
            db.session.add(Category(user_id=user.id, name=cat_name, kind=kind, is_default=True))

        db.session.commit()
        login_user(user)
        flash("Welcome to HomeFinance Guide! Your household profile is ready.", "success")
        return redirect(url_for("budget.dashboard"))

    return render_template("register.html", states=INDIAN_STATES)


@auth_bp.route("/login", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("budget.dashboard"))

    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        user = User.query.filter_by(email=email).first()
        if user and user.check_password(password):
            login_user(user)
            flash(f"Welcome back, {user.name}!", "success")
            return redirect(url_for("budget.dashboard"))
        flash("Invalid email or password.", "danger")

    return render_template("login.html")


@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    flash("You have been logged out safely.", "info")
    return redirect(url_for("auth.login"))


@auth_bp.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    if request.method == "POST":
        name = request.form.get("name", "").strip()
        if not name:
            flash("Name cannot be empty.", "danger")
            return render_template("profile.html", states=INDIAN_STATES)

        try:
            current_user.name = name
            current_user.age = max(1, min(110, int(request.form.get("age") or current_user.age)))
            current_user.state = request.form.get("state", current_user.state)
            current_user.monthly_income = max(0.0, float(request.form.get("monthly_income") or 0))
            current_user.family_size = max(1, min(30, int(request.form.get("family_size") or 1)))
            current_user.occupation = request.form.get("occupation", current_user.occupation)
            current_user.gender = request.form.get("gender", current_user.gender)
            current_user.social_category = request.form.get("social_category", current_user.social_category)
            current_user.is_bpl = request.form.get("is_bpl") == "on"
            lang = request.form.get("preferred_lang", "en")
            if lang in ("en", "hi", "kn"):
                current_user.preferred_lang = lang
            db.session.commit()
            flash("Profile updated! Scheme recommendations have been refreshed.", "success")
        except ValueError:
            db.session.rollback()
            flash("Please provide valid numeric values for age, income, and family size.", "danger")

    return render_template("profile.html", states=INDIAN_STATES)


@auth_bp.route("/language/<lang_code>", methods=["POST"])
@login_required
def set_language(lang_code: str):
    if lang_code in ("en", "hi", "kn"):
        current_user.preferred_lang = lang_code
        db.session.commit()
    return redirect(request.referrer or url_for("budget.dashboard"))
