const nodesState = {
  analyzed: [],
  rawRows: []
};

const els = {
  loadSampleBtn: document.getElementById("loadSampleBtn"),
  analyzeBtn: document.getElementById("analyzeBtn"),
  fileInput: document.getElementById("fileInput"),
  rawCsv: document.getElementById("rawCsv"),
  missionReadiness: document.getElementById("missionReadiness"),
  highRiskCount: document.getElementById("highRiskCount"),
  cdsGapCount: document.getElementById("cdsGapCount"),
  rmfActionCount: document.getElementById("rmfActionCount"),
  readinessBar: document.getElementById("readinessBar"),
  snapshotNarrative: document.getElementById("snapshotNarrative"),
  resultTableBody: document.querySelector("#resultTable tbody"),
  remediationList: document.getElementById("remediationList"),
  exportBriefBtn: document.getElementById("exportBriefBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn")
};

const SAMPLE_PATH = "./data/sample-nodes.csv";
const REQUIRED_COLUMNS = [
  "node_id",
  "mission_area",
  "criticality",
  "os",
  "patch_age_days",
  "open_cat1",
  "open_cat2",
  "stig_compliance_pct",
  "rmf_status",
  "vdi_health",
  "cds_path_verified",
  "last_backup_days",
  "latency_ms",
  "packet_loss_pct"
];

const CRITICALITY_WEIGHTS = {
  low: 1,
  medium: 2,
  high: 3,
  mission: 4
};

function parseCsv(rawCsv) {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV requires at least one header line and one data line.");
  }

  const headers = lines[0].split(",").map((h) => h.trim());
  const missing = REQUIRED_COLUMNS.filter((key) => !headers.includes(key));
  if (missing.length) {
    throw new Error(`Missing required column(s): ${missing.join(", ")}`);
  }

  return lines.slice(1).map((line, idx) => {
    const values = line.split(",").map((v) => v.trim());
    const row = {};
    headers.forEach((header, i) => {
      row[header] = values[i] ?? "";
    });
    row.__line = idx + 2;
    return row;
  });
}

function asNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(value) {
  const normalized = String(value).toLowerCase();
  return normalized === "true" || normalized === "yes" || normalized === "1";
}

function scoreNode(row) {
  const patchAge = asNumber(row.patch_age_days);
  const cat1 = asNumber(row.open_cat1);
  const cat2 = asNumber(row.open_cat2);
  const stig = asNumber(row.stig_compliance_pct);
  const vdi = asNumber(row.vdi_health);
  const backupAge = asNumber(row.last_backup_days);
  const latency = asNumber(row.latency_ms);
  const packetLoss = asNumber(row.packet_loss_pct);
  const cdsVerified = toBool(row.cds_path_verified);

  let risk = 0;
  const reasons = [];

  if (patchAge > 14) {
    const patchPenalty = Math.min(22, (patchAge - 14) * 0.58);
    risk += patchPenalty;
    reasons.push(`Patch age ${patchAge}d`);
  }

  const vulnPenalty = Math.min(30, cat1 * 7 + cat2 * 1.8);
  if (vulnPenalty > 0) {
    risk += vulnPenalty;
    reasons.push(`${cat1} CAT I / ${cat2} CAT II`);
  }

  if (stig < 90) {
    const stigPenalty = Math.max(0, (90 - stig) * 0.55);
    risk += stigPenalty;
    reasons.push(`STIG ${stig}%`);
  }

  const rmfStatus = String(row.rmf_status || "").toUpperCase();
  if (rmfStatus === "INTERIM") {
    risk += 12;
    reasons.push("Interim RMF status");
  } else if (rmfStatus === "NOT_AUTHORIZED") {
    risk += 23;
    reasons.push("No ATO");
  }

  if (vdi < 95) {
    risk += (95 - vdi) * 0.82;
    reasons.push(`VDI ${vdi}%`);
  }

  if (!cdsVerified) {
    risk += 12;
    reasons.push("CDS path unverified");
  }

  if (backupAge > 7) {
    risk += Math.min(8, (backupAge - 7) * 1.1);
    reasons.push(`Backup age ${backupAge}d`);
  }

  if (packetLoss > 1) {
    risk += (packetLoss - 1) * 4;
    reasons.push(`Packet loss ${packetLoss}%`);
  }

  if (latency > 120) {
    risk += Math.min(8, (latency - 120) / 15);
    reasons.push(`Latency ${latency}ms`);
  }

  const criticality = String(row.criticality || "medium").toLowerCase();
  const multiplier =
    criticality === "mission" ? 1.3 : criticality === "high" ? 1.15 : criticality === "low" ? 0.9 : 1;

  risk = Math.max(0, Math.min(100, risk * multiplier));
  const readiness = Math.max(0, 100 - risk);
  const bucket = risk >= 70 ? "high" : risk >= 40 ? "med" : "low";

  return {
    ...row,
    criticality,
    risk,
    readiness,
    riskBucket: bucket,
    topTrigger: reasons[0] || "Baseline healthy",
    reasons
  };
}

