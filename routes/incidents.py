"""
Incident, Dashboard, Priority Ranking, AI Analysis, and Timeline REST routes.
"""

from flask import Blueprint, jsonify, request
from db import fetch_all, fetch_one, execute, log_activity, now_str
from services.priority_service import detect_risk, calculate_priority_score, enrich_resource
from services.ai_service import analyze_incident

incidents_bp = Blueprint("incidents", __name__, url_prefix="/api")

VALID_TYPES = {"Flood", "Fire", "Earthquake", "Landslide", "Cyclone", "Gas Leak", "Other"}
VALID_STATUSES = {"Active", "Contained", "Resolved"}


def _attach_incident_extras(incident, resources):
    """Enriches an incident dict with score_breakdown and its action plans."""
    _, breakdown = calculate_priority_score(
        incident.get("severity", "Low"),
        incident.get("people_affected", 0),
        resources,
    )
    incident["score_breakdown"] = breakdown
    incident["is_demo"] = bool(incident.get("is_demo", 1))
    plans = fetch_all(
        """
        SELECT a.*, r.name AS recommended_resource_name, r.unit AS recommended_resource_unit
        FROM action_plans a
        LEFT JOIN resources r ON r.id = a.recommended_resource_id
        WHERE a.incident_id = %s
        ORDER BY a.step_order ASC, a.id ASC
        """,
        (incident["id"],),
    )
    incident["action_plans"] = plans
    return incident


@incidents_bp.get("/dashboard")
def get_dashboard():
    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    incidents = fetch_all("SELECT * FROM incidents ORDER BY priority_score DESC, id DESC")
    active = [i for i in incidents if i["status"] != "Resolved"]
    pending = fetch_one("SELECT COUNT(*) AS cnt FROM action_plans WHERE status = 'Pending'")
    return jsonify(
        {
            "active_incidents": len(active),
            "total_incidents": len(incidents),
            "high_risk_count": sum(1 for i in active if i["severity"] == "High"),
            "people_affected": sum(int(i["people_affected"]) for i in active),
            "low_stock_count": sum(1 for r in resources if r["is_low_stock"]),
            "pending_approvals": int(pending["cnt"]) if pending else 0,
        }
    )


@incidents_bp.get("/incidents")
def list_incidents():
    severity = request.args.get("severity", "All")
    status = request.args.get("status")
    clauses = []
    params = []
    if severity and severity != "All":
        clauses.append("severity = %s")
        params.append(severity)
    if status:
        clauses.append("status = %s")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = fetch_all(
        f"SELECT * FROM incidents {where_sql} ORDER BY priority_score DESC, created_at DESC",
        tuple(params),
    )
    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    return jsonify([_attach_incident_extras(r, resources) for r in rows])


@incidents_bp.get("/incidents/<int:incident_id>")
def get_incident(incident_id):
    row = fetch_one("SELECT * FROM incidents WHERE id = %s", (incident_id,))
    if not row:
        return jsonify({"error": "Incident not found."}), 404
    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    return jsonify(_attach_incident_extras(row, resources))


@incidents_bp.post("/incidents")
def create_incident():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    inc_type = str(data.get("incident_type", "Flood")).strip()
    area = str(data.get("area", "")).strip()
    description = str(data.get("description", "")).strip()

    if len(title) < 3:
        return jsonify({"error": "Title must be at least 3 characters."}), 400
    if len(area) < 2:
        return jsonify({"error": "Area is required."}), 400
    if len(description) < 10:
        return jsonify({"error": "Description must be at least 10 characters."}), 400
    if inc_type not in VALID_TYPES:
        inc_type = "Other"

    try:
        people_affected = int(data.get("people_affected", 0))
        latitude = float(data.get("latitude"))
        longitude = float(data.get("longitude"))
    except (TypeError, ValueError):
        return jsonify({"error": "People affected and coordinates must be valid numbers."}), 400

    if people_affected < 0 or people_affected > 1_000_000:
        return jsonify({"error": "People affected must be between 0 and 1,000,000."}), 400
    if not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
        return jsonify({"error": "Invalid latitude or longitude range."}), 400

    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    severity, reason = detect_risk(inc_type, people_affected, description)
    score, _ = calculate_priority_score(severity, people_affected, resources)
    initial_summary = (
        f"{severity}-risk {inc_type.lower()} logged in {area} affecting ~{people_affected:,} people. "
        f"Click 'Run AI Analysis' for a full summary and step-by-step response plan."
    )
    ts = now_str()

    new_id = execute(
        """
        INSERT INTO incidents
          (title, incident_type, area, description, people_affected, latitude, longitude,
           severity, risk_reason, status, priority_score, ai_summary, ai_source, is_demo, created_at, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'Active', %s, %s, 'fallback', 0, %s, %s)
        """,
        (title, inc_type, area, description, people_affected, latitude, longitude, severity, reason, score, initial_summary, ts, ts),
    )

    log_activity(new_id, "incident", f"New {severity}-risk {inc_type} logged in {area} ({people_affected:,} affected).")
    created = fetch_one("SELECT * FROM incidents WHERE id = %s", (new_id,))
    return jsonify(_attach_incident_extras(created, resources)), 201


