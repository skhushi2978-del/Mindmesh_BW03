/**
 * Main application controller for AI Crisis Intelligence & Master Strategy.
 * Orchestrates live clock, navigation, dashboard rendering, modals,
 * backend API sync (with seamless Phase-1 mock fallback), and user events.
 */
(() => {
  const state = {
    view: "dashboard",
    severityFilter: "All",
    selectedIncidentId: null,
    incidents: [],
    resources: [],
    allocations: [],
    timeline: [],
    modeLabel: "UI PREVIEW (DUMMY DATA)"
  };

  // Safe HTML escaping to prevent XSS when inserting user/AI text
  window.escapeHtml = function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  window.formatTimeAgo = function formatTimeAgo(isoString) {
    if (!isoString) return "just now";
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.floor(diffHr / 24)}d ago`;
  };

  function showToast(message, type = "info") {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function typeIcon(type) {
    const map = {
      Flood: "🌊",
      Fire: "🔥",
      Earthquake: "🌎",
      Landslide: "⛰️",
      Cyclone: "🌀",
      "Gas Leak": "⚠️"
    };
    return map[type] || "🚨";
  }

  function startClock() {
    const clockEl = document.getElementById("liveClock");
    const dateEl = document.getElementById("liveDate");
    const tick = () => {
      const now = new Date();
      if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString("en-IN", {
          hour12: false,
          timeZone: "Asia/Kolkata"
        });
      }
      if (dateEl) {
        dateEl.textContent =
          now.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            timeZone: "Asia/Kolkata"
          }) + " IST";
      }
    };
    tick();
    setInterval(tick, 1000);
  }

  // Local rule-based priority calculation (mirrors Python priority_service.py)
  function computeLocalRisk(type, peopleAffected, description) {
    const ppl = Math.max(0, Number(peopleAffected) || 0);
    const desc = String(description || "").toLowerCase();
    const urgentKeywords = ["trapped", "collapse", "critical", "flame", "overflow", "submerged", "casualt", "toxic"];
    const hasUrgent = urgentKeywords.some((kw) => desc.includes(kw));

    let severity = "Low";
    let reason = "Limited affected population with localized impact.";
    if (["Fire", "Earthquake", "Gas Leak"].includes(type) && (ppl >= 100 || hasUrgent)) {
      severity = "High";
      reason = `${type} incident with immediate life-safety hazard (${ppl} affected).`;
    } else if (ppl >= 500 || (hasUrgent && ppl >= 200)) {
      severity = "High";
      reason = `High affected count (${ppl}) combined with urgent ground conditions.`;
    } else if (ppl >= 150 || ["Fire", "Flood", "Cyclone", "Earthquake"].includes(type)) {
      severity = "Medium";
      reason = `Moderate ${type.toLowerCase()} risk impacting ${ppl} residents; monitor closely.`;
    }

    const sevPts = severity === "High" ? 45 : severity === "Medium" ? 25 : 10;
    const pplPts = Math.min(35, Math.round((ppl / 1000) * 35));
    const totalRes = Math.max(1, state.resources.length);
    const lowRes = state.resources.filter((r) => r.is_low_stock).length;
    const shortPts = Math.round((lowRes / totalRes) * 20);

    return {
      severity,
      reason,
      priority_score: Math.min(100, sevPts + pplPts + shortPts),
      breakdown: { severity: sevPts, people: pplPts, shortage: shortPts }
    };
  }

  function recalcResourceFlags() {
    state.resources.forEach((r) => {
      r.is_low_stock = Number(r.available_quantity) <= Number(r.low_stock_threshold);
    });
  }

  function addTimelineEntry(eventType, message) {
    state.timeline.unshift({
      id: Date.now(),
      event_type: eventType,
      message,
      created_at: new Date().toISOString()
    });
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll(".view-section").forEach((el) => {
      el.classList.toggle("active", el.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    if (viewName === "dashboard") {
      window.CrisisMap.invalidate();
    } else if (viewName === "resources") {
      window.CrisisViews.renderResourcesTable(state.resources, state.allocations);
    } else if (viewName === "priority") {
      const ranked = [...state.incidents]
        .filter((i) => i.status !== "Resolved")
        .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0));
      window.CrisisViews.renderPriorityTable(ranked);
    } else if (viewName === "planlab") {
      if (window.CrisisPlanner) window.CrisisPlanner.refresh();
    } else if (viewName === "report") {
      refreshReportPreview();
    }
  }

  async function refreshReportPreview() {
    if (window.CrisisAPI.isOnline()) {
      try {
        const preview = await window.CrisisAPI.getReportPreview();
        window.CrisisViews.renderReportPreview({
          incidents: preview.incidents,
          resources: preview.resources,
          allocations: preview.allocations,
          generatedAt: preview.generated_at,
          modeLabel: state.modeLabel
        });
        return;
      } catch (err) {
        showToast(`Could not load report preview: ${err.message}`, "error");
      }
    }
    window.CrisisViews.renderReportPreview({
      incidents: state.incidents,
      resources: state.resources,
      allocations: state.allocations,
      generatedAt: new Date().toISOString(),
      modeLabel: state.modeLabel
    });
  }

  function renderKPIs() {
    const active = state.incidents.filter((i) => i.status !== "Resolved");
    const high = active.filter((i) => i.severity === "High").length;
    const affected = active.reduce((sum, i) => sum + (Number(i.people_affected) || 0), 0);
    const lowStock = state.resources.filter((r) => r.is_low_stock).length;
    const pending = active.reduce(
      (sum, i) => sum + (i.action_plans || []).filter((a) => a.status === "Pending").length,
      0
    );

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText("topActiveCount", active.length);
    setText("topHighCount", high);
    setText("kpiActive", active.length);
    setText("kpiTotal", `/ ${state.incidents.length} total`);
    setText("kpiHigh", high);
    setText("kpiAffected", affected.toLocaleString());
    setText("kpiLowStock", lowStock);
    setText("kpiPending", pending);
  }

  function renderIncidentFeed() {
    const list = document.getElementById("incidentFeedList");
    const countPill = document.getElementById("feedCount");
    if (!list) return;

    const filtered = state.incidents
      .filter((i) => state.severityFilter === "All" || i.severity === state.severityFilter)
      .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0));

    if (countPill) countPill.textContent = filtered.length;

    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state">No incidents match "${window.escapeHtml(state.severityFilter)}".</div>`;
      return;
    }

    list.innerHTML = filtered
      .map((inc) => {
        const sev = (inc.severity || "Low").toLowerCase();
        const isSelected = inc.id === state.selectedIncidentId;
        return `
          <button class="incident-item sev-${sev} ${isSelected ? "selected" : ""}" data-incident-id="${inc.id}" type="button">
            <div class="inc-item-top">
              <span class="inc-type-label">${typeIcon(inc.incident_type)} ${window.escapeHtml(inc.incident_type)}</span>
              <span class="badge badge-${sev}">${window.escapeHtml(inc.severity)}</span>
            </div>
            <div class="inc-item-title">${window.escapeHtml(inc.title)}</div>
            <div class="inc-item-meta">
              <span>${window.escapeHtml(inc.area)} &middot; ${window.formatTimeAgo(inc.created_at)}</span>
              <span class="mono">P:${inc.priority_score ?? 0}</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function renderSelectedIncident() {
    const body = document.getElementById("incidentDetailBody");
    const runAiBtn = document.getElementById("runAiBtn");
    if (!body) return;

    const inc = state.incidents.find((i) => i.id === state.selectedIncidentId);
    if (!inc) {
      if (runAiBtn) runAiBtn.disabled = true;
      body.innerHTML = `<div class="empty-state">Select an incident from the feed or map to inspect AI analysis and response actions.</div>`;
      return;
    }
    if (runAiBtn) runAiBtn.disabled = false;

    const sev = (inc.severity || "Low").toLowerCase();
    const sourceLabel = inc.ai_source === "gemini" ? "Gemini AI" : "Rule-Based Fallback";
    const sourceBadgeClass = inc.ai_source === "gemini" ? "badge-info" : "badge-muted";
    const plans = inc.action_plans || [];

    body.innerHTML = `
      <div class="detail-card">
        <div class="detail-head">
          <div>
            <h3 class="detail-title">${window.escapeHtml(inc.title)}</h3>
            <div class="detail-sub">${typeIcon(inc.incident_type)} ${window.escapeHtml(inc.incident_type)} &middot; ${window.escapeHtml(inc.area)} &middot; <span class="mono">${Number(inc.latitude).toFixed(4)}, ${Number(inc.longitude).toFixed(4)}</span></div>
          </div>
          <span class="badge badge-${sev}">${window.escapeHtml(inc.severity)}</span>
        </div>
        <p class="detail-desc">${window.escapeHtml(inc.description)}</p>
        <div class="detail-stats">
          <div class="stat-mini"><span>Affected</span><strong>${Number(inc.people_affected || 0).toLocaleString()}</strong></div>
          <div class="stat-mini"><span>Priority</span><strong>${inc.priority_score ?? 0}/100</strong></div>
          <div class="stat-mini"><span>Reported</span><strong>${window.formatTimeAgo(inc.created_at)}</strong></div>
        </div>
        <div class="status-row">
          <span class="subtle-note">Operational Status</span>
          <select id="detailStatusSelect" class="status-select" data-incident-id="${inc.id}">
            <option value="Active" ${inc.status === "Active" ? "selected" : ""}>Active</option>
            <option value="Contained" ${inc.status === "Contained" ? "selected" : ""}>Contained</option>
            <option value="Resolved" ${inc.status === "Resolved" ? "selected" : ""}>Resolved</option>
          </select>
        </div>
      </div>

      <div class="detail-card">
        <div class="section-label">
          <span>Risk Detection</span>
          <span class="badge badge-${sev}">${window.escapeHtml(inc.severity)}</span>
        </div>
        <p class="risk-reason-text">${window.escapeHtml(inc.risk_reason || "Evaluated using severity, population impact, and stock levels.")}</p>
      </div>

      <div class="detail-card ai-summary-box">
        <div class="section-label">
          <span>AI Situation Summary</span>
          <span class="badge ${sourceBadgeClass}">${sourceLabel}</span>
        </div>
        <p class="ai-summary-text">${window.escapeHtml(inc.ai_summary || "Click 'Run AI Analysis' to generate a situation summary and action plan.")}</p>
      </div>

      <div class="detail-card">
        <div class="section-label">
          <span>Suggested Response Plan</span>
          <span class="subtle-note">Authority approval required</span>
        </div>
        <div class="action-steps-list">
          ${
            plans.length
              ? plans
                  .map((step) => {
                    const statusBadge =
                      step.status === "Approved"
                        ? `<span class="badge badge-low">Approved</span>`
                        : step.status === "Rejected"
                        ? `<span class="badge badge-high">Rejected</span>`
                        : `<span class="badge badge-medium">Pending</span>`;
                    const hasRes = step.recommended_resource_id && step.recommended_quantity > 0;
                    const resLine = hasRes
                      ? `<div class="action-step-resource">📦 Allocates: ${Number(step.recommended_quantity).toLocaleString()} ${window.escapeHtml(step.recommended_resource_unit || "")} of ${window.escapeHtml(step.recommended_resource_name || "Resource #" + step.recommended_resource_id)}</div>`
                      : "";
                    const buttons =
                      step.status === "Pending"
                        ? `<div class="action-step-buttons">
                             <button class="btn-approve" data-approve-action="${step.id}" type="button">Approve &amp; Allocate</button>
                             <button class="btn-reject" data-reject-action="${step.id}" type="button">Reject</button>
                           </div>`
                        : "";
                    return `
                      <div class="action-step">
                        <div class="action-step-top">
                          <span class="action-step-title">${step.step_order}. ${window.escapeHtml(step.action_title)}</span>
                          ${statusBadge}
                        </div>
                        <div class="action-step-detail">${window.escapeHtml(step.action_detail)}</div>
                        ${resLine}
                        ${buttons}
                      </div>
                    `;
                  })
                  .join("")
              : `<div class="empty-state" style="padding:10px">No suggested actions yet. Click <strong>Run AI Analysis</strong> above.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderResourceStrip() {
    const strip = document.getElementById("resourceStatusStrip");
    if (!strip) return;

    strip.innerHTML = state.resources
      .map((r) => {
        const total = Math.max(1, Number(r.total_quantity) || 1);
        const pct = Math.min(100, Math.round(((Number(r.available_quantity) || 0) / total) * 100));
        const fillClass = r.is_low_stock ? "danger" : pct < 45 ? "warn" : "";
        return `
          <div class="res-card ${r.is_low_stock ? "low-stock" : ""}">
            <div class="res-card-top">
              <span class="res-cat">${window.escapeHtml(r.category)}</span>
              ${r.is_low_stock ? `<span class="badge badge-high">LOW</span>` : ""}
            </div>
            <div class="res-name" title="${window.escapeHtml(r.name)}">${window.escapeHtml(r.name)}</div>
            <div class="res-qty">${Number(r.available_quantity).toLocaleString()} / ${Number(r.total_quantity).toLocaleString()} ${window.escapeHtml(r.unit)}</div>
            <div class="progress-track"><div class="progress-fill ${fillClass}" style="width:${pct}%"></div></div>
          </div>
        `;
      })
      .join("");
  }

  function renderTimeline() {
    const list = document.getElementById("timelineList");
    if (!list) return;

    if (!state.timeline.length) {
      list.innerHTML = `<li class="empty-state">No recent activity logged.</li>`;
      return;
    }

    list.innerHTML = state.timeline
      .slice(0, 14)
      .map(
        (item) => `
          <li class="timeline-item">
            <span class="tl-dot ${window.escapeHtml(item.event_type || "info")}"></span>
            <div>
              <div class="tl-msg">${window.escapeHtml(item.message)}</div>
              <div class="tl-time">${window.formatTimeAgo(item.created_at)}</div>
            </div>
          </li>
        `
      )
      .join("");
  }

  function renderAll() {
    renderKPIs();
    renderIncidentFeed();
    renderSelectedIncident();
    renderResourceStrip();
    renderTimeline();
    window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    window.CrisisCharts.render(state.incidents, state.resources);

    if (state.view === "resources") {
      window.CrisisViews.renderResourcesTable(state.resources, state.allocations);
    } else if (state.view === "priority") {
      const ranked = [...state.incidents]
        .filter((i) => i.status !== "Resolved")
        .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0));
      window.CrisisViews.renderPriorityTable(ranked);
    } else if (state.view === "report") {
      refreshReportPreview();
    }
  }

  async function selectIncident(id, fly = false) {
    state.selectedIncidentId = Number(id);
    if (window.CrisisAPI.isOnline()) {
      try {
        const fresh = await window.CrisisAPI.getIncident(state.selectedIncidentId);
        const idx = state.incidents.findIndex((i) => i.id === fresh.id);
        if (idx >= 0) state.incidents[idx] = fresh;
      } catch {
        // Use cached version if refresh fails
      }
    }
    const target = state.incidents.find((i) => i.id === state.selectedIncidentId);
    renderIncidentFeed();
    renderSelectedIncident();
    window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    if (fly && target) window.CrisisMap.focusIncident(target);
  }

  async function loadAllData() {
    const health = await window.CrisisAPI.checkHealth();
    const badge = document.getElementById("systemModeBadge");

    if (window.CrisisAPI.isOnline()) {
      const dbTag = health.db_mode === "mysql" ? "MYSQL" : "SQLITE DEV";
      const aiTag = health.ai_mode === "gemini" ? "GEMINI AI" : "RULE FALLBACK";
      state.modeLabel = `${dbTag} + ${aiTag}`;
      if (badge) badge.textContent = state.modeLabel;

      const [incidents, resources, allocations, timeline] = await Promise.all([
        window.CrisisAPI.getIncidents("All"),
        window.CrisisAPI.getResources(),
        window.CrisisAPI.getAllocations(),
        window.CrisisAPI.getTimeline()
      ]);

      state.incidents = incidents;
      state.resources = resources;
      state.allocations = allocations;
      state.timeline = timeline;
    } else {
      state.modeLabel = "UI PREVIEW (DUMMY DATA)";
      if (badge) badge.textContent = "DUMMY DATA";
      state.incidents = structuredClone(window.MOCK_DATA.incidents);
      state.resources = structuredClone(window.MOCK_DATA.resources);
      state.allocations = structuredClone(window.MOCK_DATA.allocations);
      state.timeline = structuredClone(window.MOCK_DATA.timeline);
      recalcResourceFlags();
    }

    if (!state.selectedIncidentId && state.incidents.length) {
      state.selectedIncidentId = state.incidents[0].id;
    }
    renderAll();
    updateFormRiskPreview();
  }

  function updateFormRiskPreview() {
    const type = document.getElementById("incType")?.value || "Flood";
    const affected = document.getElementById("incAffected")?.value || 0;
    const desc = document.getElementById("incDesc")?.value || "";
    window.CrisisViews.renderFormRiskPreview(computeLocalRisk(type, affected, desc));
  }

  async function handleAddIncident(e) {
    e.preventDefault();
    const errBox = document.getElementById("addIncidentError");
    errBox.classList.add("hidden");

    const payload = {
      title: document.getElementById("incTitle").value.trim(),
      incident_type: document.getElementById("incType").value,
      area: document.getElementById("incArea").value.trim(),
      description: document.getElementById("incDesc").value.trim(),
      people_affected: Number(document.getElementById("incAffected").value),
      latitude: Number(document.getElementById("incLat").value),
      longitude: Number(document.getElementById("incLng").value)
    };

    if (payload.title.length < 3 || payload.area.length < 2 || payload.description.length < 10) {
      errBox.textContent = "Please fill title (3+ chars), area (2+ chars), and description (10+ chars).";
      errBox.classList.remove("hidden");
      return;
    }
    if (Number.isNaN(payload.people_affected) || payload.people_affected < 0) {
      errBox.textContent = "People affected must be a non-negative number.";
      errBox.classList.remove("hidden");
      return;
    }
    if (
      Number.isNaN(payload.latitude) ||
      payload.latitude < -90 ||
      payload.latitude > 90 ||
      Number.isNaN(payload.longitude) ||
      payload.longitude < -180 ||
      payload.longitude > 180
    ) {
      errBox.textContent = "Please enter valid latitude (-90 to 90) and longitude (-180 to 180).";
      errBox.classList.remove("hidden");
      return;
    }

    const submitBtn = document.getElementById("submitIncidentBtn");
    submitBtn.disabled = true;
    try {
      let created;
      if (window.CrisisAPI.isOnline()) {
        created = await window.CrisisAPI.createIncident(payload);
        await loadAllData();
      } else {
        const risk = computeLocalRisk(payload.incident_type, payload.people_affected, payload.description);
        created = {
          id: Date.now(),
          ...payload,
          severity: risk.severity,
          risk_reason: risk.reason,
          status: "Active",
          priority_score: risk.priority_score,
          score_breakdown: risk.breakdown,
          ai_summary: `${risk.severity}-risk ${payload.incident_type.toLowerCase()} reported in ${payload.area} affecting ~${payload.people_affected} people. Click 'Run AI Analysis' to generate step-by-step response actions.`,
          ai_source: "fallback",
          is_demo: true,
          created_at: new Date().toISOString(),
          action_plans: []
        };
        state.incidents.unshift(created);
        addTimelineEntry("incident", `New ${risk.severity}-risk ${payload.incident_type} logged in ${payload.area}.`);
      }

      e.target.reset();
      document.getElementById("incLat").value = "19.0178";
      document.getElementById("incLng").value = "72.8478";
      state.selectedIncidentId = created.id;
      switchView("dashboard");
      renderAll();
      window.CrisisMap.focusIncident(created);
      showToast(`Incident "${created.title}" added (${created.severity} risk).`, "success");
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  }

  async function handleRunAI() {
    const inc = state.incidents.find((i) => i.id === state.selectedIncidentId);
    if (!inc) return;
    const btn = document.getElementById("runAiBtn");
    btn.disabled = true;
    btn.textContent = "Analyzing...";

    try {
      if (window.CrisisAPI.isOnline()) {
        const updated = await window.CrisisAPI.analyzeIncident(inc.id);
        const idx = state.incidents.findIndex((i) => i.id === updated.id);
        if (idx >= 0) state.incidents[idx] = updated;
        state.timeline = await window.CrisisAPI.getTimeline();
        showToast(
          `AI analysis complete (${updated.ai_source === "gemini" ? "Gemini API" : "Rule-Based Fallback"}).`,
          "success"
        );
      } else {
        const risk = computeLocalRisk(inc.incident_type, inc.people_affected, inc.description);
        inc.severity = risk.severity;
        inc.risk_reason = risk.reason;
        inc.priority_score = risk.priority_score;
        inc.score_breakdown = risk.breakdown;
        inc.ai_source = "fallback";
        inc.ai_summary = `Rule-based briefing for ${inc.area}: ${inc.severity} ${inc.incident_type.toLowerCase()} event affecting ${inc.people_affected} residents. Prioritize life safety, coordinate staging depots, and verify medical kit availability before dispatch.`;
        if (!inc.action_plans || !inc.action_plans.length) {
          const teamRes = state.resources.find((r) => r.category === "Rescue Teams") || state.resources[0];
          const waterRes = state.resources.find((r) => r.category === "Water") || state.resources[0];
          inc.action_plans = [
            {
              id: Date.now() + 1,
              incident_id: inc.id,
              step_order: 1,
              action_title: `Deploy ${inc.incident_type} Response Team`,
              action_detail: `Establish perimeter and rescue triage inside ${inc.area}.`,
              recommended_resource_id: teamRes?.id || null,
              recommended_resource_name: teamRes?.name || null,
              recommended_resource_unit: teamRes?.unit || "",
              recommended_quantity: 1,
              status: "Pending"
            },
            {
              id: Date.now() + 2,
              incident_id: inc.id,
              step_order: 2,
              action_title: "Provide Emergency Water Supply",
              action_detail: `Stage clean hydration supply for affected residents in ${inc.area}.`,
              recommended_resource_id: waterRes?.id || null,
              recommended_resource_name: waterRes?.name || null,
              recommended_resource_unit: waterRes?.unit || "",
              recommended_quantity: 400,
              status: "Pending"
            }
          ];
        }
        addTimelineEntry("ai", `Fallback AI analysis refreshed for ${inc.title}.`);
        showToast("Rule-based AI analysis updated (UI preview mode).", "info");
      }
      renderAll();
    } catch (err) {
      showToast(`AI analysis failed: ${err.message}`, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run AI Analysis";
    }
  }

  async function handleActionDecision(actionId, decision) {
    const inc = state.incidents.find((i) => i.id === state.selectedIncidentId);
    if (!inc) return;
    const step = (inc.action_plans || []).find((a) => a.id === Number(actionId));
    if (!step) return;

    try {
      if (window.CrisisAPI.isOnline()) {
        if (decision === "approve") {
          await window.CrisisAPI.approveAction(actionId);
          showToast("Action approved & resource allocated!", "success");
        } else {
          await window.CrisisAPI.rejectAction(actionId);
          showToast("Action rejected by authority.", "warning");
        }
        await loadAllData();
        return;
      }

      // Offline mock approval gate
      if (decision === "approve") {
        if (step.recommended_resource_id && step.recommended_quantity > 0) {
          const res = state.resources.find((r) => r.id === step.recommended_resource_id);
          if (!res || res.available_quantity < step.recommended_quantity) {
            showToast("Insufficient resource stock for this allocation.", "error");
            return;
          }
          res.available_quantity -= step.recommended_quantity;
          recalcResourceFlags();
          state.allocations.unshift({
            id: Date.now(),
            incident_id: inc.id,
            incident_title: inc.title,
            resource_id: res.id,
            resource_name: res.name,
            unit: res.unit,
            quantity_allocated: step.recommended_quantity,
            allocated_by: "Control Room Officer",
            notes: `Approved step: ${step.action_title}`,
            allocated_at: new Date().toISOString()
          });
          if (res.is_low_stock) {
            addTimelineEntry("resource", `LOW STOCK WARNING: ${res.name} dropped to ${res.available_quantity} ${res.unit}.`);
          }
        }
        step.status = "Approved";
        addTimelineEntry("approval", `Approved "${step.action_title}" for ${inc.area}.`);
        showToast("Action approved & resource stock updated.", "success");
      } else {
        step.status = "Rejected";
        addTimelineEntry("info", `Rejected suggested step "${step.action_title}".`);
        showToast("Suggested action rejected.", "warning");
      }
      renderAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function populateAllocateSelects() {
    const incSel = document.getElementById("allocIncidentSelect");
    const resSel = document.getElementById("allocResourceSelect");
    if (incSel) {
      incSel.innerHTML = state.incidents
        .filter((i) => i.status !== "Resolved")
        .map((i) => `<option value="${i.id}">${window.escapeHtml(i.title)} (${window.escapeHtml(i.area)})</option>`)
        .join("");
    }
    if (resSel) {
      resSel.innerHTML = state.resources
        .map(
          (r) =>
            `<option value="${r.id}">${window.escapeHtml(r.name)} — ${r.available_quantity} ${window.escapeHtml(r.unit)} avail.</option>`
        )
        .join("");
    }
  }

  function bindEvents() {
    // Top navigation
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-nav-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.navJump));
    });

    // Severity filters
    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.severityFilter = chip.dataset.severity;
        document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        renderIncidentFeed();
      });
    });

    // Incident feed click delegation
    document.getElementById("incidentFeedList")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-incident-id]");
      if (btn) selectIncident(btn.dataset.incidentId, true);
    });

    // Detail panel delegation (approval gate & status change)
    document.getElementById("incidentDetailBody")?.addEventListener("click", (e) => {
      const approveBtn = e.target.closest("[data-approve-action]");
      if (approveBtn) {
        handleActionDecision(approveBtn.dataset.approveAction, "approve");
        return;
      }
      const rejectBtn = e.target.closest("[data-reject-action]");
      if (rejectBtn) {
        handleActionDecision(rejectBtn.dataset.rejectAction, "reject");
      }
    });

    document.getElementById("incidentDetailBody")?.addEventListener("change", async (e) => {
      if (e.target.id === "detailStatusSelect") {
        const incId = Number(e.target.dataset.incidentId);
        const newStatus = e.target.value;
        try {
          if (window.CrisisAPI.isOnline()) {
            await window.CrisisAPI.updateIncidentStatus(incId, newStatus);
            await loadAllData();
          } else {
            const inc = state.incidents.find((i) => i.id === incId);
            if (inc) inc.status = newStatus;
            addTimelineEntry("info", `Status changed to ${newStatus} for incident #${incId}.`);
            renderAll();
          }
          showToast(`Incident status updated to ${newStatus}.`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      }
    });

    // Run AI button
    document.getElementById("runAiBtn")?.addEventListener("click", handleRunAI);

    // Map controls
    document.getElementById("resetMapBtn")?.addEventListener("click", () => window.CrisisMap.resetView());
    document.getElementById("mapStreetBtn")?.addEventListener("click", (e) => {
      window.CrisisMap.setBasemap("street");
      e.target.classList.add("active");
      document.getElementById("mapSatBtn")?.classList.remove("active");
      window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    });
    document.getElementById("mapSatBtn")?.addEventListener("click", (e) => {
      window.CrisisMap.setBasemap("satellite");
      e.target.classList.add("active");
      document.getElementById("mapStreetBtn")?.classList.remove("active");
      window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    });
    document.getElementById("toggleLabelsBtn")?.addEventListener("click", (e) => {
      const on = window.CrisisMap.toggleLabels();
      e.target.classList.toggle("active", on);
      window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    });
    document.getElementById("toggleDepotsBtn")?.addEventListener("click", (e) => {
      const on = window.CrisisMap.toggleDepots();
      e.target.classList.toggle("active", on);
      window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    });
    document.getElementById("toggleZonesBtn")?.addEventListener("click", (e) => {
      const on = window.CrisisMap.toggleZones();
      e.target.classList.toggle("active", on);
      window.CrisisMap.render(state.incidents, state.selectedIncidentId, state.resources);
    });
    document.getElementById("pickCoordsBtn")?.addEventListener("click", () => {
      switchView("dashboard");
      window.CrisisMap.setPickMode(true);
      showToast("Click on the Mumbai map to select coordinates.", "info");
    });
    document.getElementById("cancelPickBtn")?.addEventListener("click", () => window.CrisisMap.setPickMode(false));

    // Add Incident form & live risk preview
    document.getElementById("addIncidentForm")?.addEventListener("submit", handleAddIncident);
    ["incType", "incAffected", "incDesc"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateFormRiskPreview);
    });
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("incArea").value = btn.dataset.area;
        document.getElementById("incLat").value = btn.dataset.lat;
        document.getElementById("incLng").value = btn.dataset.lng;
        showToast(`Loaded coordinates for ${btn.dataset.area}.`, "info");
      });
    });

    // Priority table inspect button
    document.getElementById("priorityTableBody")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-inspect-incident]");
      if (btn) {
        switchView("dashboard");
        selectIncident(btn.dataset.inspectIncident, true);
      }
    });

    // Dialog close buttons
    document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.closeDialog)?.close();
      });
    });

    // Resource management dialogs
    document.getElementById("openAddResourceBtn")?.addEventListener("click", () => {
      document.getElementById("addResourceError").classList.add("hidden");
      document.getElementById("addResourceDialog").showModal();
    });

    document.getElementById("addResourceForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("addResourceError");
      errBox.classList.add("hidden");
      const fd = new FormData(e.target);
      const data = {
        name: String(fd.get("name") || "").trim(),
        category: String(fd.get("category")),
        unit: String(fd.get("unit") || "").trim(),
        total_quantity: Number(fd.get("total_quantity")),
        available_quantity: Number(fd.get("available_quantity")),
        low_stock_threshold: Number(fd.get("low_stock_threshold")),
        location: String(fd.get("location") || "").trim()
      };
      if (!data.name || !data.unit || !data.location || data.available_quantity > data.total_quantity) {
        errBox.textContent = "Check required fields and ensure available quantity ≤ total quantity.";
        errBox.classList.remove("hidden");
        return;
      }
      try {
        if (window.CrisisAPI.isOnline()) {
          await window.CrisisAPI.createResource(data);
          await loadAllData();
        } else {
          state.resources.push({ id: Date.now(), ...data, is_low_stock: data.available_quantity <= data.low_stock_threshold });
          addTimelineEntry("resource", `Added new resource: ${data.name} (${data.available_quantity} ${data.unit}).`);
          renderAll();
        }
        e.target.reset();
        document.getElementById("addResourceDialog").close();
        showToast("Resource added successfully.", "success");
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      }
    });

    document.getElementById("resourceTableBody")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-edit-resource]");
      if (!btn) return;
      const res = state.resources.find((r) => r.id === Number(btn.dataset.editResource));
      if (!res) return;
      const form = document.getElementById("editResourceForm");
      document.getElementById("editResourceTitle").textContent = `Update — ${res.name}`;
      form.id.value = res.id;
      form.total_quantity.value = res.total_quantity;
      form.available_quantity.value = res.available_quantity;
      form.low_stock_threshold.value = res.low_stock_threshold;
      form.location.value = res.location;
      document.getElementById("editResourceError").classList.add("hidden");
      document.getElementById("editResourceDialog").showModal();
    });

    document.getElementById("editResourceForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("editResourceError");
      errBox.classList.add("hidden");
      const fd = new FormData(e.target);
      const id = Number(fd.get("id"));
      const data = {
        total_quantity: Number(fd.get("total_quantity")),
        available_quantity: Number(fd.get("available_quantity")),
        low_stock_threshold: Number(fd.get("low_stock_threshold")),
        location: String(fd.get("location") || "").trim()
      };
      if (data.available_quantity < 0 || data.available_quantity > data.total_quantity) {
        errBox.textContent = "Available quantity must be between 0 and total quantity.";
        errBox.classList.remove("hidden");
        return;
      }
      try {
        if (window.CrisisAPI.isOnline()) {
          await window.CrisisAPI.updateResource(id, data);
          await loadAllData();
        } else {
          const res = state.resources.find((r) => r.id === id);
          if (res) {
            Object.assign(res, data);
            recalcResourceFlags();
            addTimelineEntry("resource", `Updated stock for ${res.name}: ${res.available_quantity}/${res.total_quantity} ${res.unit}.`);
          }
          renderAll();
        }
        document.getElementById("editResourceDialog").close();
        showToast("Resource stock updated.", "success");
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      }
    });

    document.getElementById("openAllocateBtn")?.addEventListener("click", () => {
      populateAllocateSelects();
      document.getElementById("allocateError").classList.add("hidden");
      document.getElementById("allocateDialog").showModal();
    });

    document.getElementById("allocateForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("allocateError");
      errBox.classList.add("hidden");
      const fd = new FormData(e.target);
      const payload = {
        incident_id: Number(fd.get("incident_id")),
        resource_id: Number(fd.get("resource_id")),
        quantity: Number(fd.get("quantity")),
        allocated_by: String(fd.get("allocated_by") || "Control Room Officer").trim(),
        notes: String(fd.get("notes") || "").trim()
      };
      if (payload.quantity <= 0) {
        errBox.textContent = "Quantity must be greater than zero.";
        errBox.classList.remove("hidden");
        return;
      }
      try {
        if (window.CrisisAPI.isOnline()) {
          await window.CrisisAPI.allocateResource(payload);
          await loadAllData();
        } else {
          const res = state.resources.find((r) => r.id === payload.resource_id);
          const inc = state.incidents.find((i) => i.id === payload.incident_id);
          if (!res || res.available_quantity < payload.quantity) {
            errBox.textContent = "Insufficient available stock.";
            errBox.classList.remove("hidden");
            return;
          }
          res.available_quantity -= payload.quantity;
          recalcResourceFlags();
          state.allocations.unshift({
            id: Date.now(),
            incident_id: inc.id,
            incident_title: inc.title,
            resource_id: res.id,
            resource_name: res.name,
            unit: res.unit,
            quantity_allocated: payload.quantity,
            allocated_by: payload.allocated_by,
            notes: payload.notes || "Manual authority dispatch",
            allocated_at: new Date().toISOString()
          });
          addTimelineEntry("approval", `Manual dispatch: ${payload.quantity} ${res.unit} ${res.name} → ${inc.area}.`);
          renderAll();
        }
        document.getElementById("allocateDialog").close();
        showToast("Resources allocated & logged.", "success");
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      }
    });

    // Report view buttons
    document.getElementById("refreshReportBtn")?.addEventListener("click", refreshReportPreview);
    document.getElementById("downloadPdfBtn")?.addEventListener("click", () => {
      if (window.CrisisAPI.isOnline()) {
        window.location.href = window.CrisisAPI.reportPdfUrl();
        showToast("Generating PDF crisis report...", "info");
      } else {
        window.print();
        showToast("Connect Flask backend for styled PDF export (opened print preview).", "warning");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    startClock();
    window.CrisisMap.init({
      onSelectIncident: (id) => selectIncident(id, false),
      onPickCoords: (lat, lng) => {
        document.getElementById("incLat").value = lat;
        document.getElementById("incLng").value = lng;
        switchView("add-incident");
        showToast(`Coordinates set: ${lat}, ${lng}`, "success");
      }
    });
    bindEvents();
    await loadAllData();
  });
})();
