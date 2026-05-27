const CONFIG = {
  sheetId: "1fnblkegwdQ5qQ_QjubY_feM_QnattW_GjrX392YHQ6A",
  gid: "1009787856",
  apiKey: "",
  useGviz: true,
  publishedCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQL8jJSWeJIB09NOKBMzfHm8Nr5uxVJDPY2ObMMI4kSDrxVfO6HmvLm59dKjJMO5iMycnhxsK1ToUWL/pub?output=csv",
  headerOverrides: {
    date: "Marca temporal",
    resource: "Angel",
    shift: "TIPO",
    service: "TIPO DE TRASLADO",
    site: "NOMBRE DEL AREA",
    client: "DirecciÃ³n de correo electrÃ³nico",
    status: "TIPO"
  }
};

const STATE = {
  rawRows: [],
  rows: [],
  headers: [],
  mapping: {},
  charts: {}
};

const ui = {
  lastUpdated: document.getElementById("last-updated"),
  rowCount: document.getElementById("row-count"),
  configStatus: document.getElementById("config-status"),
  filters: {
    startDate: document.getElementById("filter-start-date"),
    startTime: document.getElementById("filter-start-time"),
    endDate: document.getElementById("filter-end-date"),
    endTime: document.getElementById("filter-end-time"),
    resource: document.getElementById("filter-resource"),
    shift: document.getElementById("filter-shift"),
    service: document.getElementById("filter-service"),
    site: document.getElementById("filter-site"),
    status: document.getElementById("filter-status")
  },
  applyFilters: document.getElementById("apply-filters"),
  resetFilters: document.getElementById("reset-filters"),
  filterSummary: document.getElementById("filter-summary"),
  toggleFilters: document.getElementById("toggle-filters"),
  kpis: document.getElementById("kpis"),
  productivityTable: document.getElementById("productivity-table"),
  productivityRanking: document.getElementById("productivity-ranking"),
  timeSummary: document.getElementById("time-summary"),
  heatmap: document.getElementById("heatmap"),
  insights: document.getElementById("insights"),
  extraReports: document.getElementById("extra-reports"),
  alerts: {
    productividad: document.getElementById("alerts-productividad"),
    tiempos: document.getElementById("alerts-tiempos"),
    cumplimiento: document.getElementById("alerts-cumplimiento"),
    ejecutivo: document.getElementById("alerts-ejecutivo"),
    insights: document.getElementById("alerts-insights"),
    informes: document.getElementById("alerts-informes")
  },
  exportPdf: document.getElementById("export-pdf"),
  exportExcel: document.getElementById("export-excel"),
  exportImage: document.getElementById("export-image")
};

const navButtons = Array.from(document.querySelectorAll(".nav-btn"));
const pages = Array.from(document.querySelectorAll(".page"));

const themePalette = {
  accent: "#f07830",
  accentSoft: "rgba(240,120,48,0.15)",
  accentStrong: "#e86820",
  textPrimary: "#1a1a1a",
  textMuted: "#6b6b6b",
  border: "#e8e6e1",
  chartBackground: "rgba(240,120,48,0.08)"
};

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "bottom",
      labels: { color: themePalette.textPrimary }
    }
  },
  scales: {
    x: {
      ticks: { color: themePalette.textMuted },
      grid: { color: themePalette.border }
    },
    y: {
      ticks: { color: themePalette.textMuted },
      grid: { color: themePalette.border }
    }
  }
};

if (window.Chart) {
  Chart.defaults.font.family = "DM Sans, sans-serif";
  Chart.defaults.color = themePalette.textPrimary;
  Chart.defaults.borderColor = themePalette.border;
}


function setStatus(message, isError = false) {
  ui.configStatus.textContent = message;
  ui.configStatus.style.color = isError ? "#c8574f" : "#657083";
}

function resizeCharts() {
  Object.values(STATE.charts).forEach((chart) => {
    if (chart) chart.resize();
  });
}

function showPage(target) {
  pages.forEach((page) => {
    page.classList.toggle("page--active", page.dataset.page === target);
  });
  navButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.page === target);
  });
  if (STATE.rows.length) {
    setTimeout(() => {
      renderAll();
      resizeCharts();
    }, 80);
    return;
  }
  setTimeout(resizeCharts, 120);
}