@incidents_bp.patch("/incidents/<int:incident_id>/status")
def update_incident_status(incident_id):
    data = request.get_json(silent=True) or {}
    new_status = str(data.get("status", "")).strip()
    if new_status not in VALID_STATUSES:
        return jsonify({"error": "Status must be Active, Contained, or Resolved."}), 400

    existing = fetch_one("SELECT id, title FROM incidents WHERE id = %s", (incident_id,))
    if not existing:
        return jsonify({"error": "Incident not found."}), 404

    execute(
        "UPDATE incidents SET status = %s, updated_at = %s WHERE id = %s",
        (new_status, now_str(), incident_id),
    )
    log_activity(incident_id, "info", f"Status updated to {new_status} for {existing['title']}.")
    return jsonify({"id": incident_id, "status": new_status})


@incidents_bp.delete("/incidents/<int:incident_id>")
def delete_incident(incident_id):
    existing = fetch_one("SELECT id, title FROM incidents WHERE id = %s", (incident_id,))
    if not existing:
        return jsonify({"error": "Incident not found."}), 404
    execute("DELETE FROM incidents WHERE id = %s", (incident_id,))
    log_activity(None, "info", f"Removed incident: {existing['title']}.")
    return jsonify({"deleted": incident_id})


@incidents_bp.post("/incidents/<int:incident_id>/analyze")
def run_ai_analysis(incident_id):
    incident = fetch_one("SELECT * FROM incidents WHERE id = %s", (incident_id,))
    if not incident:
        return jsonify({"error": "Incident not found."}), 404

    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    result = analyze_incident(incident, resources)
    score, _ = calculate_priority_score(result["severity"], incident["people_affected"], resources)
    ts = now_str()

    execute(
        """
        UPDATE incidents
        SET severity = %s, risk_reason = %s, priority_score = %s,
            ai_summary = %s, ai_source = %s, updated_at = %s
        WHERE id = %s
        """,
        (
            result["severity"],
            result["risk_reason"],
            score,
            result["summary"],
            result["ai_source"],
            ts,
            incident_id,
        ),
    )

    # Replace only unapproved Pending steps so historical approvals stay intact
    execute("DELETE FROM action_plans WHERE incident_id = %s AND status = 'Pending'", (incident_id,))
    existing_max = fetch_one(
        "SELECT COALESCE(MAX(step_order), 0) AS mx FROM action_plans WHERE incident_id = %s",
        (incident_id,),
    )
    start_order = int(existing_max["mx"]) if existing_max else 0

    for idx, step in enumerate(result["steps"], start=1):
        execute(
            """
            INSERT INTO action_plans
              (incident_id, step_order, action_title, action_detail,
               recommended_resource_id, recommended_quantity, status, created_at)
            VALUES (%s, %s, %s, %s, %s, %s, 'Pending', %s)
            """,
            (
                incident_id,
                start_order + idx,
                step["action_title"],
                step["action_detail"],
                step.get("recommended_resource_id"),
                step.get("recommended_quantity", 0),
                ts,
            ),
        )

    src_label = "Gemini AI" if result["ai_source"] == "gemini" else "Rule-Based Fallback"
    log_activity(incident_id, "ai", f"{src_label} analysis generated for {incident['title']} ({result['severity']} risk).")

    updated = fetch_one("SELECT * FROM incidents WHERE id = %s", (incident_id,))
    return jsonify(_attach_incident_extras(updated, resources))


@incidents_bp.get("/priorities")
def list_priorities():
    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    rows = fetch_all("SELECT * FROM incidents WHERE status != 'Resolved' ORDER BY priority_score DESC, id ASC")
    ranked = []
    for row in rows:
        score, breakdown = calculate_priority_score(row["severity"], row["people_affected"], resources)
        row["priority_score"] = score
        row["score_breakdown"] = breakdown
        ranked.append(row)
    ranked.sort(key=lambda x: x["priority_score"], reverse=True)
    return jsonify(ranked)


@incidents_bp.get("/timeline")
def list_timeline():
    rows = fetch_all("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 30")
    return jsonify(rows)
