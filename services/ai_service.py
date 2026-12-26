"""
AI Analysis Service (Gemini API with automatic rule-based fallback).

Security rule: GEMINI_API_KEY is loaded only on the backend via config.py.
Reliability rule: If the API key is missing, invalid, or the network call fails,
we automatically return structured output from the rule-based fallback engine
so the crisis command center ALWAYS works during demos.
"""

import json
import re
from config import Config
from services.priority_service import detect_risk


def get_ai_mode():
    if not Config.GEMINI_API_KEY:
        return "fallback"
    try:
        import google.generativeai  # noqa: F401
        return "gemini"
    except ImportError:
        return "fallback"


def _pick_resource(resources, category):
    for r in resources:
        if r.get("category", "").lower() == category.lower():
            return r
    return resources[0] if resources else None


def _build_fallback_analysis(incident, resources):
    """Deterministic, student-explainable crisis intelligence generator."""
    inc_type = incident["incident_type"]
    area = incident["area"]
    ppl = int(incident.get("people_affected", 0))
    severity, reason = detect_risk(inc_type, ppl, incident.get("description", ""))

    low_items = [
        r["name"]
        for r in resources
        if int(r["available_quantity"]) <= int(r["low_stock_threshold"])
    ]
    low_note = f" Note low-stock alerts: {', '.join(low_items)}." if low_items else ""

    summary = (
        f"{severity}-severity {inc_type.lower()} in {area} affecting approximately {ppl:,} people. "
        f"Immediate focus should be life-safety stabilization, safe evacuation corridors, and controlled "
        f"relief dispatch based on priority score.{low_note}"
    )

    team_res = _pick_resource(resources, "Rescue Teams")
    water_res = _pick_resource(resources, "Water")
    med_res = _pick_resource(resources, "Medicines")
    food_res = _pick_resource(resources, "Food")
    veh_res = _pick_resource(resources, "Vehicles")

    steps = []
    if inc_type == "Fire":
        steps = [
            {
                "action_title": f"Deploy Rescue & Evacuation Team to {area}",
                "action_detail": "Sweep affected floors, secure exits, and establish a smoke-free perimeter.",
                "recommended_resource_id": team_res["id"] if team_res else None,
                "recommended_quantity": 1,
            },
            {
                "action_title": "Stage Trauma & Burn Medical Kits",
                "action_detail": "Prepare oxygen and first-aid triage desk outside the hazard boundary.",
                "recommended_resource_id": med_res["id"] if med_res else None,
                "recommended_quantity": min(10, max(1, int(med_res["available_quantity"]))) if med_res else 0,
            },
            {
                "action_title": "Assign Emergency Support Vehicle",
                "action_detail": "Keep ambulance/command vehicle clear for hospital transfers.",
                "recommended_resource_id": veh_res["id"] if veh_res else None,
                "recommended_quantity": 1,
            },
        ]
    elif inc_type == "Flood":
        water_qty = min(1200, max(200, ppl * 2))
        food_qty = min(300, max(50, ppl // 3))
        steps = [
            {
                "action_title": f"Deploy Rescue Team for {area} Evacuation",
                "action_detail": "Prioritize elderly, children, and stranded ground-floor residents.",
                "recommended_resource_id": team_res["id"] if team_res else None,
                "recommended_quantity": 2 if severity == "High" else 1,
            },
            {
                "action_title": "Dispatch Clean Drinking Water",
                "action_detail": f"Set up safe hydration distribution point at nearest municipal shelter in {area}.",
                "recommended_resource_id": water_res["id"] if water_res else None,
                "recommended_quantity": water_qty,
            },
            {
                "action_title": "Distribute Emergency Food Packs",
                "action_detail": "Issue dry ration packs to displaced families awaiting drainage clearance.",
                "recommended_resource_id": food_res["id"] if food_res else None,
                "recommended_quantity": food_qty,
            },
        ]
    else:
        steps = [
            {
                "action_title": f"Deploy Field Assessment & Rescue Team ({area})",
                "action_detail": f"Inspect {inc_type.lower()} hazard zone, cordon unsafe structures, and assist evacuation.",
                "recommended_resource_id": team_res["id"] if team_res else None,
                "recommended_quantity": 1,
            },
            {
                "action_title": "Position Medical & First-Aid Kits",
                "action_detail": "Provide on-site triage support while clearing secondary hazards.",
                "recommended_resource_id": med_res["id"] if med_res else None,
                "recommended_quantity": min(8, max(1, int(med_res["available_quantity"]))) if med_res else 0,
            },
            {
                "action_title": "Stage Food & Water Support",
                "action_detail": "Support residents moved temporarily to community relief halls.",
                "recommended_resource_id": food_res["id"] if food_res else None,
                "recommended_quantity": min(120, max(30, ppl // 2)),
            },
        ]

    return {
        "severity": severity,
        "risk_reason": reason,
        "summary": summary,
        "steps": steps,
        "ai_source": "fallback",
    }


def _extract_json_block(text):
    """Safely pulls a JSON object out of a Gemini text response."""
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    return json.loads(cleaned)


def analyze_incident(incident, resources):
    """
    Calls Gemini API if configured; falls back seamlessly to rule-based engine
    whenever the key is missing or any error occurs.
    """
    if get_ai_mode() != "gemini":
        return _build_fallback_analysis(incident, resources)

    try:
        import google.generativeai as genai

        genai.configure(api_key=Config.GEMINI_API_KEY)
        model = genai.GenerativeModel(Config.GEMINI_MODEL)

        res_catalog = [
            {
                "id": r["id"],
                "name": r["name"],
                "category": r["category"],
                "unit": r["unit"],
                "available": r["available_quantity"],
            }
            for r in resources
        ]

        prompt = f"""
You are a disaster response analyst for a municipal crisis command center in Mumbai.
Analyze this incident and respond with ONLY valid JSON (no markdown commentary).

Incident:
- Title: {incident['title']}
- Type: {incident['incident_type']}
- Area: {incident['area']}
- People Affected: {incident['people_affected']}
- Description: {incident['description']}

Available Relief Resources:
{json.dumps(res_catalog)}

Required JSON format:
{{
  "severity": "High" | "Medium" | "Low",
  "risk_reason": "short 1-sentence reason",
  "summary": "2-3 sentence operational summary for authorities",
  "steps": [
    {{
      "action_title": "concise step title",
      "action_detail": "clear 1-sentence instruction",
      "recommended_resource_id": <int id from resources list or null>,
      "recommended_quantity": <reasonable positive integer <= available>
    }}
  ]
}}
Provide 3 prioritized steps.
"""
        response = model.generate_content(prompt)
        parsed = _extract_json_block(response.text or "")

        valid_res_ids = {r["id"] for r in resources}
        severity = parsed.get("severity", "Medium")
        if severity not in ("High", "Medium", "Low"):
            severity = "Medium"

        clean_steps = []
        for s in (parsed.get("steps") or [])[:4]:
            rid = s.get("recommended_resource_id")
            if rid not in valid_res_ids:
                rid = None
            qty = max(0, int(s.get("recommended_quantity") or 0)) if rid else 0
            clean_steps.append(
                {
                    "action_title": str(s.get("action_title", "Response Step"))[:140],
                    "action_detail": str(s.get("action_detail", ""))[:400],
                    "recommended_resource_id": rid,
                    "recommended_quantity": qty,
                }
            )

        if not clean_steps:
            return _build_fallback_analysis(incident, resources)

        return {
            "severity": severity,
            "risk_reason": str(parsed.get("risk_reason", "Assessed by Gemini AI."))[:240],
            "summary": str(parsed.get("summary", ""))[:1000],
            "steps": clean_steps,
            "ai_source": "gemini",
        }
    except Exception:
        # Never crash the demo if Gemini fails, times out, or hits quota
        return _build_fallback_analysis(incident, resources)