function summarize(scoredRows) {
  const totalWeightedReadiness = scoredRows.reduce((acc, row) => {
    const weight = CRITICALITY_WEIGHTS[row.criticality] || 2;
    return acc + row.readiness * weight;
  }, 0);

  const totalWeights = scoredRows.reduce((acc, row) => {
    return acc + (CRITICALITY_WEIGHTS[row.criticality] || 2);
  }, 0);

  const missionReadiness = totalWeights ? totalWeightedReadiness / totalWeights : 0;

  const highRiskCount = scoredRows.filter((r) => r.risk >= 70).length;
  const cdsGapCount = scoredRows.filter((r) => !toBool(r.cds_path_verified)).length;
  const rmfActionCount = scoredRows.filter((r) => String(r.rmf_status).toUpperCase() !== "ATO").length;

  return {
    missionReadiness,
    highRiskCount,
    cdsGapCount,
    rmfActionCount
  };
}

function buildRemediations(scoredRows) {
  const actions = [];
  const criticalNoAto = scoredRows.filter(
    (r) => (r.criticality === "high" || r.criticality === "mission") && String(r.rmf_status).toUpperCase() !== "ATO"
  );

  if (criticalNoAto.length) {
    actions.push(
      `Escalate RMF authorization package updates for ${criticalNoAto.length} high-priority node(s) to reduce service interruption risk.`
    );
  }

  const cdsGaps = scoredRows.filter((r) => !toBool(r.cds_path_verified));
  if (cdsGaps.length) {
    actions.push(`Validate CDS trust path and transfer policy for ${cdsGaps.length} node(s) before the next release window.`);
  }

  const patchLag = scoredRows.filter((r) => asNumber(r.patch_age_days) > 21);
  if (patchLag.length) {
    actions.push(`Patch-cycle correction required on ${patchLag.length} node(s) with >21 day lag.`);
  }

  const weakVdi = scoredRows.filter((r) => asNumber(r.vdi_health) < 95);
  if (weakVdi.length) {
    actions.push(`Stabilize VDI broker health on ${weakVdi.length} node(s) to improve remote analyst continuity.`);
  }

  const topFive = [...scoredRows]
    .sort((a, b) => b.risk - a.risk)
    .slice(0, 5)
    .map((row) => `${row.node_id}: ${row.risk.toFixed(1)} risk (${row.topTrigger})`);

  topFive.forEach((line) => actions.push(`Node priority: ${line}`));

  return actions.length ? actions : ["No high-severity actions. Continue routine compliance monitoring."];
}

function renderMetrics(summary) {
  els.missionReadiness.textContent = `${summary.missionReadiness.toFixed(1)}%`;
  els.highRiskCount.textContent = `${summary.highRiskCount}`;
  els.cdsGapCount.textContent = `${summary.cdsGapCount}`;
  els.rmfActionCount.textContent = `${summary.rmfActionCount}`;
  els.readinessBar.style.width = `${Math.max(0, Math.min(100, summary.missionReadiness))}%`;

  const narrative = summary.missionReadiness >= 85
    ? "Readiness is stable. Keep RMF artifacts and CDS validation current to preserve operational confidence."
    : summary.missionReadiness >= 70
      ? "Readiness is moderate; targeted remediation on highest-risk nodes can quickly recover operating margin."
      : "Readiness is degraded. Prioritize CAT I closure, RMF actions, and CDS verification to stabilize operations.";

  els.snapshotNarrative.textContent = narrative;
}

