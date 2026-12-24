"""Score = sum of the points of the different rules that apply, at most 100.

A rule counts once per record however often it triggered. An account also carries the rules of its
owner, and a customer the rules of all their accounts, because they describe the same person."""

from collections import defaultdict
from dataclasses import dataclass, field

from app.database.client import Row
from app.engines.risk.rules import Finding

CATEGORIES = [(75, "CRITICAL"), (50, "HIGH"), (25, "MEDIUM"), (0, "LOW")]
EXAMPLES_PER_RULE = 3


def category(score: int) -> str:
    return next(name for limit, name in CATEGORIES if score >= limit)


@dataclass
class Assessment:
    findings: dict[str, list[Finding]] = field(default_factory=lambda: defaultdict(list))  # by rule

    def add(self, finding: Finding) -> None:
        if finding not in self.findings[finding.rule]:
            self.findings[finding.rule].append(finding)

    def score(self, points: dict[str, int]) -> int:
        return min(100, sum(points[rule] for rule in self.findings))

    def indicators(self, rules: dict[str, Row]) -> list[Row]:
        """The complete reasoning behind the score, largest contribution first."""
        return sorted(
            (
                {
                    "rule": rule,
                    "name": rules[rule]["name"],
                    "points": rules[rule]["points"],
                    "occurrences": len(findings),
                    "explanations": [finding.explanation for finding in findings[:EXAMPLES_PER_RULE]],
                }
                for rule, findings in self.findings.items()
            ),
            key=lambda item: (-item["points"], item["rule"]),
        )


Assessments = dict[str, Assessment]


def assess(findings: list[Finding], owners: dict[str, str]) -> tuple[Assessments, Assessments, Assessments]:
    """Returns the assessments of customers, accounts and transactions. owners: account -> customer."""
    customers, accounts, transactions = (defaultdict(Assessment) for _ in range(3))
    accounts_of = defaultdict(list)
    for account, customer in owners.items():
        accounts_of[customer].append(account)
    for finding in findings:
        for transaction in finding.transactions:
            transactions[transaction].add(finding)
        for account in finding.accounts:
            accounts[account].add(finding)
            if account in owners:
                customers[owners[account]].add(finding)
        for customer in finding.customers:
            customers[customer].add(finding)
            for account in accounts_of[customer]:
                accounts[account].add(finding)
    return customers, accounts, transactions
