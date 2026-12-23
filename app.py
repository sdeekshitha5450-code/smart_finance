import json
import os
from datetime import date, timedelta
from flask import Flask
from flask_login import LoginManager, current_user
from flask_wtf.csrf import CSRFProtect

from config import Config
from models import (
    Budget,
    Category,
    Contribution,
    DEFAULT_CATEGORIES,
    SavingsGoal,
    Scheme,
    Transaction,
    User,
    db,
)
from routes.advisor import advisor_bp
from routes.auth import auth_bp
from routes.budget import budget_bp
from routes.planner import planner_bp
from routes.savings import savings_bp
from routes.schemes import schemes_bp
from translations import get_labels
from utils import format_inr

csrf = CSRFProtect()
login_manager = LoginManager()
login_manager.login_view = "auth.login"
login_manager.login_message_category = "info"


@login_manager.user_loader
def load_user(user_id: str):
    return db.session.get(User, int(user_id))


def seed_schemes(json_path: str) -> None:
    if Scheme.query.count() > 0:
        return
    if not os.path.exists(json_path):
        return
    with open(json_path, "r", encoding="utf-8") as f:
        rows = json.load(f)
    for item in rows:
        scheme = Scheme(
            name=item["name"],
            category=item["category"],
            description=item["description"],
            min_age=item.get("min_age"),
            max_age=item.get("max_age"),
            max_annual_income=item.get("max_annual_income"),
            occupations=",".join(item.get("occupations", ["All"])),
            gender=item.get("gender", "All"),
            state=item.get("state", "All"),
            bpl_required=bool(item.get("bpl_required", False)),
            social_categories=",".join(item.get("social_categories", ["All"])),
            benefits=item["benefits"],
            how_to_apply=item["how_to_apply"],
            official_url=item["official_url"],
        )
        db.session.add(scheme)
    db.session.commit()


def seed_demo_user() -> None:
    demo_email = "asha@homefinance.in"
    if User.query.filter_by(email=demo_email).first():
        return

    user = User(
        email=demo_email,
        name="Asha Kulkarni",
        age=34,
        state="Karnataka",
        monthly_income=38000,
        family_size=4,
        occupation="self-employed",
        gender="Female",
        social_category="General",
        is_bpl=False,
        is_admin=True,
    )
    user.set_password("Demo@1234")
    db.session.add(user)
    db.session.flush()

    cat_map = {}
    for cname, kind in DEFAULT_CATEGORIES:
        c = Category(user_id=user.id, name=cname, kind=kind, is_default=True)
        db.session.add(c)
        db.session.flush()
        cat_map[cname] = c.id

    today = date.today()
    # Seed 6 months of realistic household data
    for m_offset in range(6):
        ref = date(today.year, today.month, 1) - timedelta(days=m_offset * 28)
        y, m = ref.year, ref.month
        db.session.add(
            Transaction(
                user_id=user.id,
                category_id=cat_map["Salary / Wages"],
                tx_type="income",
                amount=38000,
                tx_date=date(y, m, 2),
                note="Monthly household earnings",
                payment_mode="Bank Transfer",
            )
        )
        sample_expenses = [
            ("Groceries", 8200, "Ration & vegetables", "UPI", 5),
            ("Rent", 9500, "House rent", "Bank Transfer", 6),
            ("Utilities", 1800, "Electricity, water & LPG", "UPI", 10),
            ("Transport", 2100, "Bus & auto commute", "Cash", 12),
            ("Education", 3500, "School fees & books", "UPI", 15),
            ("Healthcare", 1400, "Clinic & medicines", "Cash", 18),
            ("Entertainment", 1200, "Family outing", "UPI", 22),
        ]
        for cname, amt, note, mode, day_num in sample_expenses:
            db.session.add(
                Transaction(
                    user_id=user.id,
                    category_id=cat_map[cname],
                    tx_type="expense",
                    amount=amt,
                    tx_date=date(y, m, min(day_num, 28)),
                    note=note,
                    payment_mode=mode,
                )
            )

    month_key = today.strftime("%Y-%m")
    for cname, limit in [("Groceries", 9000), ("Rent", 9500), ("Utilities", 2500), ("Transport", 2500), ("Entertainment", 1500)]:
        db.session.add(
            Budget(user_id=user.id, category_id=cat_map[cname], month_key=month_key, monthly_limit=limit)
        )

    g1 = SavingsGoal(
        user_id=user.id,
        name="Family Emergency Fund",
        target_amount=165000,
        current_amount=92000,
        target_date=today + timedelta(days=365),
    )
    g2 = SavingsGoal(
        user_id=user.id,
        name="Child Higher Education Fund",
        target_amount=250000,
        current_amount=65000,
        target_date=today + timedelta(days=730),
    )
    db.session.add_all([g1, g2])
    db.session.flush()
    db.session.add(
        Contribution(goal_id=g1.id, user_id=user.id, amount=10000, contributed_on=today - timedelta(days=10), note="Monthly surplus")
    )
    db.session.commit()


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)

    db.init_app(app)
    csrf.init_app(app)
    login_manager.init_app(app)

    app.jinja_env.filters["inr"] = format_inr

    @app.context_processor
    def inject_translations():
        lang = current_user.preferred_lang if current_user.is_authenticated else "en"
        return {"t": get_labels(lang), "current_lang": lang}

    app.register_blueprint(auth_bp)
    app.register_blueprint(budget_bp)
    app.register_blueprint(savings_bp)
    app.register_blueprint(schemes_bp)
    app.register_blueprint(planner_bp)
    app.register_blueprint(advisor_bp)

    with app.app_context():
        db.create_all()
        seed_schemes(app.config["SCHEMES_JSON_PATH"])
        seed_demo_user()

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
