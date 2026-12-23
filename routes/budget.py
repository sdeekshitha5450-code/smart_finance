import csv
import io
from datetime import date, datetime, timedelta
from flask import Blueprint, Response, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required

from models import Budget, Category, SavingsGoal, Scheme, Transaction, db
from utils import evaluate_scheme_eligibility, generate_dashboard_tips

budget_bp = Blueprint("budget", __name__)


def _month_bounds(month_key: str) -> tuple[date, date]:
    year, month = map(int, month_key.split("-"))
    start = date(year, month, 1)
    if month == 12:
        end = date(year + 1, 1, 1) - timedelta(days=1)
    else:
        end = date(year, month + 1, 1) - timedelta(days=1)
    return start, end


def _last_n_months(n: int = 6) -> list[str]:
    today = date.today()
    keys = []
    y, m = today.year, today.month
    for _ in range(n):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    return list(reversed(keys))


def compute_emergency_summary(user_id: int) -> dict:
    """Compute average monthly expenses (last 6 months) and emergency coverage."""
    month_keys = _last_n_months(6)
    monthly_totals = []
    for key in month_keys:
        start, end = _month_bounds(key)
        txs = Transaction.query.filter(
            Transaction.user_id == user_id,
            Transaction.tx_type == "expense",
            Transaction.tx_date >= start,
            Transaction.tx_date <= end,
        ).all()
        if txs:
            monthly_totals.append(sum(t.amount for t in txs))

    avg_monthly_expense = (
        sum(monthly_totals) / len(monthly_totals) if monthly_totals else 0.0
    )
    target_emergency = avg_monthly_expense * 6.0

    goals = SavingsGoal.query.filter_by(user_id=user_id).all()
    emergency_saved = sum(
        g.current_amount for g in goals if "emergency" in g.name.lower()
    )
    months_covered = (
        (emergency_saved / avg_monthly_expense) if avg_monthly_expense > 0 else 0.0
    )

    return {
        "avg_monthly_expense": avg_monthly_expense,
        "target_emergency": target_emergency,
        "emergency_saved": emergency_saved,
        "months_covered": months_covered,
    }


@budget_bp.route("/")
@login_required
def dashboard():
    today = date.today()
    month_key = today.strftime("%Y-%m")
    start, end = _month_bounds(month_key)

    txs = Transaction.query.filter(
        Transaction.user_id == current_user.id,
        Transaction.tx_date >= start,
        Transaction.tx_date <= end,
    ).all()

    total_income = sum(t.amount for t in txs if t.tx_type == "income")
    total_expenses = sum(t.amount for t in txs if t.tx_type == "expense")
    net_savings = total_income - total_expenses
    savings_rate = (net_savings / total_income * 100) if total_income > 0 else 0.0

    cat_spend: dict[str, float] = {}
    for t in txs:
        if t.tx_type == "expense":
            cname = t.category.name if t.category else "Other"
            cat_spend[cname] = cat_spend.get(cname, 0.0) + t.amount

    trend_labels = _last_n_months(6)
    trend_income = []
    trend_expense = []
    for key in trend_labels:
        s, e = _month_bounds(key)
        m_txs = Transaction.query.filter(
            Transaction.user_id == current_user.id,
            Transaction.tx_date >= s,
            Transaction.tx_date <= e,
        ).all()
        trend_income.append(round(sum(t.amount for t in m_txs if t.tx_type == "income"), 2))
        trend_expense.append(round(sum(t.amount for t in m_txs if t.tx_type == "expense"), 2))

    goals = (
        SavingsGoal.query.filter_by(user_id=current_user.id)
        .order_by(SavingsGoal.target_date.asc())
        .limit(3)
        .all()
    )
    emergency = compute_emergency_summary(current_user.id)

    all_schemes = Scheme.query.all()
    eligible_schemes = [
        s for s in all_schemes if evaluate_scheme_eligibility(current_user, s)["status"] == "Eligible"
    ]
    top_schemes = eligible_schemes[:3]

    tips = generate_dashboard_tips(
        monthly_income=total_income or (current_user.monthly_income or 0.0),
        monthly_expenses=total_expenses,
        category_spend=cat_spend,
        emergency_months=emergency["months_covered"],
        eligible_schemes=eligible_schemes,
    )

    return render_template(
        "dashboard.html",
        month_key=month_key,
        total_income=total_income,
        total_expenses=total_expenses,
        net_savings=net_savings,
        savings_rate=savings_rate,
        cat_labels=list(cat_spend.keys()),
        cat_values=list(cat_spend.values()),
        trend_labels=trend_labels,
        trend_income=trend_income,
        trend_expense=trend_expense,
        goals=goals,
        emergency=emergency,
        top_schemes=top_schemes,
        tips=tips,
    )


