from datetime import date, datetime
from flask import Blueprint, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required

from models import Contribution, SavingsGoal, db
from routes.budget import compute_emergency_summary

savings_bp = Blueprint("savings", __name__)


def _months_remaining(target_date: date) -> int:
    today = date.today()
    months = (target_date.year - today.year) * 12 + (target_date.month - today.month)
    return max(1, months)


@savings_bp.route("/savings")
@login_required
def savings_home():
    goals = (
        SavingsGoal.query.filter_by(user_id=current_user.id)
        .order_by(SavingsGoal.target_date.asc())
        .all()
    )
    goal_cards = []
    for g in goals:
        pct = (g.current_amount / g.target_amount * 100) if g.target_amount > 0 else 0.0
        remaining = max(0.0, g.target_amount - g.current_amount)
        months_left = _months_remaining(g.target_date)
        required_monthly = remaining / months_left if remaining > 0 else 0.0
        goal_cards.append(
            {
                "goal": g,
                "pct": min(pct, 100.0),
                "raw_pct": pct,
                "remaining": remaining,
                "months_left": months_left,
                "required_monthly": required_monthly,
            }
        )

    emergency = compute_emergency_summary(current_user.id)
    return render_template(
        "savings.html",
        goal_cards=goal_cards,
        emergency=emergency,
        today_str=date.today().isoformat(),
    )


@savings_bp.route("/savings/goal/add", methods=["POST"])
@login_required
def add_goal():
    name = request.form.get("name", "").strip()[:100]
    try:
        target_amount = float(request.form.get("target_amount", 0))
        current_amount = max(0.0, float(request.form.get("current_amount") or 0))
        target_date = datetime.strptime(request.form.get("target_date", ""), "%Y-%m-%d").date()
    except (ValueError, TypeError):
        flash("Please provide a valid goal name, target amount, and target date.", "danger")
        return redirect(url_for("savings.savings_home"))

    if not name or target_amount <= 0:
        flash("Goal name and positive target amount are required.", "danger")
        return redirect(url_for("savings.savings_home"))

    goal = SavingsGoal(
        user_id=current_user.id,
        name=name,
        target_amount=target_amount,
        current_amount=current_amount,
        target_date=target_date,
    )
    db.session.add(goal)
    db.session.flush()
    if current_amount > 0:
        db.session.add(
            Contribution(
                goal_id=goal.id,
                user_id=current_user.id,
                amount=current_amount,
                contributed_on=date.today(),
                note="Initial balance",
            )
        )
    db.session.commit()
    flash(f"Savings goal '{name}' created!", "success")
    return redirect(url_for("savings.savings_home"))


@savings_bp.route("/savings/goal/<int:goal_id>/contribute", methods=["POST"])
@login_required
def add_contribution(goal_id: int):
    goal = SavingsGoal.query.filter_by(id=goal_id, user_id=current_user.id).first_or_404()
    try:
        amount = float(request.form.get("amount", 0))
    except (ValueError, TypeError):
        flash("Enter a valid contribution amount.", "danger")
        return redirect(url_for("savings.savings_home"))

    if amount <= 0:
        flash("Contribution amount must be positive.", "danger")
        return redirect(url_for("savings.savings_home"))

    note = request.form.get("note", "").strip()[:160]
    goal.current_amount += amount
    db.session.add(
        Contribution(
            goal_id=goal.id,
            user_id=current_user.id,
            amount=amount,
            contributed_on=date.today(),
            note=note or "Monthly deposit",
        )
    )
    db.session.commit()
    flash(f"Added contribution to '{goal.name}'.", "success")
    return redirect(url_for("savings.savings_home"))


@savings_bp.route("/savings/goal/<int:goal_id>/delete", methods=["POST"])
@login_required
def delete_goal(goal_id: int):
    goal = SavingsGoal.query.filter_by(id=goal_id, user_id=current_user.id).first_or_404()
    db.session.delete(goal)
    db.session.commit()
    flash("Savings goal deleted.", "info")
    return redirect(url_for("savings.savings_home"))
