# SentinelGrid

SentinelGrid is a browser-native readiness intelligence utility for secure, mission-critical network operations.

Upload node posture data, prioritize risk, and export decision-ready remediation briefs without running a backend.

## Live Demo
- GitHub Pages: https://trenn1x.github.io/src-charleston-c4i-readiness/

## Core capabilities
- Weighted readiness scoring by node criticality.
- Compliance-aware risk factors (RMF status, STIG posture, vulnerability severity).
- CDS verification and VDI health signals included in triage.
- Ranked risk matrix with top-trigger transparency.
- Exportable outputs:
  - `sentinelgrid-readiness-brief.md`
  - `sentinelgrid-prioritized-nodes.csv`

## Why this project is useful
- Gives operations teams a quick, explainable view of where to act first.
- Converts fragmented technical telemetry into a clear priority queue.
- Runs anywhere a browser runs; no cloud spend or service dependencies.

## Quick start
1. Open `index.html` in a browser.
2. Click **Load Sample Data**.
3. Click **Analyze Readiness**.
4. Review the snapshot, matrix, and remediation list.
5. Export a brief or CSV for team sharing.

## Expected CSV schema
```csv
node_id,mission_area,criticality,os,patch_age_days,open_cat1,open_cat2,stig_compliance_pct,rmf_status,vdi_health,cds_path_verified,last_backup_days,latency_ms,packet_loss_pct
```

## Tech stack
- HTML
- CSS
- Vanilla JavaScript

## Deployment
This repository is configured for free static hosting via GitHub Pages from `main`.

## Roadmap ideas
- ACAS/Nessus parser ingestion.
- Historical trend overlays by node.
- Custom policy profiles for risk scoring.