function buildUrl() {
  if (CONFIG.publishedCsvUrl) {
    return CONFIG.publishedCsvUrl;
  }
  if (CONFIG.useGviz) {
    return `https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:csv&gid=${CONFIG.gid}`;
  }
  if (CONFIG.apiKey) {
    return `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.sheetId}/values/${CONFIG.gid}?key=${CONFIG.apiKey}`;
  }
  return `https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/export?format=csv&gid=${CONFIG.gid}`;
}

async function fetchSheet() {
  try {
    const response = await fetch(buildUrl());
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    return text;
  } catch (error) {
    setStatus("No se pudo acceder al Sheet. Publica el archivo o configura API Key.", true);
    throw error;
  }
}

function parseCsv(text) {
  const rows = [];
  let current = [];
  let value = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      current.push(value);
      value = "";
    } else if (char === "\n" && !inQuotes) {
      current.push(value);
      rows.push(current);
      current = [];
      value = "";
    } else if (char === "\r") {
      continue;
    } else {
      value += char;
    }
  }
  if (value.length || current.length) {
    current.push(value);
    rows.push(current);
  }
  return rows.map((row) => row.map((cell) => cell.trim()));
}

function normalizeHeader(header) {
  return header
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function detectMapping(headers) {
  const mapping = {};
  const normalized = headers.map(normalizeHeader);

  const applyOverride = (key) => {
    const override = CONFIG.headerOverrides?.[key];
    if (override && headers.includes(override)) {
      mapping[key] = override;
      return true;
    }
    return false;
  };

  const pick = (keys) => {
    const index = normalized.findIndex((h) => keys.some((k) => h.includes(k)));
    return index >= 0 ? headers[index] : null;
  };

  if (!applyOverride("date")) mapping.date = pick(["marca temporal", "fecha", "date", "dia"]);
  if (!applyOverride("startTime")) mapping.startTime = pick(["hora inicio", "inicio", "start"]);
  if (!applyOverride("endTime")) mapping.endTime = pick(["hora fin", "fin", "end", "cierre"]);
  if (!applyOverride("resource")) mapping.resource = pick([
    "angel",
    "cedula",
    "recurso",
    "responsable",
    "tecnico",
    "agente",
    "usuario"
  ]);
  if (!applyOverride("service")) mapping.service = pick(["tipo de traslado", "servicio", "procedimiento", "tipo"]);
  if (!applyOverride("status")) mapping.status = pick(["estado", "status", "situacion"]);
  if (!applyOverride("shift")) mapping.shift = pick(["turno", "jornada", "shift", "tipo"]);
  if (!applyOverride("client")) mapping.client = pick([
    "direccion de correo electronico",
    "direcciã³n de correo electrã³nico",
    "cliente",
    "paciente",
    "usuario",
    "empresa"
  ]);
  if (!applyOverride("site")) mapping.site = pick(["nombre del area", "sede", "ubicacion", "site", "clinica", "centro"]);
  if (!applyOverride("duration")) mapping.duration = pick(["duracion", "tiempo", "minutos", "mins", "dur"]);
  if (!applyOverride("sla")) mapping.sla = pick(["sla", "objetivo", "limite", "compromiso", "max"]);

  return mapping;
}

function coerceNumber(value) {
  const num = Number(String(value).replace(/[^0-9.,-]/g, "").replace(",", "."));
  return Number.isFinite(num) ? num : null;
}

function parseDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const asDate = new Date(raw);
  if (!Number.isNaN(asDate.getTime())) return asDate;
  const [datePart, timePart] = raw.split(" ");
  const parts = datePart.split("/").map((p) => p.trim());
  if (parts.length === 3) {
    const [d, m, y] = parts.map((p) => Number(p));
    if (y && m && d) {
      if (timePart) {
        const time = parseTime(timePart);
        if (time) return new Date(y, m - 1, d, time.hours, time.minutes, 0);
      }
      return new Date(y, m - 1, d);
    }
  }
  return null;
}

function parseTime(value) {
  if (!value) return null;
  const match = String(value).match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

function buildDateTime(row, mapping) {
  const dateValue = mapping.date ? row[mapping.date] : null;
  const date = parseDate(dateValue);
  const timeValue = mapping.startTime ? row[mapping.startTime] : null;
  const time = parseTime(timeValue);
  if (!date) return null;
  if (!time) return date;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.hours, time.minutes, 0);
}

