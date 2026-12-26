"""
Automated Smoke Test Suite for AI Crisis Intelligence & Master Strategy.
Runs against an isolated temporary SQLite database so your live demo data is untouched.

Usage:
    python test_app.py
"""

import os
import tempfile

# Force isolated temporary SQLite DB before importing app modules
os.environ["DB_BACKEND"] = "sqlite"
os.environ["ALLOW_SQLITE_FALLBACK"] = "true"

import config  # noqa: E402
import db  # noqa: E402
from app import create_app  # noqa: E402


def run_tests():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_db = os.path.join(tmpdir, "test_crisis.db")
        config.Config.SQLITE_PATH = tmp_db
        db._ACTIVE_MODE = None

        app = create_app()
        client = app.test_client()

        # 1. Home page & health
        res = client.get("/")
        assert res.status_code == 200, f"GET / failed: {res.status_code}"
        assert b"AI Crisis Intelligence" in res.data

        health = client.get("/api/health").get_json()
        assert health["status"] == "ok", f"Bad health payload: {health}"

        # 2. Dashboard KPIs & seeded Mumbai data
        dash = client.get("/api/dashboard").get_json()
        assert dash["active_incidents"] == 5
        assert dash["high_risk_count"] == 3
        assert dash["low_stock_count"] == 2

        incidents = client.get("/api/incidents").get_json()
        assert len(incidents) == 5

        # 3. Severity filter
        high_only = client.get("/api/incidents?severity=High").get_json()
        assert all(i["severity"] == "High" for i in high_only)

        # 4. Input validation errors
        bad = client.post(
            "/api/incidents",
            json={
                "title": "x",
                "area": "",
                "description": "short",
                "people_affected": -5,
                "latitude": 999,
                "longitude": 0,
            },
        )
        assert bad.status_code == 400, f"Expected 400, got {bad.status_code}"

        # 5. Create incident + AI analysis (fallback or Gemini)
        created = client.post(
            "/api/incidents",
            json={
                "title": "Test Waterlogging - Dadar",
                "incident_type": "Flood",
                "area": "Dadar",
                "description": "Heavy rain submerged Dadar TT circle lanes with stranded commuters.",
                "people_affected": 320,
                "latitude": 19.0178,
                "longitude": 72.8478,
            },
        )
        assert created.status_code == 201
        tid = created.get_json()["id"]

        analyzed = client.post(f"/api/incidents/{tid}/analyze")
        assert analyzed.status_code == 200
        analyzed_data = analyzed.get_json()
        assert analyzed_data["ai_source"] in ("gemini", "fallback")
        assert len(analyzed_data["action_plans"]) >= 2

        # 6. Authority approval gate (approve once ok, double-approve blocked)
        step_id = analyzed_data["action_plans"][0]["id"]
        ap1 = client.post(f"/api/actions/{step_id}/approve", json={"approved_by": "Test Officer"})
        assert ap1.status_code == 200
        ap2 = client.post(f"/api/actions/{step_id}/approve", json={"approved_by": "Test Officer"})
        assert ap2.status_code == 400

        # 7. Over-allocation guard
        over = client.post(
            "/api/resources/allocate",
            json={"incident_id": tid, "resource_id": 3, "quantity": 999999},
        )
        assert over.status_code == 400

        # 8. Priority ranking descending
        prios = client.get("/api/priorities").get_json()
        scores = [p["priority_score"] for p in prios]
        assert scores == sorted(scores, reverse=True)

        # 9. Report preview & PDF generation
        assert client.get("/api/reports/preview").status_code == 200
        pdf = client.get("/api/reports/crisis-pdf")
        assert pdf.status_code == 200
        assert pdf.data.startswith(b"%PDF")
        assert len(pdf.data) > 2000

        # 10. Status update & cleanup
        assert client.patch(f"/api/incidents/{tid}/status", json={"status": "Contained"}).status_code == 200
        assert client.delete(f"/api/incidents/{tid}").status_code == 200

        print("ALL 10 SMOKE TESTS PASSED SUCCESSFULLY!")
        print(f"PDF generated size: {len(pdf.data)} bytes | AI mode: {analyzed_data['ai_source']}")


if __name__ == "__main__":
    run_tests()
