/**
 * Clean REST API client for the Flask backend.
 * Automatically detects whether the Flask API (/api/health) is reachable.
 * If opened standalone (e.g., Phase 1 preview without Flask), it gracefully
 * falls back to in-browser mock state so the UI stays 100% interactive.
 */
window.CrisisAPI = (() => {
  let backendOnline = false;
  let healthInfo = { db_mode: "mock", ai_mode: "fallback" };

  async function request(path, options = {}) {
    const config = {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options
    };
    const res = await fetch(path, config);
    const contentType = res.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await res.json() : null;

    if (!res.ok) {
      const msg = (payload && payload.error) || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return payload;
  }

  async function checkHealth() {
    if (window.location.protocol === "file:") {
      backendOnline = false;
      return healthInfo;
    }
    try {
      const info = await request("/api/health");
      backendOnline = true;
      healthInfo = info;
      return info;
    } catch {
      backendOnline = false;
      healthInfo = { db_mode: "mock", ai_mode: "fallback" };
      return healthInfo;
    }
  }

  return {
    isOnline: () => backendOnline,
    getHealthInfo: () => healthInfo,
    checkHealth,
    getDashboard: () => request("/api/dashboard"),
    getIncidents: (severity = "All") => {
      const qs = severity && severity !== "All" ? `?severity=${encodeURIComponent(severity)}` : "";
      return request(`/api/incidents${qs}`);
    },
    getIncident: (id) => request(`/api/incidents/${id}`),
    createIncident: (data) => request("/api/incidents", { method: "POST", body: JSON.stringify(data) }),
    updateIncidentStatus: (id, status) =>
      request(`/api/incidents/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    analyzeIncident: (id) => request(`/api/incidents/${id}/analyze`, { method: "POST" }),
    approveAction: (actionId, approvedBy = "Control Room Officer") =>
      request(`/api/actions/${actionId}/approve`, {
        method: "POST",
        body: JSON.stringify({ approved_by: approvedBy })
      }),
    rejectAction: (actionId, rejectedBy = "Control Room Officer") =>
      request(`/api/actions/${actionId}/reject`, {
        method: "POST",
        body: JSON.stringify({ rejected_by: rejectedBy })
      }),
    getResources: () => request("/api/resources"),
    createResource: (data) => request("/api/resources", { method: "POST", body: JSON.stringify(data) }),
    updateResource: (id, data) => request(`/api/resources/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    allocateResource: (data) =>
      request("/api/resources/allocate", { method: "POST", body: JSON.stringify(data) }),
    getAllocations: () => request("/api/resources/allocations"),
    getPriorities: () => request("/api/priorities"),
    getTimeline: () => request("/api/timeline"),
    getReportPreview: () => request("/api/reports/preview"),
    getPlan: (qs = "") => request(`/api/planner/plan${qs}`),
    getPlannerCompare: (qs = "") => request(`/api/planner/compare${qs}`),
    getPlannerScenarios: () => request("/api/planner/scenarios"),
    reportPdfUrl: () => "/api/reports/crisis-pdf"
  };
})();
