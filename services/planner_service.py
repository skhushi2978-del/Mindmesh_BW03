"""
Scenario planner for AI Crisis Intelligence & Master Strategy.

Everything here is rule-based arithmetic over the same incidents/resources
tables the dashboard uses, so it works with SQLite and with no Gemini key.

Three ideas:
  * explain()        -> a plain-language reason for any allocation, built from
                        the incident's own numbers (affected, critical, rank).
  * build_plan()     -> distributes the available stock across active incidents
                        using a weight that a fairness slider controls.
  * compare()        -> the same scenario under three strategies, so the
                        optimised plan can be compared with naive ones.

All numbers are DEMO / SIMULATED, like the rest of the app.
"""

from math import ceil, floor

# Share of affected people treated as critical, by severity (simulated model).
CRITICAL_RATE = {"High": 0.08, "Medium": 0.05, "Low": 0.02}
SEVERITY_WEIGHT = {"High": 1.0, "Medium": 0.6, "Low": 0.3}

# Units of need served by one unit of each resource category.
PEOPLE_PER_FOOD_PACK = 1      # one relief pack feeds one person for a day
PEOPLE_PER_WATER_LITRE = 1 / 3  # three litres per person per day
CRITICAL_PER_MED_KIT = 2        # one kit supports two critical patients
TEAMS_PER_PEOPLE = 250          # one rescue team per 250 affected
VEHICLES_PER_PEOPLE = 400       # one vehicle per 400 affected

SCENARIOS = {
    "none": {
        "label": "Baseline",
        "detail": "No disruption applied.",
        "people_factor": 1.0,
        "critical_factor": 1.0,
        "stock_factor": 1.0,
    },
    "collapse": {
        "label": "Bridge / road collapse at worst-hit site",
        "detail": "Access route to the highest-priority zone fails: more people stranded, response slower.",
        "people_factor": 1.30,
        "critical_factor": 1.20,
        "stock_factor": 0.85,
    },
    "convoy": {
        "label": "Supply convoy delayed 6 hours",
        "detail": "Only 60% of each depot's stock is usable inside the response window.",
        "people_factor": 1.0,
        "critical_factor": 1.0,
        "stock_factor": 0.60,
    },
    "outbreak": {
        "label": "Outbreak doubles medical need",
        "detail": "Secondary infection event: critical caseload doubles, people affected rise 15%.",
        "people_factor": 1.15,
        "critical_factor": 2.0,
        "stock_factor": 1.0,
    },
}


def critical_patients(incident, critical_factor=1.0):
    rate = CRITICAL_RATE.get(incident.get("severity", "Low"), 0.02)
    people = int(incident.get("people_affected", 0) or 0)
    return max(1, int(round(people * rate * critical_factor)))


def _needs(incident, scenario):
    cfg = SCENARIOS.get(scenario, SCENARIOS["none"])
    people = int(int(incident.get("people_affected", 0) or 0) * cfg["people_factor"])
    critical = critical_patients(incident, cfg["critical_factor"])
    return {
        "people": people,
        "critical": critical,
        "Rescue Teams": max(1, ceil(people / TEAMS_PER_PEOPLE)),
        "Water": max(1, int(people * 3)),
        "Food": max(1, ceil(people / PEOPLE_PER_FOOD_PACK)),
        "Medicines": max(1, ceil(critical / CRITICAL_PER_MED_KIT)),
        "Vehicles": max(1, ceil(people / VEHICLES_PER_PEOPLE)),
    }


def _rank_map(incidents):
    ordered = sorted(incidents, key=lambda i: (-int(i.get("priority_score", 0)), i.get("id", 0)))
    return {inc["id"]: idx + 1 for idx, inc in enumerate(ordered)}


