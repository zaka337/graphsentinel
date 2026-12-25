# Database design

The exact types and constraints are in `database/scripts/03_property_definitions.sql`; this document explains them.

## Graph model

```mermaid
flowchart LR
    C([Customer]) -->|OWNS| A([Account])
    C -->|USES_DEVICE| D([Device])
    C -->|ACCESSED_FROM| IP([IPAddress])
    D -->|LOCATED_AT| IP
    C -->|ASSOCIATED_WITH| C
    A -->|INITIATED| T([Transaction])
    T -->|RECEIVED_BY| A
    T -->|RECEIVED_BY| M([Merchant])
    A -->|TRANSFERS_TO| A
    A -->|PAYS| M
    C -->|GENERATED_ALERT| AL([Alert])
    A -->|GENERATED_ALERT| AL
    T -->|GENERATED_ALERT| AL
    AL -->|INVESTIGATED_IN| I([Investigation])
    I -->|ASSIGNED_TO| INV([Investigator])
    I -->|CONTAINS_EVIDENCE| E([Evidence])
```

## Inheritance

```mermaid
classDiagram
    V <|-- GraphEntity
    E <|-- Relationship
    GraphEntity : createdAt
    GraphEntity : updatedAt
    Relationship : relationshipCreatedAt
    Relationship : relationshipType
    Relationship : confidence 0 to 1
    Relationship : source
    Relationship : notes
```

`GraphEntity` and `Relationship` are abstract. All 10 vertex classes extend the first and all 13 edge classes extend the second, so `SELECT FROM Relationship` reads every business edge at once.

Two more abstract classes group vertex classes by what may happen to them: `MoneyReceiver` (Account, Merchant) and `RiskSubject` (Customer, Account, Transaction). `RECEIVED_BY` may only end at the first, and `GENERATED_ALERT` may only start at the second.

## Vertex classes

| Class | Unique keys | Main constraints |
|---|---|---|
| Customer | customerId, email | riskLevel LOW, MEDIUM, HIGH or CRITICAL; case-insensitive name and email |
| Account | accountId, accountNumber | accountType, accountStatus; 3-letter currency |
| Transaction | transactionId | amount at least 0; riskScore 0 to 100; type, status and channel lists |
| Merchant | merchantId | riskCategory, status |
| Device | deviceId, deviceFingerprint | deviceType |
| IPAddress | ipId, ipAddress | isProxy required |
| Alert | alertId | severity; status NEW, REVIEWED, LINKED or RESOLVED; riskScore 0 to 100 |
| Investigation | caseId | status OPEN, UNDER_REVIEW, ESCALATED, RESOLVED or CLOSED |
| Investigator | investigatorId, email | status |
| Evidence | evidenceId | type and description required |

Business keys are mandatory, not null and read-only: they cannot change after insertion. OrientDB has no enumeration type, so fixed value lists use `REGEXP`.

## Edge classes and direction

An edge points from the one who acts to what is acted on. Queries can still follow it backwards with `in()` at the same cost, because both vertices store the link.

| Edge | From, to | Extra properties |
|---|---|---|
| OWNS | Customer, Account | |
| INITIATED | Account, Transaction | |
| RECEIVED_BY | Transaction, Account or Merchant | |
| TRANSFERS_TO | Account, Account | transferCount, totalAmount, first and last transfer time |
| PAYS | Account, Merchant | paymentCount, totalAmount, first and last payment time |
| USES_DEVICE | Customer, Device | first and last use |
| ACCESSED_FROM | Customer, IPAddress | first and last access |
| LOCATED_AT | Device, IPAddress | |
| ASSOCIATED_WITH | Customer, Customer | confidence below 1 when inferred |
| GENERATED_ALERT | Customer, Account or Transaction, Alert | |
| INVESTIGATED_IN | Alert, Investigation | |
| ASSIGNED_TO | Investigation, Investigator | |
| CONTAINS_EVIDENCE | Investigation, Evidence | |

- **Endpoints are typed.** `out` and `in` are declared as links to a class, so the database rejects a customer that "owns" a device.
- **Two endpoints use the base class** (`RECEIVED_BY.in` and `GENERATED_ALERT.out`) because several classes are valid. Script 15 checks these.
- **One edge per pair.** A unique index on `(out, in)` prevents duplicates in every edge class.

### Difference from the project brief

The brief defines `RECEIVED_BY` as Transaction to Account. Here it may also end at a Merchant. Otherwise a card payment would have no recipient in the graph.

## Graph or document?

| Question | Model | Example |
|---|---|---|
| Is it reached by following relationships? | Vertex and edge | Customer, Device, Alert |
| Is it only looked up or appended? | Document class | ApplicationUser, UserSession, AuditEvent, RiskAssessment, RiskRule, BenchmarkRun |
| Does its shape vary from record to record? | Embedded document in a record | Transaction.metadata, Evidence.metadata, Alert.details, AuditEvent.details |

`UserSession` records one login and links to its user; setting `revokedAt` ends it. `AuditEvent` properties are read-only, so the database refuses to alter an event.

`RiskAssessment` uses both: a `subject` link into the graph and an embedded list of the indicators that produced the score. `RiskRule` holds the points and limits of each rule, so an administrator can tune them. `BenchmarkRun` holds one complete measurement as nested documents.

## Indexes

- 36 unique indexes: 23 on business keys, 13 on edge pairs.
- 15 non-unique indexes for filters and sorting, including the composite `(transactionStatus, timestamp)`.
- Traversal needs none of them. An index finds the starting vertex; from there OrientDB follows stored links.

`EXPLAIN` in script 04 shows `FETCH FROM INDEX` for an indexed property and `FETCH FROM CLASS` for one without an index.

## Sample graph (scripts 05 and 06)

```mermaid
flowchart LR
    Ana --> A1; Ben --> A2; Cara --> A3; Dan --> A4
    A1 -->|9500| A2 -->|9400| A3 -->|9300| A1
    A4 -->|120| A1
    Ana & Ben & Cara --> D1["Shared phone"]
    Ana & Ben & Cara --> IP1["Shared proxy"]
```

Three customers who look unrelated share a phone and a proxy, and 9,500 leaves Ana's account and comes back through the other two within 33 minutes. Dan is an ordinary customer with one innocent transfer to Ana.
