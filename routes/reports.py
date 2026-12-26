"""
Crisis Report Preview (JSON) and Downloadable PDF routes.
"""

from datetime import datetime
from flask import Blueprint, jsonify, send_file
from db import fetch_all, get_db_mode
from services.priority_service import enrich_resource
from services.ai_service import get_ai_mode
from services.report_service import build_crisis_pdf

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


def _load_report_data():
    incidents = fetch_all("SELECT * FROM incidents ORDER BY priority_score DESC, id DESC")
    resources = [enrich_resource(r) for r in fetch_all("SELECT * FROM resources ORDER BY id ASC")]
    allocations = fetch_all(
        """
        SELECT a.*, i.title AS incident_title, r.name AS resource_name, r.unit
        FROM allocations a
        LEFT JOIN incidents i ON i.id = a.incident_id
        LEFT JOIN resources r ON r.id = a.resource_id
        ORDER BY a.id DESC
        """
    )
    return incidents, resources, allocations


@reports_bp.get("/preview")
def report_preview():
    incidents, resources, allocations = _load_report_data()
    return jsonify(
        {
            "generated_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "db_mode": get_db_mode(),
            "ai_mode": get_ai_mode(),
            "is_demo_data": True,
            "incidents": incidents,
            "resources": resources,
            "allocations": allocations,
        }
    )


@reports_bp.get("/crisis-pdf")
def download_crisis_pdf():
    incidents, resources, allocations = _load_report_data()
    pdf_buf = build_crisis_pdf(
        incidents,
        resources,
        allocations,
        db_mode=get_db_mode(),
        ai_mode=get_ai_mode(),
    )
    filename = f"crisis-report-{datetime.now().strftime('%Y%m%d-%H%M')}.pdf"
    return send_file(
        pdf_buf,
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
    )
