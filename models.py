from datetime import date, datetime
from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

db = SQLAlchemy()

DEFAULT_CATEGORIES = [
    ("Groceries", "expense"),
    ("Rent", "expense"),
    ("Utilities", "expense"),
    ("Transport", "expense"),
    ("Education", "expense"),
    ("Healthcare", "expense"),
    ("EMI/Loans", "expense"),
    ("Entertainment", "expense"),
    ("Savings", "expense"),
    ("Other", "expense"),
    ("Salary / Wages", "income"),
    ("Business / Farm Income", "income"),
    ("Government Benefit / Other Income", "income"),
]


class User(UserMixin, db.Model):
    """Registered household member account and scheme-matching profile."""

    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    age = db.Column(db.Integer, default=30)
    state = db.Column(db.String(60), default="Karnataka")
    monthly_income = db.Column(db.Float, default=0.0)
    family_size = db.Column(db.Integer, default=4)
    occupation = db.Column(db.String(40), default="salaried")
    gender = db.Column(db.String(20), default="Female")
    social_category = db.Column(db.String(20), default="General")
    is_bpl = db.Column(db.Boolean, default=False)
    is_admin = db.Column(db.Boolean, default=False)
    preferred_lang = db.Column(db.String(10), default="en")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    categories = db.relationship("Category", backref="user", lazy=True, cascade="all, delete-orphan")
    transactions = db.relationship("Transaction", backref="user", lazy=True, cascade="all, delete-orphan")
    budgets = db.relationship("Budget", backref="user", lazy=True, cascade="all, delete-orphan")
    savings_goals = db.relationship("SavingsGoal", backref="user", lazy=True, cascade="all, delete-orphan")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)


class Category(db.Model):
    """Income and expense categories per user."""

    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    name = db.Column(db.String(60), nullable=False)
    kind = db.Column(db.String(16), nullable=False, default="expense")  # "expense" or "income"
    is_default = db.Column(db.Boolean, default=False)

    transactions = db.relationship("Transaction", backref="category", lazy=True)
    budgets = db.relationship("Budget", backref="category", lazy=True, cascade="all, delete-orphan")


class Transaction(db.Model):
    """Individual household income or expense entry."""

    __tablename__ = "transactions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id"), nullable=False, index=True)
    tx_type = db.Column(db.String(16), nullable=False)  # "income" or "expense"
    amount = db.Column(db.Float, nullable=False)
    tx_date = db.Column(db.Date, nullable=False, default=date.today, index=True)
    note = db.Column(db.String(200), default="")
    payment_mode = db.Column(db.String(30), default="UPI")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Budget(db.Model):
    """Monthly spending limit set per category for a given YYYY-MM."""

    __tablename__ = "budgets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id"), nullable=False, index=True)
    month_key = db.Column(db.String(7), nullable=False, index=True)  # YYYY-MM
    monthly_limit = db.Column(db.Float, nullable=False)

    __table_args__ = (
        db.UniqueConstraint("user_id", "category_id", "month_key", name="uq_user_cat_month"),
    )


class SavingsGoal(db.Model):
    """Long-term or short-term household savings goal."""

    __tablename__ = "savings_goals"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    name = db.Column(db.String(100), nullable=False)
    target_amount = db.Column(db.Float, nullable=False)
    current_amount = db.Column(db.Float, nullable=False, default=0.0)
    target_date = db.Column(db.Date, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    contributions = db.relationship(
        "Contribution", backref="goal", lazy=True, cascade="all, delete-orphan", order_by="Contribution.contributed_on.desc()"
    )


class Contribution(db.Model):
    """Deposit added toward a specific SavingsGoal."""

    __tablename__ = "contributions"

    id = db.Column(db.Integer, primary_key=True)
    goal_id = db.Column(db.Integer, db.ForeignKey("savings_goals.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    amount = db.Column(db.Float, nullable=False)
    contributed_on = db.Column(db.Date, nullable=False, default=date.today)
    note = db.Column(db.String(160), default="")


class Scheme(db.Model):
    """Central and state government welfare, savings, insurance, and pension schemes."""

    __tablename__ = "schemes"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), unique=True, nullable=False)
    category = db.Column(db.String(40), nullable=False, index=True)
    description = db.Column(db.Text, nullable=False)
    min_age = db.Column(db.Integer, nullable=True)
    max_age = db.Column(db.Integer, nullable=True)
    max_annual_income = db.Column(db.Float, nullable=True)
    occupations = db.Column(db.String(200), default="All")  # comma-separated
    gender = db.Column(db.String(20), default="All")
    state = db.Column(db.String(60), default="All", index=True)
    bpl_required = db.Column(db.Boolean, default=False)
    social_categories = db.Column(db.String(100), default="All")
    benefits = db.Column(db.Text, nullable=False)
    how_to_apply = db.Column(db.Text, nullable=False)
    official_url = db.Column(db.String(255), nullable=False)
