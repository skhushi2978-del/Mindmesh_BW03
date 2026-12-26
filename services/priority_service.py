"""
Simple, explainable rule-based Risk Detection and Priority Scoring service.

Priority Score (0 - 100):
  - Severity Weight   : max 45 pts (High=45, Medium=25, Low=10)
  - People Affected   : max 35 pts (scales linearly up to 1,000+ affected)
  - Resource Shortage : max 20 pts (% of inventory items currently low stock)
"""

URGENT_KEYWORDS = (
    "trapped",
    "collapse",
    "critical",
    "flame",
    "overflow",
    "submerged",
    "casualt",
    "toxic",
    "gas",
    "stranded",
)


def detect_risk(incident_type, people_affected, description=""):
    """Returns (severity, reason) using deterministic disaster rules."""
    ppl = max(0, int(people_affected or 0))
    desc = str(description or "").lower()
    has_urgent = any(kw in desc for kw in URGENT_KEYWORDS)

    if incident_type in ("Fire", "Earthquake", "Gas Leak") and (ppl >= 100 or has_urgent):
        return (
            "High",
            f"{incident_type} incident poses immediate life-safety hazard ({ppl} affected).",
        )
    if ppl >= 500 or (has_urgent and ppl >= 200):
        return (
            "High",
            f"High affected population ({ppl}) combined with severe ground conditions.",
        )
    if ppl >= 150 or incident_type in ("Fire", "Flood", "Cyclone", "Earthquake"):
        return (
            "Medium",
            f"Moderate {incident_type.lower()} risk affecting {ppl} residents; monitor closely.",
        )
    return (
        "Low",
        f"Localized {incident_type.lower()} event impacting {ppl} residents with no entrapment.",
    )


def calculate_priority_score(severity, people_affected, resources):
    """Returns (total_score, breakdown_dict)."""
    sev_map = {"High": 45, "Medium": 25, "Low": 10}
    sev_pts = sev_map.get(severity, 10)

    ppl = max(0, int(people_affected or 0))
    ppl_pts = min(35, round((ppl / 1000) * 35))

    total_res = max(1, len(resources))
    low_res = sum(
        1 for r in resources if int(r.get("available_quantity", 0)) <= int(r.get("low_stock_threshold", 0))
    )
    short_pts = round((low_res / total_res) * 20)

    total = min(100, sev_pts + ppl_pts + short_pts)
    return total, {"severity": sev_pts, "people": ppl_pts, "shortage": short_pts}


def enrich_resource(row):
    """Adds computed is_low_stock boolean flag to a resource dictionary."""
    row["is_low_stock"] = int(row.get("available_quantity", 0)) <= int(row.get("low_stock_threshold", 0))
    return row