function buildEndDateTime(row, mapping, startDate) {
  const endTimeValue = mapping.endTime ? row[mapping.endTime] : null;
  const endTime = parseTime(endTimeValue);
  if (startDate && endTime) {
    return new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), endTime.hours, endTime.minutes, 0);
  }
  return null;
}

function mapRows(rows, headers, mapping) {
  const data = rows.map((row) => {
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = row[idx] ?? "";
    });
    const start = buildDateTime(obj, mapping);
    const end = buildEndDateTime(obj, mapping, start) || start;
    const durationValue = mapping.duration ? coerceNumber(obj[mapping.duration]) : null;
    const derivedDuration = start && end && end > start ? (end - start) / 60000 : null;
    const duration = durationValue != null ? durationValue : derivedDuration;
    return {
      ...obj,
      __start: start,
      __end: end,
      __duration: duration,
      __resource: mapping.resource ? obj[mapping.resource] : "Sin recurso",
      __service: mapping.service ? obj[mapping.service] : "Sin servicio",
      __status: mapping.status ? obj[mapping.status] : "Sin estado",
      __shift: mapping.shift ? obj[mapping.shift] : "Sin turno",
      __client: mapping.client ? obj[mapping.client] : "Sin cliente",
      __site: mapping.site ? obj[mapping.site] : "Sin sede"
    };
  });
  return data;
}

function uniqueValues(rows, key) {
  return Array.from(new Set(rows.map((row) => row[key]).filter((v) => v && String(v).trim().length))).sort();
}

function fillSelect(select, values) {
  select.innerHTML = "";
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "Todos";
  select.appendChild(all);
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function applyFilters() {
  const startDate = ui.filters.startDate.value ? new Date(ui.filters.startDate.value) : null;
  const endDate = ui.filters.endDate.value ? new Date(ui.filters.endDate.value) : null;
  const startTime = parseTime(ui.filters.startTime.value);
  const endTime = parseTime(ui.filters.endTime.value);

  const start = startDate && startTime
    ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), startTime.hours, startTime.minutes, 0)
    : startDate;
  const end = endDate && endTime
    ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), endTime.hours, endTime.minutes, 0)
    : endDate;

  const { resource, shift, service, site, status } = ui.filters;

  STATE.rows = STATE.rawRows.filter((row) => {
    if (start && row.__start && row.__start < start) return false;
    if (end && row.__start && row.__start > end) return false;
    if (resource.value && row.__resource !== resource.value) return false;
    if (shift.value && row.__shift !== shift.value) return false;
    if (service.value && row.__service !== service.value) return false;
    if (site.value && row.__site !== site.value) return false;
    if (status.value && row.__status !== status.value) return false;
    return true;
  });

  renderAll();
  updateRowCount();
  updateFilterSummary();
}

function updateFilterSummary() {
  const startDate = ui.filters.startDate.value;
  const endDate = ui.filters.endDate.value;
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;

  if (start && end && start.toDateString() === end.toDateString()) {
    ui.filterSummary.textContent = `Mostrando datos del ${start.toLocaleDateString("es-CO")}`;
  } else if (start && end) {
    ui.filterSummary.textContent = `Mostrando datos desde ${start.toLocaleDateString("es-CO")} hasta ${end.toLocaleDateString("es-CO")}`;
  } else if (start) {
    ui.filterSummary.textContent = `Mostrando datos desde ${start.toLocaleDateString("es-CO")}`;
  } else if (end) {
    ui.filterSummary.textContent = `Mostrando datos hasta ${end.toLocaleDateString("es-CO")}`;
  } else {
    ui.filterSummary.textContent = "Mostrando todos los dias";
  }
}

function resetFilters() {
  Object.values(ui.filters).forEach((input) => {
    if (input) input.value = "";
  });
  STATE.rows = [...STATE.rawRows];
  renderAll();
  updateRowCount();
  updateFilterSummary();
}

function updateRowCount() {
  ui.rowCount.textContent = `${STATE.rows.length} registros`;
}

function formatNumber(value) {
  if (value == null || Number.isNaN(value)) return "-";
  return value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
}