function renderTable(scoredRows) {
  if (!scoredRows.length) {
    els.resultTableBody.innerHTML = '<tr><td colspan="6" class="empty">No rows available.</td></tr>';
    return;
  }

  const rowsHtml = [...scoredRows]
    .sort((a, b) => b.risk - a.risk)
    .map((row) => {
      return `
        <tr>
          <td>${row.node_id}</td>
          <td>${row.mission_area}</td>
          <td>${row.criticality}</td>
          <td><span class="risk-pill risk-${row.riskBucket}">${row.risk.toFixed(1)}</span></td>
          <td>${row.readiness.toFixed(1)}%</td>
          <td>${row.topTrigger}</td>
        </tr>
      `;
    })
    .join("");

  els.resultTableBody.innerHTML = rowsHtml;
}

function renderRemediation(actions) {
  const html = actions.map((action) => `<li>${action}</li>`).join("");
  els.remediationList.innerHTML = html;
}

function download(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportBrief() {
  if (!nodesState.analyzed.length) {
    alert("Run analysis before exporting.");
    return;
  }

  const summary = summarize(nodesState.analyzed);
  const actions = buildRemediations(nodesState.analyzed);
  const topNodes = [...nodesState.analyzed]
    .sort((a, b) => b.risk - a.risk)
    .slice(0, 8)
    .map((row, idx) => `${idx + 1}. ${row.node_id} | ${row.mission_area} | Risk ${row.risk.toFixed(1)} | ${row.topTrigger}`)
    .join("\n");

  const md = `# SentinelGrid Readiness Brief\n\n- Generated: ${new Date().toISOString()}\n- Scope: ${nodesState.analyzed.length} node(s)\n- Weighted readiness: ${summary.missionReadiness.toFixed(1)}%\n- High-risk nodes: ${summary.highRiskCount}\n- CDS verification gaps: ${summary.cdsGapCount}\n- Nodes needing RMF action: ${summary.rmfActionCount}\n\n## Prioritized Actions\n${actions.map((a) => `- ${a}`).join("\n")}\n\n## Top Risk Nodes\n${topNodes}\n`;

  download("sentinelgrid-readiness-brief.md", md, "text/markdown");
}

function exportPrioritizedCsv() {
  if (!nodesState.analyzed.length) {
    alert("Run analysis before exporting.");
    return;
  }

  const lines = [
    "node_id,mission_area,criticality,risk,readiness,top_trigger"
  ];

  [...nodesState.analyzed]
    .sort((a, b) => b.risk - a.risk)
    .forEach((row) => {
      const line = [
        row.node_id,
        row.mission_area,
        row.criticality,
        row.risk.toFixed(1),
        row.readiness.toFixed(1),
        row.topTrigger.replace(/,/g, " ")
      ].join(",");
      lines.push(line);
    });

  download("sentinelgrid-prioritized-nodes.csv", lines.join("\n"), "text/csv");
}

function runAnalysis() {
  const raw = els.rawCsv.value.trim();
  if (!raw) {
    alert("Paste or load CSV data first.");
    return;
  }

  try {
    const rows = parseCsv(raw);
    const scored = rows.map(scoreNode);
    nodesState.rawRows = rows;
    nodesState.analyzed = scored;

    const summary = summarize(scored);
    const actions = buildRemediations(scored);

    renderMetrics(summary);
    renderTable(scored);
    renderRemediation(actions);
  } catch (error) {
    alert(error.message);
  }
}

async function loadSampleData() {
  const response = await fetch(SAMPLE_PATH);
  const sample = await response.text();
  els.rawCsv.value = sample.trim();
}

function onFileSelected(event) {
  const [file] = event.target.files;
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    els.rawCsv.value = String(reader.result || "").trim();
  };
  reader.readAsText(file);
}

els.loadSampleBtn.addEventListener("click", () => {
  loadSampleData().catch(() => {
    alert("Unable to load sample data.");
  });
});
els.analyzeBtn.addEventListener("click", runAnalysis);
els.fileInput.addEventListener("change", onFileSelected);
els.exportBriefBtn.addEventListener("click", exportBrief);
els.exportCsvBtn.addEventListener("click", exportPrioritizedCsv);

loadSampleData().catch(() => {
  // Ignore initial load error in offline contexts.
});
