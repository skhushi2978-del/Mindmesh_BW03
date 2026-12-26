"""
Authority Approval Gate routes for AI-suggested action plans.
No resource is deducted until an officer calls /approve.
"""

from flask import Blueprint, jsonify, request
from db import fetch_one, execute, log_activity, now_str

actions_bp = Blueprint("actions", __name__, url_prefix="/api/actions")


@actions_bp.post("/<int:action_id>/approve")
def approve_action(action_id):
    data = request.get_json(silent=True) or {}
    approved_by = str(data.get("approved_by", "Control Room Officer")).strip() or "Control Room Officer"

    step = fetch_one("SELECT * FROM action_plans WHERE id = %s", (action_id,))
    if not step:
        return jsonify({"error": "Action step not found."}), 404
    if step["status"] != "Pending":
        return jsonify({"error": f"Action step is already {step['status']}."}), 400

    inc = fetch_one("SELECT id, title, area FROM incidents WHERE id = %s", (step["incident_id"],))
    ts = now_str()

    rid = step.get("recommended_resource_id")
    qty = int(step.get("recommended_quantity") or 0)
    if rid and qty > 0:
        res = fetch_one("SELECT * FROM resources WHERE id = %s", (rid,))
        if not res:
            return jsonify({"error": "Recommended resource no longer exists."}), 404
        if int(res["available_quantity"]) < qty:
            return jsonify(
                {
                    "error": f"Insufficient stock for {res['name']}: need {qty}, only {res['available_quantity']} {res['unit']} available."
                }
            ), 400

        new_avail = int(res["available_quantity"]) - qty
        execute(
            "UPDATE resources SET available_quantity = %s, updated_at = %s WHERE id = %s",
            (new_avail, ts, rid),
        )
        execute(
            """
            INSERT INTO allocations
              (incident_id, resource_id, action_plan_id, quantity_allocated, allocated_by, notes, allocated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                step["incident_id"],
                rid,
                action_id,
                qty,
                approved_by,
                f"Approved AI step: {step['action_title']}"[:240],
                ts,
            ),
        )
        if new_avail <= int(res["low_stock_threshold"]):
            log_activity(None, "resource", f"LOW STOCK WARNING: {res['name']} dropped to {new_avail} {res['unit']}.")

    execute(
        "UPDATE action_plans SET status = 'Approved', approved_by = %s, approved_at = %s WHERE id = %s",
        (approved_by, ts, action_id),
    )
    log_activity(
        step["incident_id"],
        "approval",
        f"Approved '{step['action_title']}' for {inc['area'] if inc else 'incident'}.",
    )
    return jsonify({"id": action_id, "status": "Approved", "approved_by": approved_by})


@actions_bp.post("/<int:action_id>/reject")
def reject_action(action_id):
    data = request.get_json(silent=True) or {}
    rejected_by = str(data.get("rejected_by", "Control Room Officer")).strip() or "Control Room Officer"

    step = fetch_one("SELECT * FROM action_plans WHERE id = %s", (action_id,))
    if not step:
        return jsonify({"error": "Action step not found."}), 404
    if step["status"] != "Pending":
        return jsonify({"error": f"Action step is already {step['status']}."}), 400

    execute(
        "UPDATE action_plans SET status = 'Rejected', approved_by = %s, approved_at = %s WHERE id = %s",
        (rejected_by, now_str(), action_id),
    )
    log_activity(step["incident_id"], "info", f"Rejected AI step '{step['action_title']}'.")
    return jsonify({"id": action_id, "status": "Rejected"})