function summarizeBy(rows, key) {
  const map = new Map();
  rows.forEach((row) => {
    const label = row[key] || "Sin dato";
    map.set(label, (map.get(label) || 0) + 1);
  });
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
}

function summarizeByDate(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (!row.__start) return;
    const label = row.__start.toLocaleDateString("es-CO");
    map.set(label, (map.get(label) || 0) + 1);
  });
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function summarizeDurationBy(rows, key) {
  const map = new Map();
  rows.forEach((row) => {
    const label = row[key] || "Sin dato";
    if (!map.has(label)) map.set(label, { total: 0, count: 0 });
    if (row.__duration) {
      map.get(label).total += row.__duration;
      map.get(label).count += 1;
    }
  });
  return Array.from(map.entries()).map(([label, { total, count }]) => ({
    label,
    avg: count ? total / count : 0,
    total,
    count
  }));
}

function formatDuration(minutes) {
  if (!minutes && minutes !== 0) return "-";
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs <= 0) return `${mins} min`;
  return `${hrs} h ${mins} min`;
}

function buildProductivityTable(data) {
  const rows = data.map((item) =>
    `<tr><td>${item.label}</td><td>${item.count}</td><td>${formatNumber(item.perDay)}</td><td>${formatNumber(item.perShift)}</td><td>${formatNumber(item.avgDaily)}</td></tr>`
  ).join("");

  ui.productivityTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Recurso</th>
          <th>Servicios</th>
          <th>Servicios / dia</th>
          <th>Servicios / turno</th>
          <th>Promedio diario</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderRanking(items) {
  ui.productivityRanking.innerHTML = items.map((item, index) =>
    `<div class="ranking-item"><span>${index + 1}. ${item.label}</span><strong>${item.count}</strong></div>`
  ).join("");
}

function destroyChart(id) {
  if (STATE.charts[id]) {
    STATE.charts[id].destroy();
  }
}

function renderBarChart(id, labels, data, label) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  STATE.charts[id] = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label,
        data,
        backgroundColor: themePalette.accent,
        borderRadius: 10,
        maxBarThickness: 40
      }]
    },
    options: chartOptions
  });
}

function renderLineChart(id, labels, data, label) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  STATE.charts[id] = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label,
        data,
        borderColor: themePalette.accent,
        backgroundColor: themePalette.accentSoft,
        tension: 0.3,
        fill: true,
        pointRadius: 3,
        pointBackgroundColor: themePalette.accent
      }]
    },
    options: chartOptions
  });
}

function renderDonut(id, labels, data) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  STATE.charts[id] = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: [themePalette.accent, themePalette.yellow, themePalette.red, themePalette.textMuted],
        hoverOffset: 12
      }]
    },
    options: {
      ...chartOptions,
      cutout: "65%"
    }
  });
}

function renderHeatmap(rows) {
  const buckets = Array.from({ length: 12 }, (_, idx) => ({ label: `${idx * 2}:00`, value: 0 }));
  rows.forEach((row) => {
    if (!row.__start) return;
    const hour = row.__start.getHours();
    const bucketIndex = Math.min(11, Math.floor(hour / 2));
    buckets[bucketIndex].value += 1;
  });
  const max = Math.max(...buckets.map((b) => b.value), 1);
  ui.heatmap.innerHTML = buckets.map((bucket) => {
    const opacity = bucket.value / max;
    const color = `rgba(91,139,176,${0.2 + opacity * 0.8})`;
    return `<div class="cell" style="background:${color}">${bucket.label}<br>${bucket.value}</div>`;
  }).join("");
  const legend = document.getElementById("heatmap-legend");
  if (legend) {
    legend.innerHTML = `
      <span>Baja</span>
      <div class="bar"></div>
      <span>Alta (${max})</span>
    `;
  }
}

function renderTrafficLight(rate) {
  const traffic = document.getElementById("compliance-traffic");
  const value = Math.round(rate * 100);
  const lights = [
    { label: "Verde", color: "#3e9b6c", active: value >= 95 },
    { label: "Amarillo", color: "#d9a441", active: value >= 85 && value < 95 },
    { label: "Rojo", color: "#c8574f", active: value < 85 }
  ];
  traffic.innerHTML = lights.map((light) =>
    `<div class="light" style="background:${light.color};opacity:${light.active ? 1 : 0.35}">${light.label}<br>${value}%</div>`
  ).join("");
}

