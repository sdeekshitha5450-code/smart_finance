from flask import Blueprint, render_template
from flask_login import login_required

planner_bp = Blueprint("planner", __name__)


@planner_bp.route("/planners")
@login_required
def planners():
    return render_template("planner.html")
