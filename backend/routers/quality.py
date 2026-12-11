"""Data quality & documented insights endpoints."""
from __future__ import annotations

import re

from fastapi import APIRouter

from backend.services.data_store import store
from backend.utils.filters import df_to_records

router = APIRouter(prefix="/api", tags=["quality"])


def _parse_checks_from_logs(cleaning_log: str | None, rule_log: str | None) -> list[dict]:
    checks: list[dict] = []

    if cleaning_log:
        for line in cleaning_log.splitlines():
            m = re.search(r"FK/PK check\s+(.+?)\s+(PASS|FAIL)\s*$", line)
            if m:
                checks.append(
                    {
                        "source": "logs/cleaning_log.txt",
                        "check": f"FK/PK check: {m.group(1).strip()}",
                        "status": m.group(2),
                        "detail": line.split("|")[-1].strip(),
                    }
                )

    if rule_log:
        for line in rule_log.splitlines():
            if "Self-test" in line:
                status = "PASS" if "PASS" in line else ("FAIL" if "FAIL" in line else "UNKNOWN")
                checks.append(
                    {
                        "source": "logs/rule_evaluation_log.txt",
                        "check": "Midnight-crossing 10-min velocity self-test",
                        "status": status,
                        "detail": line.split("|")[-1].strip(),
                    }
                )

    return checks


@router.get("/data-quality")
def get_data_quality():
    bundle = store.get_data_quality_bundle()
    recon = store.get_reconciliation()
    summary = bundle["summary"]
    cleaning_log = bundle["cleaning_log"]
    rule_log = bundle["rule_evaluation_log"]

    checks = _parse_checks_from_logs(cleaning_log, rule_log)
    if summary is not None:
        fraud_lost = summary.get("fraud_rows_lost")
        if fraud_lost is not None:
            checks.insert(
                0,
                {
                    "source": "logs/data_quality_summary.json",
                    "check": "Zero labelled fraud rows lost invariant",
                    "status": "PASS" if fraud_lost == 0 else "FAIL",
                    "detail": f"fraud_rows_lost = {fraud_lost} (raw {summary.get('raw_fraud_rows')} -> clean {summary.get('clean_fraud_rows')})",
                },
            )

    return {
        "available": summary is not None,
        "summary": summary,
        "checks": checks,
        "cleaning_log_lines": cleaning_log.splitlines() if cleaning_log else [],
        "rule_evaluation_log_lines": rule_log.splitlines() if rule_log else [],
        "data_quality_report_md": bundle["data_quality_report_md"],
        "reconciliation": df_to_records(recon)[0] if recon is not None and not recon.empty else None,
        "missing_files": bundle["missing_files"],
    }


@router.get("/insights/documented")
def get_documented_insights():
    bundle = store.get_data_quality_bundle()
    return {
        "available": bundle["insights_doc_md"] is not None,
        "source_path": "docs/04_insights_and_recommendations.md",
        "markdown": bundle["insights_doc_md"] or "",
    }
