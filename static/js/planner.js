/**
 * Scenario Planner (Plan Lab)
 * Live re-allocation with an explainable "why" for every row, what-if
 * scenarios, a fairness slider and a three-strategy comparison.
 * All maths happens on the Flask backend (services/planner_service.py).
 */
window.CrisisPlanner = (() => {
  const esc = (v) => window.escapeHtml(v);
  const pct = (v) => `${Number(v || 0).toFixed(1)}%`;
  const num = (v) => Number(v || 0).toLocaleString();

  const SCENARIOS = [
    { key: "none", label: "Baseline" },
    { key: "collapse", label: "Bridge / road collapse" },
    { key: "convoy", label: "Convoy delayed 6 h" },
    { key: "outbreak", label: "Outbreak (2× medical)" }
  ];

  const state = { scenario: "none", fairness: 50, strategy: "balanced", busy: false, loaded: false };
  let debounce = null;

  function deltaChip(value, suffix = "pp", invert = false) {
    const v = Number(value || 0);
    if (!v) return `<span class="plan-delta flat">no change</span>`;
    const good = invert ? v < 0 : v > 0;
    return `<span class="plan-delta ${good ? "good" : "bad"}">${v > 0 ? "+" : ""}${v.toFixed(1)} ${suffix}</span>`;
  }

  function renderScenarioButtons() {
    const wrap = document.getElementById("scenarioButtons");
    if (!wrap) return;
    wrap.innerHTML = SCENARIOS.map(
      (s) => `<button type="button" class="filter-chip ${state.scenario === s.key ? "active" : ""}" data-scenario="${s.key}">${esc(s.label)}</button>`
    ).join("");
    wrap.querySelectorAll("[data-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.scenario = btn.dataset.scenario;
        renderScenarioButtons();
        load();
      });
    });
  }

  function renderKpis(plan) {
    const wrap = document.getElementById("planKpis");
    if (!wrap) return;
    const m = plan.metrics;
    const b = plan.baseline || m;
    const d = plan.delta || {};
    const cards = [
      { label: "Critical patients covered", value: `${num(m.critical_covered)} / ${num(m.critical_total)}`, meta: pct(m.critical_coverage_pct), delta: state.scenario === "none" ? "" : deltaChip((m.critical_coverage_pct || 0) - (b.critical_coverage_pct || 0)) },
      { label: "People covered", value: `${num(m.people_covered)} / ${num(m.people_total)}`, meta: pct(m.people_coverage_pct), delta: state.scenario === "none" ? "" : deltaChip((m.people_coverage_pct || 0) - (b.people_coverage_pct || 0)) },
      { label: "High-risk zones covered", value: pct(m.high_risk_coverage_pct), meta: `${num(m.high_risk_people_covered)} of ${num(m.high_risk_people_total)} people`, delta: state.scenario === "none" ? "" : deltaChip((m.high_risk_coverage_pct || 0) - (b.high_risk_coverage_pct || 0)) },
      { label: "Unmet need", value: pct(m.unmet_need_pct), meta: "across all resources", delta: state.scenario === "none" ? "" : deltaChip((m.unmet_need_pct || 0) - (b.unmet_need_pct || 0), "pp", true) }
    ];
    wrap.innerHTML = cards
      .map(
        (c) => `
        <article class="kpi-card">
          <span class="kpi-label">${esc(c.label)}</span>
          <div class="kpi-value-row">
            <span class="kpi-value mono">${c.value}</span>
            <span class="kpi-meta">${esc(c.meta)}</span>
          </div>
          ${c.delta}
        </article>`
      )
      .join("");
  }

  function renderTable(plan) {
    const body = document.getElementById("planTableBody");
    const note = document.getElementById("planNote");
    if (!body) return;
    const detail = document.getElementById("scenarioDetail");
    if (detail) {
      detail.textContent = plan.scenario === "none"
        ? "Baseline: current incidents, current stock, no disruption."
        : `${plan.scenario_label} — applied to the same incidents and the same stock.`;
    }
    if (note) {
      note.textContent = plan.scenario === "none"
        ? `${plan.allocations.length} allocation rows · ${plan.strategy} · fairness ${plan.fairness}/100`
        : `${plan.scenario_label} · ${plan.allocations.length} allocation rows · ${plan.strategy} · fairness ${plan.fairness}/100`;
    }
    if (!plan.allocations.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty-state">No allocatable stock for this scenario.</td></tr>`;
      return;
    }
    body.innerHTML = plan.allocations
      .map(
        (a) => `
        <tr>
          <td><strong>${esc(a.area || a.incident_title)}</strong><div class="small muted-text">${esc(a.incident_title || "")}</div></td>
          <td><span class="badge badge-${(a.severity || "low").toLowerCase()}">${esc(a.severity || "")}</span></td>
          <td>${esc(a.resource_name)}</td>
          <td class="mono"><strong>${num(a.quantity)}</strong> ${esc(a.unit)}</td>
          <td class="mono">${num(a.need)} ${esc(a.unit)}</td>
          <td class="muted-text">${esc(a.reason)}</td>
        </tr>`
      )
      .join("");
  }

  function renderCompare(compare) {
    const wrap = document.getElementById("planCompare");
    if (!wrap || !compare || !compare.columns) return;
    const cols = compare.columns;
    const rows = [
      { key: "critical_coverage_pct", label: "Critical patients covered", fmt: pct, better: "high" },
      { key: "people_coverage_pct", label: "People covered", fmt: pct, better: "high" },
      { key: "high_risk_coverage_pct", label: "High-risk zone coverage", fmt: pct, better: "high" },
      { key: "priority_weighted_pct", label: "Priority-weighted coverage", fmt: pct, better: "high" },
      { key: "unmet_need_pct", label: "Unmet need", fmt: pct, better: "low" }
    ];
    const head = `<tr><th>Metric</th>${cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr>`;
    const body = rows
      .map((r) => {
        const values = cols.map((c) => Number(c.metrics[r.key] || 0));
        const best = r.better === "high" ? Math.max(...values) : Math.min(...values);
        const cells = cols
          .map((c, i) => `<td class="mono ${values[i] === best ? "plan-best" : ""}">${r.fmt(values[i])}</td>`)
          .join("");
        return `<tr><td>${esc(r.label)}</td>${cells}</tr>`;
      })
      .join("");
    wrap.innerHTML = `<table class="data-table"><thead>${head}</thead><tbody>${body}</tbody></table>
      <p class="subtle-note">Same scenario, same stock. "Optimised" fills the highest severity × people zones first; the highlighted cell is the best value in each row.</p>`;
  }

  async function load() {
    if (state.busy) return;
    state.busy = true;
    try {
      if (!window.CrisisAPI.isOnline()) {
        const body = document.getElementById("planTableBody");
        if (body) body.innerHTML = `<tr><td colspan="6" class="empty-state">The planner needs the Flask backend running (python app.py).</td></tr>`;
        return;
      }
      const qs = `?strategy=${state.strategy}&fairness=${state.fairness}&scenario=${state.scenario}`;
      const [plan, compare] = await Promise.all([
        window.CrisisAPI.getPlan(qs),
        window.CrisisAPI.getPlannerCompare(`?scenario=${state.scenario}&fairness=${state.fairness}`)
      ]);
      renderKpis(plan);
      renderTable(plan);
      renderCompare(compare);
      state.loaded = true;
    } catch (err) {
      if (window.showToast) window.showToast(`Planner: ${err.message}`, "error");
    } finally {
      state.busy = false;
    }
  }

  function bindControls() {
    const slider = document.getElementById("fairnessSlider");
    const value = document.getElementById("fairnessValue");
    const select = document.getElementById("strategySelect");
    const refreshBtn = document.getElementById("planRefreshBtn");

    if (slider && !slider.dataset.bound) {
      slider.dataset.bound = "1";
      slider.addEventListener("input", () => {
        state.fairness = Number(slider.value);
        if (value) value.textContent = state.fairness;
        clearTimeout(debounce);
        debounce = setTimeout(load, 220);
      });
    }
    if (select && !select.dataset.bound) {
      select.dataset.bound = "1";
      select.addEventListener("change", () => {
        state.strategy = select.value;
        load();
      });
    }
    if (refreshBtn && !refreshBtn.dataset.bound) {
      refreshBtn.dataset.bound = "1";
      refreshBtn.addEventListener("click", load);
    }
  }

  function refresh() {
    bindControls();
    renderScenarioButtons();
    const slider = document.getElementById("fairnessSlider");
    if (slider) slider.value = state.fairness;
    const value = document.getElementById("fairnessValue");
    if (value) value.textContent = state.fairness;
    load();
  }

  return { refresh, load };
})();
