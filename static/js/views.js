/**
 * Secondary view renderers: Resource Management, Priority Matrix,
 * Executive Report Preview, and Add-Incident Risk Preview.
 */
window.CrisisViews = (() => {
  const esc = (v) => window.escapeHtml(v);

  function renderResourcesTable(resources, allocations) {
    const body = document.getElementById("resourceTableBody");
    const warnPill = document.getElementById("resourceLowWarnPill");
    if (!body) return;

    const lowCount = resources.filter((r) => r.is_low_stock).length;
    if (warnPill) {
      warnPill.textContent = `${lowCount} Low Stock`;
      warnPill.classList.toggle("hidden", lowCount === 0);
    }

    if (!resources.length) {
      body.innerHTML = `<tr><td colspan="8" class="empty-state">No resources found.</td></tr>`;
    } else {
      body.innerHTML = resources
        .map((r) => {
          const total = Math.max(1, Number(r.total_quantity) || 1);
          const pct = Math.min(100, Math.round(((Number(r.available_quantity) || 0) / total) * 100));
          const barClass = r.is_low_stock ? "danger" : pct < 45 ? "warn" : "";
          const badge = r.is_low_stock
            ? `<span class="badge badge-high">Low Stock</span>`
            : `<span class="badge badge-low">Optimal</span>`;

          return `
            <tr>
              <td><strong>${esc(r.name)}</strong></td>
              <td>${esc(r.category)}</td>
              <td class="mono">${Number(r.available_quantity).toLocaleString()} / ${Number(r.total_quantity).toLocaleString()} ${esc(r.unit)}</td>
              <td style="min-width:120px">
                <div class="progress-track"><div class="progress-fill ${barClass}" style="width:${pct}%"></div></div>
              </td>
              <td class="mono">${Number(r.low_stock_threshold).toLocaleString()} ${esc(r.unit)}</td>
              <td>${esc(r.location)}</td>
              <td>${badge}</td>
              <td><button class="mini-btn" data-edit-resource="${r.id}" type="button">Update</button></td>
            </tr>
          `;
        })
        .join("");
    }

    const logBody = document.getElementById("allocationLogBody");
    if (logBody) {
      if (!allocations.length) {
        logBody.innerHTML = `<tr><td colspan="6" class="empty-state">No approved allocations recorded yet.</td></tr>`;
      } else {
        logBody.innerHTML = allocations
          .map(
            (a) => `
              <tr>
                <td class="mono">${window.formatTimeAgo(a.allocated_at)}</td>
                <td>${esc(a.incident_title || `Incident #${a.incident_id}`)}</td>
                <td>${esc(a.resource_name || `Resource #${a.resource_id}`)}</td>
                <td class="mono"><strong>${Number(a.quantity_allocated).toLocaleString()} ${esc(a.unit || "")}</strong></td>
                <td>${esc(a.allocated_by || "Officer")}</td>
                <td class="muted-text">${esc(a.reason || a.notes || "—")}</td>
              </tr>
            `
          )
          .join("");
      }
    }
  }

  function renderPriorityTable(rankedIncidents) {
    const body = document.getElementById("priorityTableBody");
    if (!body) return;

    if (!rankedIncidents.length) {
      body.innerHTML = `<tr><td colspan="8" class="empty-state">No active incidents to rank.</td></tr>`;
      return;
    }

    body.innerHTML = rankedIncidents
      .map((inc, idx) => {
        const bd = inc.score_breakdown || { severity: 0, people: 0, shortage: 0 };
        const sevClass = `badge-${(inc.severity || "low").toLowerCase()}`;
        return `
          <tr>
            <td class="mono"><strong>#${idx + 1}</strong></td>
            <td>
              <strong>${esc(inc.area)}</strong>
              <div class="small muted-text">${esc(inc.title)}</div>
            </td>
            <td>${esc(inc.incident_type)}</td>
            <td><span class="badge ${sevClass}">${esc(inc.severity)}</span></td>
            <td class="mono">${Number(inc.people_affected || 0).toLocaleString()}</td>
            <td class="mono">${bd.severity} / ${bd.people} / ${bd.shortage}</td>
            <td>
              <div class="score-bar-wrap">
                <div class="score-bar" title="Red: Severity | Orange: People | Blue: Shortage">
                  <span class="score-seg-sev" style="width:${bd.severity}%"></span>
                  <span class="score-seg-ppl" style="width:${bd.people}%"></span>
                  <span class="score-seg-short" style="width:${bd.shortage}%"></span>
                </div>
                <strong class="mono">${inc.priority_score}</strong>
              </div>
            </td>
            <td><button class="mini-btn" data-inspect-incident="${inc.id}" type="button">Inspect</button></td>
          </tr>
        `;
      })
      .join("");
  }

  function renderFormRiskPreview(preview) {
    const box = document.getElementById("formRiskPreview");
    if (!box) return;
    const sevClass = `badge-${preview.severity.toLowerCase()}`;
    box.innerHTML = `
      <div class="detail-head">
        <div>
          <span class="subtle-note">Predicted Risk Level</span>
          <div style="margin-top:4px"><span class="badge ${sevClass}">${esc(preview.severity)} RISK</span></div>
        </div>
        <div style="text-align:right">
          <span class="subtle-note">Est. Priority Score</span>
          <div class="kpi-value mono">${preview.priority_score}<span class="kpi-meta">/100</span></div>
        </div>
      </div>
      <p class="risk-reason-text">${esc(preview.reason)}</p>
      <div class="detail-stats">
        <div class="stat-mini"><span>Severity</span><strong>${preview.breakdown.severity}/45</strong></div>
        <div class="stat-mini"><span>People</span><strong>${preview.breakdown.people}/35</strong></div>
        <div class="stat-mini"><span>Shortage</span><strong>${preview.breakdown.shortage}/20</strong></div>
      </div>
    `;
  }

  function renderReportPreview({ incidents, resources, allocations, generatedAt, modeLabel }) {
    const container = document.getElementById("reportPreviewContainer");
    if (!container) return;

    const active = incidents.filter((i) => i.status !== "Resolved");
    const highCount = active.filter((i) => i.severity === "High").length;
    const totalAffected = active.reduce((s, i) => s + (Number(i.people_affected) || 0), 0);
    const lowStock = resources.filter((r) => r.is_low_stock);
    const ranked = [...active].sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0));

    container.innerHTML = `
      <div class="report-banner">
        <div>
          <h3>AI Crisis Intelligence &amp; Master Strategy — Situation Report</h3>
          <div class="small muted-text">Generated: ${new Date(generatedAt).toLocaleString("en-IN")} &middot; Source: ${esc(modeLabel)}</div>
        </div>
        <span class="demo-badge">DEMO / SIMULATED DATA</span>
      </div>

      <div class="report-summary-grid">
        <div class="stat-mini"><span>Active Incidents</span><strong>${active.length}</strong></div>
        <div class="stat-mini"><span>High-Risk Sites</span><strong style="color:#b91c1c">${highCount}</strong></div>
        <div class="stat-mini"><span>People Affected</span><strong>${totalAffected.toLocaleString()}</strong></div>
        <div class="stat-mini"><span>Low-Stock Items</span><strong style="color:#b45309">${lowStock.length}</strong></div>
      </div>

      <div class="report-block">
        <h4>1. Priority Ranked Crisis Zones</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Area</th><th>Type</th><th>Severity</th><th>Affected</th><th>Priority</th><th>AI Situation Summary</th></tr>
            </thead>
            <tbody>
              ${ranked
                .map(
                  (i, idx) => `
                  <tr>
                    <td class="mono">${idx + 1}</td>
                    <td><strong>${esc(i.area)}</strong><div class="small muted-text">${esc(i.title)}</div></td>
                    <td>${esc(i.incident_type)}</td>
                    <td><span class="badge badge-${i.severity.toLowerCase()}">${esc(i.severity)}</span></td>
                    <td class="mono">${Number(i.people_affected).toLocaleString()}</td>
                    <td class="mono"><strong>${i.priority_score}/100</strong></td>
                    <td class="small">${esc(i.ai_summary || "Pending AI analysis.")}</td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="report-block">
        <h4>2. Relief Resource Inventory &amp; Shortage Warnings</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Resource</th><th>Category</th><th>Available / Total</th><th>Threshold</th><th>Status</th><th>Location</th></tr>
            </thead>
            <tbody>
              ${resources
                .map(
                  (r) => `
                  <tr>
                    <td>${esc(r.name)}</td>
                    <td>${esc(r.category)}</td>
                    <td class="mono">${Number(r.available_quantity).toLocaleString()} / ${Number(r.total_quantity).toLocaleString()} ${esc(r.unit)}</td>
                    <td class="mono">${Number(r.low_stock_threshold).toLocaleString()}</td>
                    <td>${r.is_low_stock ? `<span class="badge badge-high">LOW STOCK</span>` : `<span class="badge badge-low">OK</span>`}</td>
                    <td>${esc(r.location)}</td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="report-block">
        <h4>3. Approved Allocations Log (${allocations.length})</h4>
        ${
          allocations.length
            ? `<ul class="small muted-text" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">
                ${allocations
                  .slice(0, 10)
                  .map(
                    (a) =>
                      `<li><strong>${Number(a.quantity_allocated).toLocaleString()} ${esc(a.unit || "")}</strong> of ${esc(a.resource_name)} &rarr; ${esc(a.incident_title)} (Approved by ${esc(a.allocated_by)})</li>`
                  )
                  .join("")}
              </ul>`
            : `<p class="small muted-text" style="margin:0">No allocations approved during this reporting window.</p>`
        }
      </div>
    `;
  }

  return {
    renderResourcesTable,
    renderPriorityTable,
    renderFormRiskPreview,
    renderReportPreview
  };
})();