def _weight(incident, fairness, strategy):
    """Allocation weight. fairness 0 = sickest first, 100 = cover most people."""
    if strategy == "equal":
        return 1.0
    sev = SEVERITY_WEIGHT.get(incident.get("severity", "Low"), 0.3)
    people = max(1, int(incident.get("people_affected", 0) or 0))
    crit = max(1, critical_patients(incident))
    if strategy == "sickest":
        t = 0.0
    elif strategy == "coverage":
        t = 1.0
    elif strategy == "optimised":
        t = 0.5
    else:
        t = max(0.0, min(1.0, fairness / 100.0))
    return sev * (crit ** (1.0 - t)) * (people ** t)


def explain(incident, resource_name, quantity, unit, rank, stock_before, stock_total):
    """Plain-language reason built only from this incident's own values."""
    people = int(incident.get("people_affected", 0) or 0)
    crit = critical_patients(incident)
    score = int(incident.get("priority_score", 0) or 0)
    parts = [
        f"{people:,} people affected",
        f"{crit} critical patients",
        f"priority rank #{rank} (score {score})",
    ]
    if resource_name:
        parts.append(f"{stock_before} of {stock_total} {unit} free at dispatch")
    return f"{quantity} {unit} to {incident.get('area', 'zone')}: " + ", ".join(parts)


def _greedy(incidents, weights, capacity, needs, key):
    """Optimised split: fill the highest-weight zones first (severity x people)."""
    order = sorted(range(len(incidents)), key=lambda i: -weights[i])
    alloc = [0] * len(incidents)
    remaining = capacity
    for i in order:
        if remaining <= 0:
            break
        take = min(needs[i][key], remaining)
        alloc[i] = take
        remaining -= take
    return alloc


def _distribute(incidents, weights, capacity, needs, key):
    """Proportional split of `capacity` across incidents, capped at need."""
    total_w = sum(weights) or 1.0
    raw = [capacity * (w / total_w) for w in weights]
    alloc = [min(floor(r), needs[i][key]) for i, r in enumerate(raw)]
    remaining = capacity - sum(alloc)
    order = sorted(
        range(len(incidents)),
        key=lambda i: (-(raw[i] - floor(raw[i])), -weights[i]),
    )
    guard = 0
    while remaining > 0 and guard < 10000:
        progressed = False
        for i in order:
            if remaining <= 0:
                break
            if alloc[i] < needs[i][key]:
                alloc[i] += 1
                remaining -= 1
                progressed = True
        if not progressed:
            break
        guard += 1
    return alloc


def build_plan(incidents, resources, strategy="balanced", fairness=50, scenario="none"):
    """Returns the allocation rows plus headline metrics for one plan."""
    cfg = SCENARIOS.get(scenario, SCENARIOS["none"])
    active = [i for i in incidents if i.get("status") != "Resolved"]
    ranks = _rank_map(active)
    needs = {i["id"]: _needs(i, scenario) for i in active}
    weights = [_weight(i, fairness, strategy) for i in active]

    rows = []
    totals = {"allocated_units": 0, "needed_units": 0}
    covered = {i["id"]: {"food": 0, "water": 0, "med": 0, "teams": 0, "vehicles": 0} for i in active}

    for res in resources:
        category = res.get("category")
        if category not in ("Rescue Teams", "Water", "Food", "Medicines", "Vehicles"):
            continue
        total_stock = int(res.get("total_quantity", 0) or 0)
        available = int(int(res.get("available_quantity", 0) or 0) * cfg["stock_factor"])
        if available <= 0:
            continue
        unit = res.get("unit", "units")
        if strategy == "optimised":
            alloc = _greedy(active, weights, available, [needs[i["id"]] for i in active], category)
        else:
            alloc = _distribute(active, weights, available, [needs[i["id"]] for i in active], category)

        for inc, qty in zip(active, alloc):
            need = needs[inc["id"]][category]
            totals["needed_units"] += need
            totals["allocated_units"] += qty
            if qty <= 0:
                continue
            if category == "Food":
                covered[inc["id"]]["food"] = qty
            elif category == "Water":
                covered[inc["id"]]["water"] = qty
            elif category == "Medicines":
                covered[inc["id"]]["med"] = qty
            elif category == "Rescue Teams":
                covered[inc["id"]]["teams"] = qty
            elif category == "Vehicles":
                covered[inc["id"]]["vehicles"] = qty
            rows.append(
                {
                    "incident_id": inc["id"],
                    "incident_title": inc.get("title"),
                    "area": inc.get("area"),
                    "severity": inc.get("severity"),
                    "resource_id": res.get("id"),
                    "resource_name": res.get("name"),
                    "unit": unit,
                    "quantity": qty,
                    "need": need,
                    "stock_before": available,
                    "stock_total": total_stock,
                    "reason": explain(inc, res.get("name"), qty, unit, ranks[inc["id"]], available, total_stock),
                }
            )

    metrics = _metrics(active, needs, covered, totals)
    return {
        "strategy": strategy,
        "fairness": fairness,
        "scenario": scenario,
        "scenario_label": cfg["label"],
        "allocations": rows,
        "metrics": metrics,
    }


