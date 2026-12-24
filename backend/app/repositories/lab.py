"""The curated queries of the Database Intelligence Lab. Users choose a query and its values;
they never send SQL. Every query runs through the read-only database account."""

from collections.abc import Mapping
from dataclasses import dataclass
from inspect import cleandoc


@dataclass(frozen=True)
class Parameter:
    name: str
    label: str
    default: int | str
    low: int | None = None  # set for whole numbers
    high: int | None = None
    # TRAVERSE accepts no bound value for MAXDEPTH, so this checked number is written into the text.
    inline: bool = False


@dataclass(frozen=True)
class Statement:
    sql: str
    label: str | None = None

    def text(self, values: Mapping[str, int | str]) -> str:
        sql = cleandoc(self.sql)
        for name, value in values.items():
            sql = sql.replace(f"<{name}>", str(int(value)))
        return sql


@dataclass(frozen=True)
class LabQuery:
    id: str
    name: str
    purpose: str
    explanation: str
    expected: str
    technique: str
    statements: tuple[Statement, ...]
    parameters: tuple[Parameter, ...] = ()
    repeat: int = 1


ANY_ID = "coalesce(customerId, accountId, transactionId, merchantId, deviceId, ipId, alertId, caseId, evidenceId, name)"

QUERIES = [
    LabQuery(
        "shared-devices",
        "Customers sharing a device",
        "Different customers on one device can be one person behind several identities.",
        "MATCH draws the shape: a customer, a device, and another customer on the same device. The outer WHERE "
        "keeps each pair once, because the pattern finds it in both directions. A relational database would "
        "join the usage table with itself.",
        "One row per pair of customers and shared device.",
        "MATCH",
        (
            Statement("""
                SELECT customerA, nameA, customerB, nameB, device FROM (
                  MATCH {class: Customer, as: a} -USES_DEVICE->
                        {class: Device, as: d, where: (in('USES_DEVICE').size() >= :minCustomers)}
                        <-USES_DEVICE- {class: Customer, as: b}
                  RETURN a.customerId AS customerA, a.fullName AS nameA,
                         b.customerId AS customerB, b.fullName AS nameB, d.deviceId AS device
                ) WHERE customerA < customerB
                ORDER BY device, customerA, customerB LIMIT 100"""),
        ),
        (Parameter("minCustomers", "Customers per device, at least", 3, 2, 20),),
    ),
    LabQuery(
        "repeated-transfers",
        "Accounts connected through multiple transfers",
        "Repeated payments between the same two accounts show a lasting relationship.",
        "TRANSFERS_TO keeps the number and sum of transfers on the edge itself. The query reads the edge class "
        "directly and follows 'out' and 'in' to both accounts, without going through single transactions.",
        "Pairs of accounts, most transfers first.",
        "Edge properties",
        (
            Statement("""
                SELECT out.accountId AS sender, in.accountId AS receiver, transferCount, totalAmount,
                       firstTransferAt, lastTransferAt
                FROM TRANSFERS_TO WHERE transferCount >= :minTransfers
                ORDER BY transferCount DESC, totalAmount DESC LIMIT 100"""),
        ),
        (Parameter("minTransfers", "Transfers, at least", 4, 2, 50),),
    ),
    LabQuery(
        "traverse",
        "Relationships up to a chosen depth",
        "Shows everything that surrounds a customer, one step further at a time.",
        "TRAVERSE walks the edges breadth-first, so every record appears once, at its shortest distance. "
        "MAXDEPTH accepts no bound parameter in OrientDB 3.2.58. The server therefore checks that the depth is "
        "a whole number from 1 to 4 and writes it into the text. The customer stays a bound parameter.",
        "The customer at depth 0, then accounts, devices and addresses, then what lies behind them.",
        "TRAVERSE",
        (
            Statement(f"""
                SELECT $depth AS depth, @class AS type, {ANY_ID} AS record, riskScore
                FROM (
                  TRAVERSE both('OWNS', 'TRANSFERS_TO', 'USES_DEVICE', 'ACCESSED_FROM')
                  FROM (SELECT FROM Customer WHERE customerId = :customerId)
                  MAXDEPTH <depth> LIMIT 200 STRATEGY BREADTH_FIRST
                )"""),  # noqa: S608
        ),
        (
            Parameter("customerId", "Customer", "C-00089"),
            Parameter("depth", "Depth", 2, 1, 4, inline=True),
        ),
    ),
    LabQuery(
        "suspicious-networks",
        "Suspicious account networks",
        "Risky accounts that pay each other are more telling than one risky account alone.",
        "MATCH filters both ends of the edge by risk score and names the edge itself, so its amounts can be "
        "returned. The rows together are the edges of the suspicious network.",
        "Transfers between two high-scoring accounts, largest sum first.",
        "MATCH with an edge alias",
        (
            Statement("""
                SELECT FROM (
                  MATCH {class: Account, as: a, where: (riskScore >= :minScore)}
                        .outE('TRANSFERS_TO') {as: t}
                        .inV() {class: Account, as: b, where: (riskScore >= :minScore)}
                  RETURN a.accountId AS sender, a.riskScore AS senderScore,
                         b.accountId AS receiver, b.riskScore AS receiverScore,
                         t.transferCount AS transfers, t.totalAmount AS totalAmount
                ) ORDER BY totalAmount DESC LIMIT 100"""),
        ),
        (Parameter("minScore", "Risk score, at least", 75, 1, 100),),
    ),
    LabQuery(
        "shortest-path",
        "Path between two customers",
        "Answers how two people are connected, even when they never dealt with each other directly.",
        "shortestPath() searches from both ends at once and follows edges in either direction. The edge list "
        "leaves out alerts and cases, which would link people only through our own work. maxDepth counts "
        "one more than the number of steps. In plain SQL this needs a recursive query.",
        "One row per station, from the first customer to the second. No rows when they are more than 12 steps apart.",
        "shortestPath()",
        (
            Statement(f"""
                SELECT @class AS type, {ANY_ID} AS record, fullName, riskScore FROM (
                  SELECT expand(path) FROM (
                    SELECT shortestPath(
                      (SELECT FROM Customer WHERE customerId = :fromCustomer),
                      (SELECT FROM Customer WHERE customerId = :toCustomer), 'BOTH',
                      ['OWNS', 'TRANSFERS_TO', 'USES_DEVICE', 'ACCESSED_FROM', 'ASSOCIATED_WITH'],
                      {{'maxDepth': 13}}) AS path))"""),  # noqa: S608
        ),
        (
            Parameter("fromCustomer", "From customer", "C-00089"),
            Parameter("toCustomer", "To customer", "C-00500"),
        ),
    ),
    LabQuery(
        "high-risk-accounts",
        "High-risk accounts",
        "The list an investigator starts the day with.",
        "The filter reads a property. The owner and the number of partners come from following edges in the "
        "same statement: in('OWNS') leads to the customer, both('TRANSFERS_TO') to the partners.",
        "Accounts by falling risk score.",
        "Edge functions",
        (
            Statement("""
                SELECT accountId, riskScore, riskCategory, in('OWNS')[0].customerId AS owner,
                       in('OWNS')[0].fullName AS ownerName, both('TRANSFERS_TO').size() AS partners,
                       currentBalance
                FROM Account WHERE riskScore >= :minScore
                ORDER BY riskScore DESC, accountId LIMIT 100"""),
        ),
        (Parameter("minScore", "Risk score, at least", 75, 1, 100),),
    ),
    LabQuery(
        "transactions-per-day",
        "Transactions per day",
        "Days that stand out in number or volume deserve a closer look.",
        "The inner query turns each timestamp into a day, the outer one groups by it. OrientDB aggregates "
        "documents like a relational database, on the same records that form the graph.",
        "One row per day, newest first.",
        "GROUP BY",
        (
            Statement("""
                SELECT day, count(*) AS transactions, sum(amount) AS volume, max(amount) AS largest
                FROM (
                  SELECT timestamp.format('yyyy-MM-dd') AS day, amount
                  FROM Transaction WHERE transactionStatus = 'COMPLETED'
                )
                GROUP BY day ORDER BY day DESC LIMIT :days"""),
        ),
        (Parameter("days", "Number of days", 14, 1, 200),),
    ),
    LabQuery(
        "busy-devices",
        "Frequently used devices",
        "A device with many users or many network addresses is unusual for a private person.",
        "size() of an edge list counts neighbours without loading them. That makes the degree of a vertex "
        "cheap to read.",
        "Devices by number of customers, then by number of addresses.",
        "Vertex degree",
        (
            Statement("""
                SELECT deviceId, deviceType, operatingSystem, in('USES_DEVICE').size() AS customers,
                       out('LOCATED_AT').size() AS addresses, lastSeen
                FROM Device ORDER BY customers DESC, addresses DESC, deviceId LIMIT :count"""),
        ),
        (Parameter("count", "Number of devices", 15, 1, 100),),
    ),
    LabQuery(
        "shared-addresses",
        "IP addresses with several customers",
        "A shared proxy hides who is behind it. A shared home connection is often harmless.",
        "The filter counts incoming ACCESSED_FROM edges. in('ACCESSED_FROM').customerId collects one property "
        "of all neighbours into a list.",
        "Addresses by number of customers, with their customers.",
        "Collecting neighbours",
        (
            Statement("""
                SELECT ipAddress, country, isProxy, in('ACCESSED_FROM').size() AS customers,
                       in('ACCESSED_FROM').customerId AS customerIds
                FROM IPAddress WHERE in('ACCESSED_FROM').size() >= :minCustomers
                ORDER BY customers DESC, ipAddress LIMIT 100"""),
        ),
        (Parameter("minCustomers", "Customers per address, at least", 3, 2, 50),),
    ),
    LabQuery(
        "circular-transfers",
        "Circular transfer patterns",
        "Money that returns to its start through others is a typical sign of laundering.",
        "The pattern ends at the alias it started from, which closes the ring. Every ring is found once per "
        "account, so the outer WHERE keeps the version that starts with the smallest id. This finds the shape "
        "only. The risk engine also compares times and amounts of the single transactions.",
        "Rings of three accounts whose edges each carry at least the chosen sum.",
        "Cyclic MATCH",
        (
            Statement("""
                SELECT FROM (
                  MATCH {class: Account, as: a}
                        .outE('TRANSFERS_TO') {as: ab, where: (totalAmount >= :minAmount)}.inV() {as: b}
                        .outE('TRANSFERS_TO') {as: bc, where: (totalAmount >= :minAmount)}.inV() {as: c}
                        .outE('TRANSFERS_TO') {as: ca, where: (totalAmount >= :minAmount)}.inV() {as: a}
                  RETURN a.accountId AS first, b.accountId AS second, c.accountId AS third,
                         ab.totalAmount AS firstToSecond, bc.totalAmount AS secondToThird,
                         ca.totalAmount AS thirdToFirst
                ) WHERE first < second AND first < third ORDER BY firstToSecond DESC LIMIT 100"""),
        ),
        (Parameter("minAmount", "Sum per transfer edge, at least", 1000, 0, 10_000_000),),
    ),
    LabQuery(
        "case-entities",
        "Everything connected to an investigation",
        "Collects the evidence, alerts, accounts and people of a case in one query.",
        "TRAVERSE may follow different edges in different directions: from the case to its evidence and alerts, "
        "against GENERATED_ALERT to what caused them, and against OWNS to the account holders.",
        "The case at depth 0, evidence and alerts at 1, their causes at 2, account holders at 3.",
        "TRAVERSE with directions",
        (
            Statement(f"""
                SELECT $depth AS depth, @class AS type, {ANY_ID} AS record, riskScore FROM (
                  TRAVERSE both('INVESTIGATED_IN', 'CONTAINS_EVIDENCE'), in('GENERATED_ALERT'), in('OWNS')
                  FROM (SELECT FROM Investigation WHERE caseId = :caseId)
                  MAXDEPTH 3 LIMIT 200 STRATEGY BREADTH_FIRST
                )"""),  # noqa: S608
        ),
        (Parameter("caseId", "Investigation", "CASE-0001"),),
    ),
    LabQuery(
        "index-comparison",
        "With and without an index",
        "Shows what an index is worth on the same data and the same question.",
        "Both statements look up one transaction by its id. The first uses the unique index. In the second, "
        ".append('') adds nothing to the value but hides the property from the index, so OrientDB reads "
        "every transaction. The two run in turn five times each, and the median is shown.",
        "The same single record twice, with very different plans and times.",
        "Index and full scan",
        (
            Statement(
                """
                SELECT transactionId, amount, timestamp FROM Transaction
                WHERE transactionId = :transactionId""",
                "With index",
            ),
            Statement(
                """
                SELECT transactionId, amount, timestamp FROM Transaction
                WHERE transactionId.append('') = :transactionId""",
                "Without index",
            ),
        ),
        (Parameter("transactionId", "Transaction", "T-005832"),),
        repeat=5,
    ),
]
QUERIES_BY_ID = {query.id: query for query in QUERIES}
