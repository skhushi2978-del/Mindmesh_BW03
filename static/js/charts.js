/**
 * Chart.js live crisis analytics module.
 */
window.CrisisCharts = (() => {
  let severityChart = null;
  let resourceChart = null;

  function render(incidents, resources) {
    if (typeof window.Chart === "undefined") {
      return;
    }

    // 1. Severity Doughnut Chart
    const sevCounts = { High: 0, Medium: 0, Low: 0 };
    incidents
      .filter((i) => i.status !== "Resolved")
      .forEach((i) => {
        if (sevCounts[i.severity] !== undefined) sevCounts[i.severity] += 1;
      });

    const sevCanvas = document.getElementById("severityChart");
    if (sevCanvas) {
      const data = [sevCounts.High, sevCounts.Medium, sevCounts.Low];
      if (!severityChart) {
        severityChart = new Chart(sevCanvas, {
          type: "doughnut",
          data: {
            labels: ["High", "Medium", "Low"],
            datasets: [
              {
                data,
                backgroundColor: ["#dc2626", "#d97706", "#16a34a"],
                borderColor: "#ffffff",
                borderWidth: 2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",
            plugins: {
              legend: {
                position: "bottom",
                labels: { color: "#475569", boxWidth: 10, font: { size: 10 } }
              }
            }
          }
        });
      } else {
        severityChart.data.datasets[0].data = data;
        severityChart.update();
      }
    }

    // 2. Resource Availability Horizontal Bar Chart
    const resCanvas = document.getElementById("resourceChart");
    if (resCanvas) {
      const labels = resources.slice(0, 6).map((r) => r.category);
      const pcts = resources.slice(0, 6).map((r) => {
        const total = Math.max(1, Number(r.total_quantity) || 1);
        return Math.round(((Number(r.available_quantity) || 0) / total) * 100);
      });
      const colors = resources.slice(0, 6).map((r) => (r.is_low_stock ? "#dc2626" : "#0284c7"));

      if (!resourceChart) {
        resourceChart = new Chart(resCanvas, {
          type: "bar",
          data: {
            labels,
            datasets: [
              {
                label: "Available %",
                data: pcts,
                backgroundColor: colors,
                borderRadius: 4,
                barThickness: 13
              }
            ]
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: {
                min: 0,
                max: 100,
                grid: { color: "rgba(15,23,42,0.07)" },
                ticks: { color: "#64748b", font: { size: 9.5 }, callback: (v) => `${v}%` }
              },
              y: {
                grid: { display: false },
                ticks: { color: "#334155", font: { size: 10 } }
              }
            },
            plugins: {
              legend: { display: false }
            }
          }
        });
      } else {
        resourceChart.data.labels = labels;
        resourceChart.data.datasets[0].data = pcts;
        resourceChart.data.datasets[0].backgroundColor = colors;
        resourceChart.update();
      }
    }
  }

  return { render };
})();