function renderKpis(metrics) {
  ui.kpis.innerHTML = metrics.map((metric) => `
    <div class="kpi">
      <h4>${metric.label}</h4>
      <div class="value">${metric.value}</div>
      <div class="delta">${metric.note}</div>
    </div>
  `).join("");
}

function statusBuckets(rows) {
  const statusLabels = {
    completed: /complet|cerrad|finaliz/i,
    pending: /pend|abiert|en proceso|ingreso/i,
    late: /tarde|fuera|late|over/i
  };
  const counts = { completed: 0, pending: 0, late: 0, other: 0 };
  rows.forEach((row) => {
    const value = String(row.__status || "");
    if (/salida/i.test(value)) {
      counts.completed += 1;
      return;
    }
    if (statusLabels.completed.test(value)) counts.completed += 1;
    else if (statusLabels.pending.test(value)) counts.pending += 1;
    else if (statusLabels.late.test(value)) counts.late += 1;
    else counts.other += 1;
  });
  return counts;
}

function complianceRate(rows) {
  const counts = statusBuckets(rows);
  const total = rows.length || 1;
  return counts.completed / total;
}

function computeProductivity(rows) {
  const byResource = summarizeBy(rows, "__resource");
  const days = new Set(rows.filter((r) => r.__start).map((r) => r.__start.toDateString())).size || 1;
  const byShift = summarizeBy(rows, "__shift");
  const shiftCount = byShift.reduce((acc, item) => acc + item[1], 0) || 1;

  return byResource.map(([label, count]) => ({
    label,
    count,
    perDay: count / days,
    perShift: count / (byShift.length || 1),
    avgDaily: count / days
  }));
}

function computeTimeStats(rows) {
  const durations = rows.map((r) => r.__duration).filter((d) => d != null);
  const total = durations.reduce((acc, d) => acc + d, 0);
  const avg = durations.length ? total / durations.length : 0;
  const max = durations.length ? Math.max(...durations) : 0;
  const min = durations.length ? Math.min(...durations) : 0;
  return { avg, total, max, min };
}

function computeTimeByResource(rows) {
  const map = new Map();
  rows.forEach((row) => {
    const label = row.__resource || "Sin recurso";
    if (!map.has(label)) {
      map.set(label, { total: 0, count: 0, entries: [] });
    }
    const stats = map.get(label);
    stats.entries.push(row);
    if (row.__duration != null && row.__duration > 0) {
      stats.total += row.__duration;
      stats.count += 1;
    }
  });

  return Array.from(map.entries()).map(([label, stats]) => {
    const entries = stats.entries.filter((r) => r.__start).sort((a, b) => a.__start - b.__start);
    const gaps = [];
    for (let i = 1; i < entries.length; i += 1) {
      const prev = entries[i - 1];
      const curr = entries[i];
      const prevTime = prev.__end || prev.__start;
      if (prevTime && curr.__start) {
        const gap = (curr.__start - prevTime) / 60000;
        if (gap > 0) gaps.push(gap);
      }
    }
    const gapTotal = gaps.reduce((acc, g) => acc + g, 0);
    const gapAvg = gaps.length ? gapTotal / gaps.length : 0;
    const avgGap = gaps.length ? gaps.reduce((acc, g) => acc + g, 0) / gaps.length : 0;
    const hasDuration = stats.count > 0;
    const hasGaps = gaps.length > 0;
    return {
      label,
      total: hasDuration ? stats.total : hasGaps ? gapTotal : null,
      avg: hasDuration ? stats.total / stats.count : hasGaps ? gapAvg : null,
      avgGap: hasGaps ? avgGap : null
    };
  }).sort((a, b) => (b.total || 0) - (a.total || 0));
}

function computeIdleTimes(rows) {
  const byResource = new Map();
  rows.forEach((row) => {
    if (!row.__resource || !row.__start) return;
    if (!byResource.has(row.__resource)) byResource.set(row.__resource, []);
    byResource.get(row.__resource).push(row);
  });
  const gaps = [];
  byResource.forEach((entries) => {
    entries.sort((a, b) => a.__start - b.__start);
    for (let i = 1; i < entries.length; i += 1) {
      const prev = entries[i - 1];
      const curr = entries[i];
      const prevTime = prev.__end || prev.__start;
      if (prevTime && curr.__start) {
        const gap = (curr.__start - prevTime) / 60000;
        if (gap > 0) gaps.push(gap);
      }
    }
  });
  const avgGap = gaps.length ? gaps.reduce((acc, g) => acc + g, 0) / gaps.length : 0;
  return { avgGap, gaps };
}

