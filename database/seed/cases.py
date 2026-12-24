"""Third seeding step: a simulated case history on top of the alerts the risk engine found.

    python database/seed/cases.py

Creates 8 investigators and 60 investigations with evidence, and sets alert statuses. Alerts that
concern the same customers go into the same case. Alert dates are moved to shortly after the
suspicious activity, as if the engine had been running all along; that is simulated history.
"""

from __future__ import annotations

import json
import random
import sys
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]

import run_script  # noqa: E402
from generate import SEED, text  # noqa: E402
from load import run_batches  # noqa: E402

INVESTIGATORS = ["Ivo Investigator", "Mara Lindqvist", "Tomas Herrera", "Leila Rahimi", "Owen Fletcher",
                 "Sana Iqbal", "Piotr Zielinski", "Grace Adeyemi"]
STATUSES = ["OPEN"] * 14 + ["UNDER_REVIEW"] * 16 + ["ESCALATED"] * 8 + ["RESOLVED"] * 12 + ["CLOSED"] * 10
STEPS = {"OPEN": [], "UNDER_REVIEW": ["UNDER_REVIEW"], "ESCALATED": ["UNDER_REVIEW", "ESCALATED"],
         "RESOLVED": ["UNDER_REVIEW", "RESOLVED"], "CLOSED": ["UNDER_REVIEW", "RESOLVED", "CLOSED"]}
RESOLUTIONS = ["Suspicion upheld. Passed to the compliance officer for a formal report.",
               "Explained by documents the customer supplied. No further action.",
               "Not enough evidence. Accounts stay under observation for 90 days."]
EVIDENCE = {"R01": "DEVICE_LOG", "R02": "ACCESS_LOG"}  # every other rule: TRANSACTION_RECORD


def category(score: int) -> str:
    return "CRITICAL" if score >= 75 else "HIGH" if score >= 50 else "MEDIUM" if score >= 25 else "LOW"


def group_alerts(alerts: list[dict]) -> list[list[dict]]:
    """Alerts that share a customer end up in one group."""
    groups: list[tuple[set, list]] = []
    for alert in alerts:
        people, members = set(alert["people"]), [alert]
        for group in [g for g in groups if g[0] & people]:
            groups.remove(group)
            people |= group[0]
            members = group[1] + members
        groups.append((people, members))
    return [members for _, members in groups]


def main() -> None:
    env = run_script.load_env()
    client = run_script.OrientClient(env["ORIENTDB_URL"], env["ORIENTDB_DATABASE"], "root",
                                     env["ORIENTDB_ROOT_PASSWORD"])
    if client.command("SELECT count(*) AS n FROM Investigation WHERE caseId LIKE 'CASE-%'")[0]["n"]:
        raise SystemExit("Seeded cases already exist. Start again with: python database/seed/load.py --replace")
    alerts = client.command(
        """SELECT @rid AS rid, alertId, alertType, description, riskScore, details,
            in('GENERATED_ALERT').customerId AS customers, in('GENERATED_ALERT').in('OWNS').customerId AS owners
        FROM Alert WHERE alertId LIKE 'AL-R%' ORDER BY alertId""")
    if not alerts:
        raise SystemExit("There are no alerts yet. Run the risk engine first (python -m app.run_risk_engine).")

    r = random.Random(SEED)
    for alert in alerts:
        alert["people"] = {key for key in alert["customers"] + alert["owners"] if key}
        seen = datetime.fromisoformat(alert["details"]["activityAt"])
        alert["created"] = seen + timedelta(minutes=r.randint(5, 240))
        alert["status"] = "REVIEWED" if r.random() < 0.3 else "NEW"
    groups = sorted(group_alerts(alerts), key=lambda g: (-max(a["riskScore"] for a in g), g[0]["alertId"]))
    r.shuffle(STATUSES)

    edges: list[str] = []

    def vertex(name: str, row: dict) -> str:
        return client.command(f"INSERT INTO {name} CONTENT {json.dumps(row)}")[0]["@rid"]

    def edge(name: str, start: str, end: str) -> None:
        properties = json.dumps({"source": "case-management"})
        edges.append(f"CREATE EDGE {name} FROM {start} TO {end} CONTENT {properties};")

    staff = []
    for number, name in enumerate(INVESTIGATORS, 1):
        email = "investigator@example.com" if number == 1 else name.lower().replace(" ", ".") + "@example.com"
        # The investigator's login may exist already; creating it also creates this vertex.
        known = client.command("SELECT @rid AS rid FROM Investigator WHERE email = :email", {"email": email})
        staff.append(known[0]["rid"] if known else vertex("Investigator", {
            "investigatorId": f"INV-{number:03}", "name": name, "email": email,
            "department": "Financial Crime", "status": "ACTIVE"}))

    evidence_count = 0
    for number, (members, status) in enumerate(zip(groups, STATUSES), 1):
        lead = max(members, key=lambda a: a["riskScore"])
        opened = max(a["created"] for a in members) + timedelta(hours=r.randint(1, 48))
        history, moment = [{"status": "OPEN", "at": text(opened)}], opened
        for step in STEPS[status]:
            moment += timedelta(hours=r.randint(6, 120))
            history.append({"status": step, "at": text(moment)})
        people = sorted(set().union(*(a["people"] for a in members)))
        row = {"caseId": f"CASE-{number:04}", "title": f"{lead['alertType']}: {len(people)} customer(s)",
               "description": lead["description"], "priority": category(lead["riskScore"]), "status": status,
               "riskScore": lead["riskScore"], "createdAt": text(opened), "updatedAt": text(moment),
               "metadata": {"rules": sorted({a["details"]["rule"] for a in members}), "history": history}}
        if status in ("RESOLVED", "CLOSED"):
            row["resolution"] = r.choice(RESOLUTIONS)
        case = vertex("Investigation", row)
        edge("ASSIGNED_TO", case, r.choice(staff))
        by_rule = defaultdict(list)
        for alert in members:
            alert["status"] = "RESOLVED" if "resolution" in row else "LINKED"
            edge("INVESTIGATED_IN", alert["rid"], case)
            by_rule[alert["details"]["rule"]].append(alert)
        for rule, found in sorted(by_rule.items()):
            evidence_count += 1
            edge("CONTAINS_EVIDENCE", case, vertex("Evidence", {
                "evidenceId": f"EV-{evidence_count:04}", "evidenceType": EVIDENCE.get(rule, "TRANSACTION_RECORD"),
                "description": found[0]["description"], "source": f"Risk engine, rule {rule}",
                "createdAt": text(opened + timedelta(minutes=r.randint(10, 300))),
                "metadata": {"rule": rule, "alerts": [a["alertId"] for a in found]}}))

    run_batches(client, edges + [
        f"UPDATE {a['rid']} SET status = '{a['status']}', createdAt = '{text(a['created'])}';" for a in alerts])
    print(f"{len(staff)} investigators, {min(len(groups), len(STATUSES))} cases, {evidence_count} evidence records; "
          f"{sum(a['status'] in ('LINKED', 'RESOLVED') for a in alerts)} of {len(alerts)} alerts are in a case")


if __name__ == "__main__":
    main()
