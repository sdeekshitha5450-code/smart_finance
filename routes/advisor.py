from datetime import date
from flask import Blueprint, jsonify, render_template, request
from flask_login import current_user, login_required

from models import Transaction
from routes.budget import compute_emergency_summary
from utils import get_advisor_reply

advisor_bp = Blueprint("advisor", __name__)


@advisor_bp.route("/advisor")
@login_required
def advisor_home():
    return render_template("advisor.html")


@advisor_bp.route("/advisor/ask", methods=["POST"])
@login_required
def ask_advisor():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    if not message:
        return jsonify({"reply": "Please type a question about budgeting, savings, insurance, schemes, or taxes."}), 400

    today = date.today()
    month_start = date(today.year, today.month, 1)
    txs = Transaction.query.filter(
        Transaction.user_id == current_user.id,
        Transaction.tx_date >= month_start,
    ).all()
    monthly_income = sum(t.amount for t in txs if t.tx_type == "income") or (current_user.monthly_income or 0.0)
    monthly_expenses = sum(t.amount for t in txs if t.tx_type == "expense")
    emergency = compute_emergency_summary(current_user.id)

    user_context = {
        "name": current_user.name,
        "age": current_user.age,
        "state": current_user.state,
        "occupation": current_user.occupation,
        "monthly_income": monthly_income,
        "monthly_expenses": monthly_expenses,
        "emergency_months": emergency["months_covered"],
    }
    reply = get_advisor_reply(message, user_context)
    return jsonify({"reply": reply})