function computeInsights(rows) {
  const insights = [];
  const productivity = summarizeBy(rows, "__resource");
  if (productivity.length >= 3) {
    const low = productivity.slice(-2).map((r) => r[0]).join(", ");
    insights.push(`Recursos con baja utilizacion: ${low}.`);
  }
  const hours = rows.map((r) => r.__start?.getHours()).filter((h) => h != null);
  if (hours.length) {
    const hourCounts = hours.reduce((acc, h) => {
      acc[h] = (acc[h] || 0) + 1;
      return acc;
    }, {});
    const peak = Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0];
    if (peak) insights.push(`Mayor carga operativa alrededor de las ${peak[0]}:00.`);
  }
  const byService = summarizeDurationBy(rows, "__service");
  if (byService.length) {
    const slow = byService.sort((a, b) => b.avg - a.avg)[0];
    if (slow && slow.avg) insights.push(`Servicios con posible cuello de botella: ${slow.label} (promedio ${formatDuration(slow.avg)}).`);
  }
  const idle = computeIdleTimes(rows);
  if (idle.avgGap) insights.push(`Tiempo promedio entre servicios: ${formatDuration(idle.avgGap)}.`);
  if (!insights.length) insights.push("No hay suficientes datos para generar insights.");
  return insights;
}

function suggestExtraReports(headers) {
  const reports = [
    "Informe de ocupacion por recurso",
    "Informe de tiempos muertos",
    "Informe de cumplimiento por turno",
    "Informe de carga operativa",
    "Informe de productividad semanal",
    "Informe de variacion por dia",
    "Informe de servicios acumulados",
    "Informe de eficiencia",
    "Informe de tendencia mensual",
    "Informe de capacidad instalada"
  ];
  const normalized = headers.map(normalizeHeader).join(" ");
  if (!normalized.includes("turno")) reports.splice(reports.indexOf("Informe de cumplimiento por turno"), 1);
  if (!normalized.includes("fecha")) reports.splice(reports.indexOf("Informe de variacion por dia"), 1);
  return reports;
}

function renderExtraReports(reports) {
  ui.extraReports.innerHTML = reports.map((report) => `<div class="report">${report}</div>`).join("");
}

function renderInsights(items) {
  ui.insights.innerHTML = items.map((item) => `<div class="insight">${item}</div>`).join("");
}

function renderAlerts(target, items) {
  const container = ui.alerts[target];
  if (!container) return;
  if (!items.length) {
    container.innerHTML = "<div class=\"alert alert--info\">Sin alertas criticas para este modulo.</div>";
    return;
  }
  container.innerHTML = items.map((item) => `
    <div class="alert alert--${item.level}">
      <span>${item.message}</span>
      <strong>${item.metric || ""}</strong>
    </div>
  `).join("");
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.floor((p / 100) * (sorted.length - 1));
  return sorted[idx];
}

function getDurationSeries(rows, idleGaps) {
  const durations = rows.map((r) => r.__duration).filter((d) => d != null && d > 0);
  if (durations.length) return durations;
  return idleGaps || [];
}

