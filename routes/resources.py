"""
Resource Management REST routes (inventory CRUD + manual authority allocation).
"""

from flask import Blueprint, jsonify, request
from db import fetch_all, fetch_one, execute, log_activity, now_str
from services.priority_service import enrich_resource
from services.planner_service import critical_patients

resources_bp = Blueprint("resources", __name__, url_prefix="/api/resources")


@resources_bp.get("")
def list_resources():
    rows = fetch_all("SELECT * FROM resources ORDER BY id ASC")
    return jsonify([enrich_resource(r) for r in rows])


@resources_bp.post("")
def add_resource():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    category = str(data.get("category", "")).strip()
    unit = str(data.get("unit", "")).strip()
    location = str(data.get("location", "")).strip()

    if not name or not category or not unit or not location:
        return jsonify({"error": "Name, category, unit, and location are required."}), 400

    try:
        total_qty = int(data.get("total_quantity", 0))
        avail_qty = int(data.get("available_quantity", total_qty))
        threshold = int(data.get("low_stock_threshold", 10))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantities and threshold must be valid integers."}), 400

    if total_qty <= 0 or avail_qty < 0 or avail_qty > total_qty or threshold < 0:
        return jsonify({"error": "Ensure total > 0, 0 <= available <= total, and threshold >= 0."}), 400

    new_id = execute(
        """
        INSERT INTO resources
          (name, category, unit, total_quantity, available_quantity, low_stock_threshold, location, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (name, category, unit, total_qty, avail_qty, threshold, location, now_str()),
    )
    log_activity(None, "resource", f"Added resource: {name} ({avail_qty}/{total_qty} {unit}).")
    row = fetch_one("SELECT * FROM resources WHERE id = %s", (new_id,))
    return jsonify(enrich_resource(row)), 201


@resources_bp.put("/<int:resource_id>")
def update_resource(resource_id):
    existing = fetch_one("SELECT * FROM resources WHERE id = %s", (resource_id,))
    if not existing:
        return jsonify({"error": "Resource not found."}), 404

    data = request.get_json(silent=True) or {}
    location = str(data.get("location", existing["location"])).strip()
    try:
        total_qty = int(data.get("total_quantity", existing["total_quantity"]))
        avail_qty = int(data.get("available_quantity", existing["available_quantity"]))
        threshold = int(data.get("low_stock_threshold", existing["low_stock_threshold"]))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantities and threshold must be valid integers."}), 400

    if total_qty <= 0 or avail_qty < 0 or avail_qty > total_qty or threshold < 0 or not location:
        return jsonify({"error": "Invalid stock values or empty location."}), 400

    execute(
        """
        UPDATE resources
        SET total_quantity = %s, available_quantity = %s, low_stock_threshold = %s,
            location = %s, updated_at = %s
        WHERE id = %s
        """,
        (total_qty, avail_qty, threshold, location, now_str(), resource_id),
    )

    msg = f"Updated {existing['name']}: {avail_qty}/{total_qty} {existing['unit']}."
    if avail_qty <= threshold:
        msg = f"LOW STOCK WARNING: {existing['name']} ({avail_qty} {existing['unit']} <= {threshold})."
    log_activity(None, "resource", msg)

    updated = fetch_one("SELECT * FROM resources WHERE id = %s", (resource_id,))
    return jsonify(enrich_resource(updated))


@resources_bp.post("/allocate")
def allocate_resource():
    data = request.get_json(silent=True) or {}
    try:
        incident_id = int(data.get("incident_id"))
        resource_id = int(data.get("resource_id"))
        qty = int(data.get("quantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Incident, resource, and quantity must be valid integers."}), 400

    allocated_by = str(data.get("allocated_by", "Control Room Officer")).strip() or "Control Room Officer"
    notes = str(data.get("notes", "")).strip() or "Manual authority dispatch"

    if qty <= 0:
        return jsonify({"error": "Quantity to allocate must be greater than 0."}), 400

    inc = fetch_one("SELECT id, title, area FROM incidents WHERE id = %s", (incident_id,))
    if not inc:
        return jsonify({"error": "Target incident not found."}), 404

    res = fetch_one("SELECT * FROM resources WHERE id = %s", (resource_id,))
    if not res:
        return jsonify({"error": "Resource not found."}), 404

    if int(res["available_quantity"]) < qty:
        return jsonify({"error": f"Insufficient stock. Only {res['available_quantity']} {res['unit']} available."}), 400

    new_avail = int(res["available_quantity"]) - qty
    ts = now_str()
    execute(
        "UPDATE resources SET available_quantity = %s, updated_at = %s WHERE id = %s",
        (new_avail, ts, resource_id),
    )
    alloc_id = execute(
        """
        INSERT INTO allocations
          (incident_id, resource_id, action_plan_id, quantity_allocated, allocated_by, notes, allocated_at)
        VALUES (%s, %s, NULL, %s, %s, %s, %s)
        """,
        (incident_id, resource_id, qty, allocated_by, notes[:240], ts),
    )
    log_activity(incident_id, "approval", f"Dispatched {qty:,} {res['unit']} of {res['name']} to {inc['area']}.")
    if new_avail <= int(res["low_stock_threshold"]):
        log_activity(None, "resource", f"LOW STOCK WARNING: {res['name']} dropped to {new_avail} {res['unit']}.")

    return jsonify({"allocation_id": alloc_id, "remaining_quantity": new_avail}), 201


def _allocation_reason(row):
    """Why this dispatch happened, from the incident's own numbers."""
    people = int(row.get("people_affected") or 0)
    crit = critical_patients({"severity": row.get("severity") or "Low", "people_affected": people})
    score = int(row.get("priority_score") or 0)
    rank = row.get("priority_rank")
    rank_txt = f"priority rank #{rank}" if rank else f"priority score {score}"
    return (
        f"{int(row.get('quantity_allocated') or 0):,} {row.get('unit') or 'units'} of "
        f"{row.get('resource_name') or 'resource'} to {row.get('area') or 'zone'}: "
        f"{people:,} people affected, {crit} critical patients, {rank_txt}"
    )


@resources_bp.get("/allocations")
def list_allocations():
    rows = fetch_all(
        """
        SELECT a.*, i.title AS incident_title, i.area, i.severity, i.people_affected, i.priority_score,
               r.name AS resource_name, r.unit
        FROM allocations a
        LEFT JOIN incidents i ON i.id = a.incident_id
        LEFT JOIN resources r ON r.id = a.resource_id
        ORDER BY a.id DESC
        LIMIT 50
        """
    )
    ranked = fetch_all("SELECT id, priority_score FROM incidents ORDER BY priority_score DESC, id ASC")
    ranks = {r["id"]: idx + 1 for idx, r in enumerate(ranked)}
    for row in rows:
        row["priority_rank"] = ranks.get(row.get("incident_id"))
        row["reason"] = _allocation_reason(row)
    return jsonify(rows)
