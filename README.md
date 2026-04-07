# C4I Readiness Workbench

Browser-based mission readiness triage for Navy C4I environments.

This project was built as a targeted portfolio artifact for a live **Systems Analyst III** opening at **Scientific Research Corporation (North Charleston, SC, Job ID 2026-11046, posted 2026-03-23)**.

## Why this is relevant to the role
The role asks for support across:
- Naval C4I tactical networks
- virtualized environments (VDI)
- cross-domain data movement (CDS)
- DISA/RMF cybersecurity compliance
- risk identification + technical communication

This app demonstrates that workflow end-to-end by:
- ingesting node-level technical posture data
- computing per-node risk and readiness scores
- highlighting CDS/RMF gaps
- generating a prioritized remediation list
- exporting a markdown readiness brief and prioritized CSV

## Quick start
No installation required.

1. Open `index.html` in a browser.
2. Click **Load Sample Data**.
3. Click **Analyze Readiness**.
4. Review mission snapshot, node matrix, and remediation plan.
5. Export briefing artifacts.

## Expected CSV schema
```csv
node_id,mission_area,criticality,os,patch_age_days,open_cat1,open_cat2,stig_compliance_pct,rmf_status,vdi_health,cds_path_verified,last_backup_days,latency_ms,packet_loss_pct
```

## Deployment
Designed for free static hosting (GitHub Pages).

## Notes
- Scoring is transparent and editable in `app.js` (`scoreNode()` function).
- No backend or paid services required.
- Uses only client-side JavaScript, HTML, and CSS.