function computeAlerts(rows, productivity, timeStats, idle) {
  const alerts = {
    productividad: [],
    tiempos: [],
    cumplimiento: [],
    ejecutivo: [],
    insights: [],
    informes: []
  };

  if (productivity.length >= 3) {
    const low = productivity.slice(-2).map((p) => p.label).join(", ");
    alerts.productividad.push({
      level: "warn",
      message: `Recursos con productividad baja: ${low}.`,
      metric: `${formatNumber(productivity.slice(-2)[0]?.count || 0)} servicios`
    });
  }

  if (idle.avgGap > 30) {
    alerts.tiempos.push({
      level: "critical",
      message: "Tiempo medio entre servicios supera 30 min.",
      metric: formatDuration(idle.avgGap)
    });
  } else if (idle.avgGap > 15) {
    alerts.tiempos.push({
      level: "warn",
      message: "Tiempo medio entre servicios por encima de 15 min.",
      metric: formatDuration(idle.avgGap)
    });
  }

  const durations = getDurationSeries(rows, idle.gaps);
  const p90 = percentile(durations, 90);
  if (p90 > 25) {
    alerts.tiempos.push({
      level: "warn",
      message: "El 10% mas lento supera 25 min.",
      metric: formatDuration(p90)
    });
  }

  const rate = complianceRate(rows) * 100;
  if (rate < 85) {
    alerts.cumplimiento.push({
      level: "critical",
      message: "Cumplimiento general en rojo.",
      metric: `${formatNumber(rate)}%`
    });
  } else if (rate < 95) {
    alerts.cumplimiento.push({
      level: "warn",
      message: "Cumplimiento general en amarillo.",
      metric: `${formatNumber(rate)}%`
    });
  }

  if (timeStats.max > 40) {
    alerts.ejecutivo.push({
      level: "warn",
      message: "Servicios con duracion maxima elevada.",
      metric: formatDuration(timeStats.max)
    });
  }

  if (rows.length < 20) {
    alerts.insights.push({
      level: "info",
      message: "Pocos registros para insights avanzados.",
      metric: `${rows.length} servicios`
    });
  }

  return alerts;
}