@budget_bp.route("/budget")
@login_required
def budget_home():
    today = date.today()
    month_key = request.args.get("month", today.strftime("%Y-%m"))
    try:
        start, end = _month_bounds(month_key)
    except ValueError:
        month_key = today.strftime("%Y-%m")
        start, end = _month_bounds(month_key)

    categories = (
        Category.query.filter_by(user_id=current_user.id)
        .order_by(Category.kind, Category.name)
        .all()
    )
    expense_categories = [c for c in categories if c.kind == "expense"]
    income_categories = [c for c in categories if c.kind == "income"]

    transactions = (
        Transaction.query.filter(
            Transaction.user_id == current_user.id,
            Transaction.tx_date >= start,
            Transaction.tx_date <= end,
        )
        .order_by(Transaction.tx_date.desc(), Transaction.id.desc())
        .all()
    )

    total_income = sum(t.amount for t in transactions if t.tx_type == "income")
    total_expenses = sum(t.amount for t in transactions if t.tx_type == "expense")
    net_savings = total_income - total_expenses
    savings_rate = (net_savings / total_income * 100) if total_income > 0 else 0.0

    budgets = Budget.query.filter_by(user_id=current_user.id, month_key=month_key).all()
    budget_map = {b.category_id: b.monthly_limit for b in budgets}
    spent_map: dict[int, float] = {}
    for t in transactions:
        if t.tx_type == "expense":
            spent_map[t.category_id] = spent_map.get(t.category_id, 0.0) + t.amount

    budget_rows = []
    for cat in expense_categories:
        limit = budget_map.get(cat.id, 0.0)
        spent = spent_map.get(cat.id, 0.0)
        pct = (spent / limit * 100) if limit > 0 else 0.0
        status = "normal"
        if limit > 0 and pct >= 100:
            status = "danger"
        elif limit > 0 and pct >= 80:
            status = "warning"
        budget_rows.append(
            {
                "category": cat,
                "limit": limit,
                "spent": spent,
                "pct": min(pct, 100),
                "raw_pct": pct,
                "status": status,
            }
        )

    return render_template(
        "budget.html",
        month_key=month_key,
        transactions=transactions,
        expense_categories=expense_categories,
        income_categories=income_categories,
        all_categories=categories,
        budget_rows=budget_rows,
        total_income=total_income,
        total_expenses=total_expenses,
        net_savings=net_savings,
        savings_rate=savings_rate,
        today_str=today.isoformat(),
    )


@budget_bp.route("/budget/transaction/add", methods=["POST"])
@login_required
def add_transaction():
    tx_type = request.form.get("tx_type", "expense")
    if tx_type not in ("income", "expense"):
        tx_type = "expense"

    try:
        amount = float(request.form.get("amount", 0))
        category_id = int(request.form.get("category_id", 0))
        tx_date = datetime.strptime(
            request.form.get("tx_date", date.today().isoformat()), "%Y-%m-%d"
        ).date()
    except (ValueError, TypeError):
        flash("Please enter a valid amount, category, and date.", "danger")
        return redirect(url_for("budget.budget_home"))

    if amount <= 0:
        flash("Transaction amount must be greater than zero.", "danger")
        return redirect(url_for("budget.budget_home"))

    cat = Category.query.filter_by(id=category_id, user_id=current_user.id).first()
    if not cat:
        flash("Invalid category selected.", "danger")
        return redirect(url_for("budget.budget_home"))

    tx = Transaction(
        user_id=current_user.id,
        category_id=cat.id,
        tx_type=tx_type,
        amount=amount,
        tx_date=tx_date,
        note=request.form.get("note", "").strip()[:200],
        payment_mode=request.form.get("payment_mode", "UPI")[:30],
    )
    db.session.add(tx)
    db.session.commit()
    flash("Transaction saved.", "success")
    return redirect(url_for("budget.budget_home", month=tx_date.strftime("%Y-%m")))


