"""
Scenario planner routes: explainable allocations, what-if simulation,
fairness weighting and strategy comparison. Rule-based, no AI key needed.
"""

from flask import Blueprint, jsonify, request
from db import fetch_all
from services.planner_service import SCENARIOS, build_plan, compare, scenario_delta

planner_bp = Blueprint("planner", __name__, url_prefix="/api/planner")


def _load():
    incidents = fetch_all("SELECT * FROM incidents ORDER BY priority_score DESC, id ASC")
    resources = fetch_all("SELECT * FROM resources ORDER BY id ASC")
    return incidents, resources


def _args():
    strategy = (request.args.get("strategy") or "balanced").lower()
    if strategy not in ("balanced", "sickest", "coverage", "equal", "optimised"):
        strategy = "balanced"
    try:
        fairness = int(request.args.get("fairness", 50))
    except (TypeError, ValueError):
        fairness = 50
    fairness = max(0, min(100, fairness))
    scenario = (request.args.get("scenario") or "none").lower()
    if scenario not in SCENARIOS:
        scenario = "none"
    return strategy, fairness, scenario


@planner_bp.get("/scenarios")
def list_scenarios():
    return jsonify([{"key": k, **v} for k, v in SCENARIOS.items()])


@planner_bp.get("/plan")
def get_plan():
    strategy, fairness, scenario = _args()
    incidents, resources = _load()
    plan = build_plan(incidents, resources, strategy=strategy, fairness=fairness, scenario=scenario)
    if scenario != "none":
        baseline = build_plan(incidents, resources, strategy=strategy, fairness=fairness, scenario="none")
        plan["baseline"] = baseline["metrics"]
        plan["delta"] = scenario_delta(baseline, plan)
    return jsonify(plan)


@planner_bp.get("/compare")
def get_compare():
    _, fairness, scenario = _args()
    incidents, resources = _load()
    result = compare(incidents, resources, scenario=scenario, fairness=fairness)
    return jsonify(
        {
            "scenario": scenario,
            "scenario_label": SCENARIOS[scenario]["label"],
            "columns": [
                {"key": k, "label": {"equal": "Equal split", "sickest": "Sickest first", "optimised": "Optimised"}[k],
                 "metrics": v["metrics"], "allocations": v["allocations"]}
                for k, v in result.items()
            ],
        }
    )