def _metrics(active, needs, covered, totals):
    critical_covered = 0
    critical_total = 0
    people_covered = 0
    people_total = 0
    high_people_covered = 0
    high_people_total = 0
    weighted_covered = 0.0
    weighted_total = 0.0
    for inc in active:
        n = needs[inc["id"]]
        c = covered[inc["id"]]
        sev = SEVERITY_WEIGHT.get(inc.get("severity", "Low"), 0.3)
        covered_people = min(
            n["people"],
            floor(c["food"] * PEOPLE_PER_FOOD_PACK),
            floor(c["water"] * PEOPLE_PER_WATER_LITRE),
        )
        critical_total += n["critical"]
        people_total += n["people"]
        critical_covered += min(n["critical"], c["med"] * CRITICAL_PER_MED_KIT)
        people_covered += covered_people
        weighted_covered += sev * covered_people
        weighted_total += sev * n["people"]
        if inc.get("severity") == "High":
            high_people_total += n["people"]
            high_people_covered += covered_people
    unmet = 0
    if totals["needed_units"]:
        unmet = round(100 * (1 - (totals["allocated_units"] / totals["needed_units"])), 1)
    return {
        "critical_covered": int(critical_covered),
        "critical_total": int(critical_total),
        "people_covered": int(people_covered),
        "people_total": int(people_total),
        "critical_coverage_pct": round(100 * critical_covered / critical_total, 1) if critical_total else 0,
        "people_coverage_pct": round(100 * people_covered / people_total, 1) if people_total else 0,
        "unmet_need_pct": unmet,
        "high_risk_people_covered": int(high_people_covered),
        "high_risk_people_total": int(high_people_total),
        "high_risk_coverage_pct": round(100 * high_people_covered / high_people_total, 1) if high_people_total else 0,
        "priority_weighted_pct": round(100 * weighted_covered / weighted_total, 1) if weighted_total else 0,
    }


def compare(incidents, resources, scenario="none", fairness=50):
    out = {}
    for strategy in ("equal", "sickest", "optimised"):
        out[strategy] = build_plan(incidents, resources, strategy=strategy, fairness=fairness, scenario=scenario)
    return out


def scenario_delta(baseline, changed):
    """Before/after numbers for the what-if panel."""
    b, c = baseline["metrics"], changed["metrics"]
    return {
        "critical_covered": c["critical_covered"] - b["critical_covered"],
        "critical_total": c["critical_total"] - b["critical_total"],
        "people_covered": c["people_covered"] - b["people_covered"],
        "people_total": c["people_total"] - b["people_total"],
        "unmet_need_pct": round(c["unmet_need_pct"] - b["unmet_need_pct"], 1),
        "high_risk_people_covered": c["high_risk_people_covered"] - b["high_risk_people_covered"],
        "high_risk_coverage_pct": round(c["high_risk_coverage_pct"] - b["high_risk_coverage_pct"], 1),
        "priority_weighted_pct": round(c["priority_weighted_pct"] - b["priority_weighted_pct"], 1),
    }
