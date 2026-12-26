/**
 * Leaflet.js rich interactive Mumbai Command Map module.
 * Features:
 * - Crisp OpenStreetMap Street tiles (default) + Esri Satellite basemap toggle
 * - Disaster-type icon pins with High-risk radar pulse & floating area labels
 * - Dual-ring hazard zones for High-risk incidents
 * - Relief staging depot markers with low-stock indicator
 * - Animated nearest-depot dispatch route lines for the selected incident
 * - Live summary HUD & cursor coordinate readout
 */
window.CrisisMap = (() => {
  const MUMBAI_CENTER = [19.076, 72.8777];
  const DEFAULT_ZOOM = 12;

  // Matches Mumbai depots seeded in schema.sql / db.py
  const RELIEF_DEPOTS = [
    { name: "BMC Central Depot, Byculla", category: "Food", icon: "F", lat: 18.9756, lng: 72.8331 },
    { name: "Bhandup Filtration Hub", category: "Water", icon: "W", lat: 19.1511, lng: 72.931 },
    { name: "KEM Hospital Reserve", category: "Medicines", icon: "M", lat: 19.0028, lng: 72.8419 },
    { name: "Andheri Rescue Staging", category: "Rescue Teams", icon: "R", lat: 19.1136, lng: 72.8697 },
    { name: "Dadar Fleet Yard", category: "Vehicles", icon: "V", lat: 19.0195, lng: 72.8432 }
  ];

  let map = null;
  let streetLayer = null;
  let satelliteLayer = null;
  let satelliteLabels = null;
  let zoneLayer = null;
  let routeLayer = null;
  let depotLayer = null;
  let markerLayer = null;
  let pickMarker = null;

  let basemapMode = "street";
  let zonesVisible = true;
  let depotsVisible = true;
  let labelsVisible = true;
  let pickMode = false;
  let hasAutoFitted = false;
  let lastBounds = null;
  let onSelectCallback = null;
  let onPickCoordsCallback = null;

  function disasterIcon(type) {
    const mapIcons = {
      Flood: "🌊",
      Fire: "🔥",
      Earthquake: "🌎",
      Landslide: "⛰️",
      Cyclone: "🌀",
      "Gas Leak": "⚠️"
    };
    return mapIcons[type] || "🚨";
  }

  function severityColor(severity) {
    if (severity === "High") return "#dc2626";
    if (severity === "Medium") return "#d97706";
    return "#16a34a";
  }

  function zoneRadius(incident) {
    const base = incident.severity === "High" ? 1150 : incident.severity === "Medium" ? 800 : 520;
    const extra = Math.min(700, (Number(incident.people_affected) || 0) * 0.7);
    return base + extra;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function updateHud(incidents) {
    const active = incidents.filter((i) => i.status !== "Resolved");
    const high = active.filter((i) => i.severity === "High").length;
    const affected = active.reduce((s, i) => s + (Number(i.people_affected) || 0), 0);
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    set("hudSites", active.length);
    set("hudAffected", affected.toLocaleString());
    set("hudHigh", high);
  }

  function init({ onSelectIncident, onPickCoords }) {
    onSelectCallback = onSelectIncident;
    onPickCoordsCallback = onPickCoords;

    const container = document.getElementById("crisisMap");
    if (!container) return;

    if (typeof window.L === "undefined") {
      container.innerHTML = `
        <div class="map-offline-fallback">
          <div>
            <strong>Interactive Map Unavailable Offline</strong><br />
            <span class="small muted-text">Connect to the internet to load OpenStreetMap / Leaflet tiles.<br/>All incident markers &amp; coordinates remain active in the feed.</span>
          </div>
        </div>`;
      return;
    }

    map = L.map("crisisMap", {
      center: MUMBAI_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 10,
      maxZoom: 19,
      zoomSnap: 0.5,
      zoomControl: true
    });

    streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(map);

    satelliteLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri &mdash; World Imagery"
      }
    );

    satelliteLabels = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19 }
    );

    zoneLayer = L.layerGroup().addTo(map);
    routeLayer = L.layerGroup().addTo(map);
    depotLayer = L.layerGroup().addTo(map);
    markerLayer = L.layerGroup().addTo(map);

    // Live cursor coordinate readout
    const coordsEl = document.getElementById("mapCoords");
    map.on("mousemove", (e) => {
      if (!coordsEl) return;
      const latDir = e.latlng.lat >= 0 ? "N" : "S";
      const lngDir = e.latlng.lng >= 0 ? "E" : "W";
      coordsEl.textContent = `${Math.abs(e.latlng.lat).toFixed(4)}° ${latDir}, ${Math.abs(e.latlng.lng).toFixed(4)}° ${lngDir}`;
    });

    // Coordinate pick mode
    map.on("click", (e) => {
      if (!pickMode) return;
      const lat = Number(e.latlng.lat.toFixed(4));
      const lng = Number(e.latlng.lng.toFixed(4));
      setPickMode(false);
      if (pickMarker) map.removeLayer(pickMarker);
      pickMarker = L.circleMarker([lat, lng], {
        radius: 8,
        color: "#0284c7",
        weight: 2.5,
        fillColor: "#38bdf8",
        fillOpacity: 0.35
      }).addTo(map);
      if (onPickCoordsCallback) onPickCoordsCallback(lat, lng);
    });
  }

  function render(incidents, selectedId, resources = []) {
    updateHud(incidents);
    if (!map || !markerLayer || !zoneLayer || !depotLayer || !routeLayer) return;

    zoneLayer.clearLayers();
    routeLayer.clearLayers();
    depotLayer.clearLayers();
    markerLayer.clearLayers();

    const coords = [];
    const esc = (v) => (window.escapeHtml ? window.escapeHtml(v) : String(v ?? ""));

    // Build lookup for low-stock status per resource category
    const lowStockCategories = new Set(
      (resources || []).filter((r) => r.is_low_stock).map((r) => r.category)
    );
    const resByCategory = {};
    (resources || []).forEach((r) => {
      resByCategory[r.category] = r;
    });

    // 1. Relief Depots
    if (depotsVisible) {
      RELIEF_DEPOTS.forEach((d) => {
        const isLow = lowStockCategories.has(d.category);
        const res = resByCategory[d.category];
        const stockText = res
          ? `${Number(res.available_quantity).toLocaleString()} / ${Number(res.total_quantity).toLocaleString()} ${esc(res.unit)}`
          : "Active staging point";

        const depotIcon = L.divIcon({
          className: "",
          html: `<div class="depot-pin ${isLow ? "low-stock" : ""}" title="${esc(d.name)}">${d.icon}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        L.marker([d.lat, d.lng], { icon: depotIcon, zIndexOffset: 200 })
          .bindPopup(`
            <div class="map-popup">
              <div class="map-popup-head">
                <span class="badge ${isLow ? "badge-high" : "badge-info"}">${isLow ? "LOW STOCK" : "DEPOT"}</span>
                <span class="mono small muted-text">${esc(d.category)}</span>
              </div>
              <h4>${esc(d.name)}</h4>
              <p>Available: <strong>${stockText}</strong></p>
            </div>
          `)
          .addTo(depotLayer);
      });
    }

    // 2. Incidents & Risk Zones
    let selectedIncident = null;
    incidents.forEach((inc) => {
      const lat = Number(inc.latitude);
      const lng = Number(inc.longitude);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;
      coords.push([lat, lng]);

      const sevKey = (inc.severity || "Low").toLowerCase();
      const color = severityColor(inc.severity);
      const isSelected = inc.id === selectedId;
      if (isSelected) selectedIncident = inc;

      if (zonesVisible) {
        const radius = zoneRadius(inc);
        // Outer soft impact ring
        L.circle([lat, lng], {
          radius,
          color,
          opacity: isSelected ? 0.8 : 0.55,
          weight: isSelected ? 2 : 1.25,
          dashArray: "5 5",
          fillColor: color,
          fillOpacity: isSelected ? 0.2 : 0.12
        }).addTo(zoneLayer);

        // Inner intense hazard core for High-risk incidents
        if (inc.severity === "High") {
          L.circle([lat, lng], {
            radius: Math.round(radius * 0.42),
            color,
            opacity: 0.45,
            weight: 1,
            fillColor: color,
            fillOpacity: isSelected ? 0.26 : 0.16
          }).addTo(zoneLayer);
        }
      }

      const iconHtml = disasterIcon(inc.incident_type);
      const labelHtml = labelsVisible
        ? `<span class="pin-label">${esc(inc.area)} &middot; ${Number(inc.people_affected || 0).toLocaleString()}</span>`
        : "";

      const pinIcon = L.divIcon({
        className: "",
        html: `
          <div class="crisis-pin ${sevKey} ${isSelected ? "selected" : ""}">
            <div class="pin-ring">${iconHtml}</div>
            ${labelHtml}
          </div>
        `,
        iconSize: [120, labelsVisible ? 52 : 34],
        iconAnchor: [60, 17]
      });

      const marker = L.marker([lat, lng], {
        icon: pinIcon,
        zIndexOffset: isSelected ? 1000 : inc.severity === "High" ? 700 : 400
      }).addTo(markerLayer);

      const popupEl = document.createElement("div");
      popupEl.className = "map-popup";
      popupEl.innerHTML = `
        <div class="map-popup-head">
          <span class="badge badge-${sevKey}">${esc(inc.severity)} RISK</span>
          <span class="mono small muted-text">P: ${inc.priority_score ?? 0}/100</span>
        </div>
        <h4>${iconHtml} ${esc(inc.title)}</h4>
        <p><strong>${esc(inc.incident_type)}</strong> &middot; ${esc(inc.area)} &middot; ${esc(inc.status || "Active")}</p>
        <p>People affected: <strong>${Number(inc.people_affected || 0).toLocaleString()}</strong></p>
        <p class="map-popup-reason">${esc(inc.risk_reason || "Assessed by crisis engine.")}</p>
        <button type="button" class="map-popup-btn">Focus &amp; Analyze</button>
      `;
      popupEl.querySelector(".map-popup-btn")?.addEventListener("click", () => {
        if (onSelectCallback) onSelectCallback(inc.id);
        focusIncident(inc);
      });

      marker.bindPopup(popupEl, { offset: [0, -10] });
      marker.on("click", () => {
        if (onSelectCallback) onSelectCallback(inc.id);
      });
    });

    // 3. Nearest 2 Depot Dispatch Route Lines for Selected Incident
    if (selectedIncident && depotsVisible) {
      const sLat = Number(selectedIncident.latitude);
      const sLng = Number(selectedIncident.longitude);
      const nearest = RELIEF_DEPOTS.map((d) => ({
        ...d,
        distKm: haversineKm(sLat, sLng, d.lat, d.lng)
      }))
        .sort((a, b) => a.distKm - b.distKm)
        .slice(0, 2);

      nearest.forEach((d) => {
        L.polyline(
          [
            [d.lat, d.lng],
            [sLat, sLng]
          ],
          {
            color: basemapMode === "satellite" ? "#38bdf8" : "#0284c7",
            weight: 2.2,
            opacity: 0.85,
            dashArray: "6 6",
            className: "dispatch-route-line"
          }
        )
          .bindTooltip(`${d.category} · ${d.distKm.toFixed(1)} km`, {
            permanent: true,
            direction: "center",
            className: "route-distance-tip"
          })
          .addTo(routeLayer);
      });
    }

    if (coords.length > 0) {
      lastBounds = L.latLngBounds(coords);
      if (!hasAutoFitted) {
        map.fitBounds(lastBounds, { padding: [54, 54], maxZoom: 12.5 });
        hasAutoFitted = true;
      }
    }
  }

  function setBasemap(mode) {
    if (!map || basemapMode === mode) return;
    basemapMode = mode;
    const stage = document.getElementById("mapStage");

    if (mode === "satellite") {
      if (map.hasLayer(streetLayer)) map.removeLayer(streetLayer);
      satelliteLayer.addTo(map);
      satelliteLabels.addTo(map);
      stage?.classList.add("map-mode-satellite");
    } else {
      if (map.hasLayer(satelliteLayer)) map.removeLayer(satelliteLayer);
      if (map.hasLayer(satelliteLabels)) map.removeLayer(satelliteLabels);
      streetLayer.addTo(map);
      stage?.classList.remove("map-mode-satellite");
    }
  }

  function focusIncident(incident) {
    if (!map || !incident) return;
    map.flyTo([Number(incident.latitude), Number(incident.longitude)], 13.5, {
      duration: 0.65
    });
  }

  function resetView() {
    if (!map) return;
    if (lastBounds) {
      map.flyToBounds(lastBounds, { padding: [54, 54], maxZoom: 12.5, duration: 0.55 });
    } else {
      map.flyTo(MUMBAI_CENTER, DEFAULT_ZOOM, { duration: 0.55 });
    }
  }

  function toggleZones() {
    zonesVisible = !zonesVisible;
    return zonesVisible;
  }

  function toggleDepots() {
    depotsVisible = !depotsVisible;
    return depotsVisible;
  }

  function toggleLabels() {
    labelsVisible = !labelsVisible;
    return labelsVisible;
  }

  function setPickMode(enabled) {
    pickMode = Boolean(enabled);
    const banner = document.getElementById("mapPickBanner");
    if (banner) banner.classList.toggle("hidden", !pickMode);
    if (map) {
      map.getContainer().style.cursor = pickMode ? "crosshair" : "";
    }
  }

  function invalidate() {
    if (map) setTimeout(() => map.invalidateSize(), 120);
  }

  return {
    init,
    render,
    setBasemap,
    focusIncident,
    resetView,
    toggleZones,
    toggleDepots,
    toggleLabels,
    setPickMode,
    invalidate
  };
})();