@budget_bp.route("/budget/transaction/<int:tx_id>/edit", methods=["POST"])
@login_required
def edit_transaction(tx_id: int):
    tx = Transaction.query.filter_by(id=tx_id, user_id=current_user.id).first_or_404()
    try:
        amount = float(request.form.get("amount", tx.amount))
        category_id = int(request.form.get("category_id", tx.category_id))
        tx_date = datetime.strptime(
            request.form.get("tx_date", tx.tx_date.isoformat()), "%Y-%m-%d"
        ).date()
    except (ValueError, TypeError):
        flash("Invalid edit values.", "danger")
        return redirect(url_for("budget.budget_home"))

    if amount <= 0:
        flash("Amount must be greater than zero.", "danger")
        return redirect(url_for("budget.budget_home"))

    cat = Category.query.filter_by(id=category_id, user_id=current_user.id).first()
    if not cat:
        flash("Invalid category.", "danger")
        return redirect(url_for("budget.budget_home"))

    tx.amount = amount
    tx.category_id = cat.id
    tx.tx_date = tx_date
    tx.tx_type = request.form.get("tx_type", tx.tx_type)
    tx.note = request.form.get("note", "").strip()[:200]
    tx.payment_mode = request.form.get("payment_mode", tx.payment_mode)[:30]
    db.session.commit()
    flash("Transaction updated.", "success")
    return redirect(url_for("budget.budget_home", month=tx_date.strftime("%Y-%m")))


@budget_bp.route("/budget/transaction/<int:tx_id>/delete", methods=["POST"])
@login_required
def delete_transaction(tx_id: int):
    tx = Transaction.query.filter_by(id=tx_id, user_id=current_user.id).first_or_404()
    month_key = tx.tx_date.strftime("%Y-%m")
    db.session.delete(tx)
    db.session.commit()
    flash("Transaction deleted.", "info")
    return redirect(url_for("budget.budget_home", month=month_key))


@budget_bp.route("/budget/category/add", methods=["POST"])
@login_required
def add_category():
    name = request.form.get("name", "").strip()[:60]
    kind = request.form.get("kind", "expense")
    if not name or kind not in ("expense", "income"):
        flash("Please enter a valid category name.", "danger")
        return redirect(url_for("budget.budget_home"))

    existing = Category.query.filter_by(user_id=current_user.id, name=name, kind=kind).first()
    if existing:
        flash("That category already exists.", "warning")
        return redirect(url_for("budget.budget_home"))

    db.session.add(Category(user_id=current_user.id, name=name, kind=kind, is_default=False))
    db.session.commit()
    flash(f"Added custom category '{name}'.", "success")
    return redirect(url_for("budget.budget_home"))


@budget_bp.route("/budget/limit", methods=["POST"])
@login_required
def set_budget():
    month_key = request.form.get("month_key", date.today().strftime("%Y-%m"))
    try:
        category_id = int(request.form.get("category_id", 0))
        limit = float(request.form.get("monthly_limit", 0))
    except (ValueError, TypeError):
        flash("Please enter a valid budget amount.", "danger")
        return redirect(url_for("budget.budget_home", month=month_key))

    cat = Category.query.filter_by(id=category_id, user_id=current_user.id).first()
    if not cat or limit < 0:
        flash("Invalid category or budget limit.", "danger")
        return redirect(url_for("budget.budget_home", month=month_key))

    budget = Budget.query.filter_by(
        user_id=current_user.id, category_id=cat.id, month_key=month_key
    ).first()
    if budget:
        budget.monthly_limit = limit
    else:
        db.session.add(
            Budget(
                user_id=current_user.id,
                category_id=cat.id,
                month_key=month_key,
                monthly_limit=limit,
            )
        )
    db.session.commit()
    flash(f"Monthly budget updated for {cat.name}.", "success")
    return redirect(url_for("budget.budget_home", month=month_key))


@budget_bp.route("/budget/export.csv")
@login_required
def export_csv():
    transactions = (
        Transaction.query.filter_by(user_id=current_user.id)
        .order_by(Transaction.tx_date.desc())
        .all()
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Type", "Category", "Amount (INR)", "Payment Mode", "Note"])
    for tx in transactions:
        writer.writerow(
            [
                tx.tx_date.isoformat(),
                tx.tx_type,
                tx.category.name if tx.category else "Other",
                f"{tx.amount:.2f}",
                tx.payment_mode,
                tx.note,
            ]
        )
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=homefinance_transactions.csv"},
    )