function renderAll() {
  const productivity = computeProductivity(STATE.rows);
  buildProductivityTable(productivity);
  renderRanking(productivity);
  renderBarChart(
    "productivity-bar",
    productivity.map((p) => p.label),
    productivity.map((p) => p.count),
    "Servicios"
  );

  const idle = computeIdleTimes(STATE.rows);
  const durationSeries = getDurationSeries(STATE.rows, idle.gaps);
  const timeStats = computeTimeStats(durationSeries.map((d) => ({ __duration: d })));
  const timeByResource = computeTimeByResource(STATE.rows);
  const alerts = computeAlerts(STATE.rows, productivity, timeStats, idle);

  renderLineChart(
    "timeline-line",
    summarizeByDate(STATE.rows).map((r) => r[0]),
    summarizeByDate(STATE.rows).map((r) => r[1]),
    "Servicios por dia"
  );

  ui.timeSummary.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Recurso</th>
          <th>Tiempo total</th>
          <th>Promedio por servicio</th>
          <th>Tiempo entre servicios</th>
        </tr>
      </thead>
      <tbody>
        ${timeByResource.map((row) => `
          <tr>
            <td>${row.label}</td>
            <td>${formatDuration(row.total)}</td>
            <td>${formatDuration(row.avg)}</td>
            <td>${formatDuration(row.avgGap)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  renderHeatmap(STATE.rows);

  const histogramBins = Array.from({ length: 6 }, (_, i) => ({
    label: `${i * 20}-${i * 20 + 19} min`,
    count: 0
  }));
  durationSeries.forEach((duration) => {
    if (!duration) return;
    const idx = Math.min(5, Math.floor(duration / 20));
    histogramBins[idx].count += 1;
  });
  renderBarChart(
    "duration-hist",
    histogramBins.map((b) => b.label),
    histogramBins.map((b) => b.count),
    "Servicios"
  );

  const status = statusBuckets(STATE.rows);
  renderDonut("compliance-donut", ["Completado", "Pendiente", "Fuera de tiempo", "Otros"], [
    status.completed,
    status.pending,
    status.late,
    status.other
  ]);

  const complianceData = summarizeBy(STATE.rows, "__resource").slice(0, 8).map(([label]) => {
    const subset = STATE.rows.filter((row) => row.__resource === label);
    return [label, Math.round(complianceRate(subset) * 100)];
  });
  renderBarChart(
    "compliance-bar",
    complianceData.map((r) => r[0]),
    complianceData.map((r) => r[1]),
    "% Cumplimiento"
  );

  renderTrafficLight(complianceRate(STATE.rows));

  const shiftCompare = summarizeBy(STATE.rows, "__shift");
  renderBarChart(
    "shift-compare",
    shiftCompare.map((r) => r[0]),
    shiftCompare.map((r) => r[1]),
    "Servicios"
  );

  const dailyTrend = summarizeByDate(STATE.rows);
  renderLineChart(
    "daily-trend",
    dailyTrend.map((r) => r[0]),
    dailyTrend.map((r) => r[1]),
    "Servicios"
  );

  renderKpis([
    { label: "Total servicios", value: formatNumber(STATE.rows.length), note: "" },
    { label: "Tiempo promedio", value: formatDuration(timeStats.avg), note: "" },
    { label: "Recursos activos", value: formatNumber(new Set(STATE.rows.map((r) => r.__resource)).size), note: "" },
    { label: "Servicios por turno", value: formatNumber(shiftCompare.length ? STATE.rows.length / shiftCompare.length : 0), note: "" },
    { label: "Productividad promedio", value: formatNumber(productivity.length ? STATE.rows.length / productivity.length : 0), note: "" },
    { label: "Tiempo maximo", value: formatDuration(timeStats.max), note: "" },
    { label: "Tiempo minimo", value: formatDuration(timeStats.min), note: "" }
  ]);

  renderInsights(computeInsights(STATE.rows));
  renderAlerts("productividad", alerts.productividad);
  renderAlerts("tiempos", alerts.tiempos);
  renderAlerts("cumplimiento", alerts.cumplimiento);
  renderAlerts("ejecutivo", alerts.ejecutivo);
  renderAlerts("insights", alerts.insights);
  renderAlerts("informes", alerts.informes);
}

function hydrateFilters(rows) {
  fillSelect(ui.filters.resource, uniqueValues(rows, "__resource"));
  fillSelect(ui.filters.shift, uniqueValues(rows, "__shift"));
  fillSelect(ui.filters.service, uniqueValues(rows, "__service"));
  fillSelect(ui.filters.site, uniqueValues(rows, "__site"));
  fillSelect(ui.filters.status, uniqueValues(rows, "__status"));
}

async function init() {
  setStatus("Cargando datos…");
  const csv = await fetchSheet();
  const parsed = parseCsv(csv);
  if (!parsed.length) {
    setStatus("No se encontraron datos.", true);
    return;
  }

  const [headerRow, ...dataRows] = parsed;
  STATE.headers = headerRow;
  STATE.mapping = detectMapping(headerRow);

  const mappedRows = dataRows.filter((row) => row.some((cell) => cell !== ""));
  STATE.rawRows = mapRows(mappedRows, headerRow, STATE.mapping);
  STATE.rows = [...STATE.rawRows];

  ui.lastUpdated.textContent = `Actualizado: ${new Date().toLocaleString("es-CO")}`;
  updateRowCount();
  setStatus("Conectado y sincronizado.");

  hydrateFilters(STATE.rows);
  renderExtraReports(suggestExtraReports(headerRow));
  updateFilterSummary();
  renderAll();
  resizeCharts();
  showPage("overview");
}

ui.applyFilters.addEventListener("click", applyFilters);
ui.resetFilters.addEventListener("click", resetFilters);
navButtons.forEach((btn) => {
  btn.addEventListener("click", (event) => {
    event.preventDefault();
    showPage(btn.dataset.page);
  });
});

ui.exportImage.addEventListener("click", async () => {
  const canvas = await html2canvas(document.body, { scale: 2 });
  const link = document.createElement("a");
  link.download = "dashboard.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
});

ui.exportPdf.addEventListener("click", async () => {
  const canvas = await html2canvas(document.body, { scale: 2 });
  const imgData = canvas.toDataURL("image/png");
  const pdf = new window.jspdf.jsPDF({ orientation: "portrait", unit: "px", format: "a4" });
  const ratio = Math.min(pdf.internal.pageSize.getWidth() / canvas.width, pdf.internal.pageSize.getHeight() / canvas.height);
  pdf.addImage(imgData, "PNG", 0, 0, canvas.width * ratio, canvas.height * ratio);
  pdf.save("dashboard.pdf");
});

ui.toggleFilters.addEventListener("click", () => {
  const filtersSection = document.getElementById("filtros");
  const collapsed = filtersSection.classList.toggle("filters--collapsed");
  ui.toggleFilters.textContent = collapsed ? "Mostrar panel" : "Ocultar panel";
});

ui.exportExcel.addEventListener("click", () => {
  const worksheet = XLSX.utils.json_to_sheet(STATE.rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Datos");
  XLSX.writeFile(workbook, "dashboard.xlsx");
});

init().catch(() => {
  // Error is already shown in UI
});
