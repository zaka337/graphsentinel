# Benchmark report

Run `BENCH-20261224-091638`, 24 December 2026. Every number comes from `database/evidence/benchmark.json`, which holds each single time. The application shows the same run on the Benchmarks page.

## Result

1. **An index decides how a lookup scales.** Finding one transaction by its id takes 0.60 ms with an index and 106.2 ms without, among 40,218 transactions. Without the index, the time grows with the data. With it, the time stays the same.
2. **Following relationships from one account does not slow down as the data grows.** Up to four transfers away, the average stays below 3 ms at every size. The number of accounts reached matters, not the size of the database.
3. **Questions about the whole graph do grow with it.** Finding all rings takes 23.4 ms at the smallest size and 281.0 ms at the largest, which is more than in proportion to the data. We did not find out why.
4. **Grouping 100 inserts in one transaction gave no clear advantage** when all of them are sent in one request.

Only OrientDB was measured. These results do not show that it is faster or slower than another database.

## Method

| Item | Value |
|---|---|
| Computer | Intel Core i5-1145G7, 15.7 GB memory, NVMe SSD, Windows 11, mains power |
| Database | OrientDB 3.2.58, one server, files on the local disk; Java heap 2 GB, disk cache 1 GB |
| Client | Python 3.14 on the same computer, one request at a time over HTTP |
| Data | Synthetic dataset with a fixed seed, in a temporary database that is deleted afterwards |
| Runs | 5 unmeasured warm-up runs, then 30 measured runs, each with another record from a fixed random sequence |
| Time | From sending the request to receiving the complete answer |

Before the four sizes, the smallest is run once without recording, so that it is not slowed by a server that has just started. An empty request takes about 0.73 ms. That is the smallest time this method can measure; differences below about 1 ms mean nothing.

For the comparison without an index, the script runs the same statement again after `DROP INDEX`.

### Dataset sizes

| Customers | Transactions | Vertices | Edges | Load time | Records per second |
|---|---|---|---|---|---|
| 600 | 5,603 | 8,528 | 17,149 | 6.9 s | 3,742 |
| 1,200 | 10,613 | 16,361 | 31,966 | 13.4 s | 3,598 |
| 2,400 | 20,333 | 31,727 | 60,868 | 25.4 s | 3,646 |
| 4,800 | 40,218 | 62,927 | 119,771 | 52.1 s | 3,507 |

## Average time in ms, by number of transactions

| Query | 5,603 | 10,613 | 20,333 | 40,218 | Results at the largest size |
|---|---|---|---|---|---|
| Empty request | 0.72 | 1.12 | 0.75 | 0.73 | 1 |
| Insert 1 record | 1.60 | 1.35 | 1.38 | 1.25 | 1 |
| Insert 100 records, 100 transactions | 18.4 | 21.0 | 18.1 | 17.4 | 100 |
| Insert 100 records, 1 transaction | 16.4 | 18.9 | 16.0 | 16.8 | 100 |
| Read one document by record id | 0.80 | 1.36 | 0.88 | 0.65 | 1 |
| Accounts within 1 transfer | 1.23 | 1.47 | 0.99 | 0.93 | 3.9 |
| Accounts within 2 transfers | 1.26 | 0.87 | 1.18 | 1.08 | 9.7 |
| Accounts within 3 transfers | 1.58 | 1.25 | 1.71 | 1.21 | 22 |
| Accounts within 4 transfers | 2.40 | 1.79 | 2.35 | 1.66 | 63.7 |
| Shortest path between two accounts | 1.66 | 2.06 | 2.04 | 4.28 | 10.9 |
| Pairs of customers sharing a device | 12.6 | 14.1 | 20.7 | 30.6 | 173 |
| Circular transfers over three accounts | 23.4 | 27.4 | 49.3 | 281.0 | 33 |
| Transactions and volume per day | 55.6 | 97.1 | 181.6 | 414.6 | 180 |
| Payments per merchant category, across edges | 15.4 | 26.5 | 49.3 | 92.0 | 10 |
| Find a transaction by its id, with index | 0.87 | 0.93 | 0.87 | 0.60 | 1 |
| Transactions of one day, with index | 2.51 | 3.61 | 5.82 | 9.62 | 221.1 |
| Find a transaction by its id, without index | 18.4 | 32.7 | 62.2 | 106.2 | 1 |
| Transactions of one day, without index | 46.0 | 96.6 | 129.7 | 246.2 | 221.1 |

## Largest size in detail, times in ms

| Query | Runs | Average | Minimum | Median | Maximum | Index |
|---|---|---|---|---|---|---|
| Empty request | 30 | 0.73 | 0.65 | 0.69 | 1.15 | none needed |
| Insert 1 record | 30 | 1.25 | 1.07 | 1.15 | 1.88 | UNIQUE on Merchant.merchantId |
| Insert 100 records, 100 transactions | 30 | 17.4 | 15.2 | 16.7 | 27.8 | UNIQUE on Merchant.merchantId |
| Insert 100 records, 1 transaction | 30 | 16.8 | 13.6 | 15.3 | 30.5 | UNIQUE on Merchant.merchantId |
| Read one document by record id | 30 | 0.65 | 0.54 | 0.63 | 0.93 | none needed |
| Accounts within 1 transfer | 30 | 0.93 | 0.68 | 0.87 | 1.33 | none needed |
| Accounts within 2 transfers | 30 | 1.08 | 0.77 | 0.95 | 3.02 | none needed |
| Accounts within 3 transfers | 30 | 1.21 | 0.81 | 1.13 | 1.98 | none needed |
| Accounts within 4 transfers | 30 | 1.66 | 0.98 | 1.56 | 3.07 | none needed |
| Shortest path between two accounts | 30 | 4.28 | 1.82 | 4.81 | 7.93 | none needed |
| Pairs of customers sharing a device | 30 | 30.6 | 28.4 | 30.3 | 37.1 | none needed |
| Circular transfers over three accounts | 30 | 281.0 | 247.2 | 269.8 | 360.1 | none needed |
| Transactions and volume per day | 30 | 414.6 | 304.1 | 390.8 | 599.9 | none needed |
| Payments per merchant category, across edges | 30 | 92.0 | 77.5 | 87.1 | 150.3 | none needed |
| Find a transaction by its id, with index | 30 | 0.60 | 0.51 | 0.54 | 1.14 | UNIQUE on Transaction.transactionId |
| Transactions of one day, with index | 30 | 9.62 | 7.38 | 8.26 | 31.0 | NOTUNIQUE on Transaction.timestamp |
| Find a transaction by its id, without index | 30 | 106.2 | 97.2 | 104.0 | 123.6 | Transaction.transactionId dropped |
| Transactions of one day, without index | 30 | 246.2 | 185.7 | 229.7 | 320.6 | Transaction.timestamp dropped |

## Discarded run

The first full run was stopped. The laptop was on battery with a slower processor, and the times were about twice as high from then on. The script now refuses to start on battery and stops if the power is disconnected.

## Limits of these measurements

- One laptop and one client. Behaviour with many users at once was not measured here.
- The data fits into memory. Reading from disk was not tested.
- The largest value can come from a pause of the Java server or from another program. The median is less sensitive.
- The number of planted patterns is the same at every size. Only ordinary activity grows.
- Loading was timed once per size.
- No other database was measured.

## Repeat it

The server must be running and the computer on mains power. It takes about seven minutes.

```powershell
python database\benchmark.py --store
```

## Queries

**Insert 1 record**

```sql
INSERT INTO Merchant CONTENT {...}
```

**Insert 100 records, 100 transactions**

```sql
INSERT INTO Merchant CONTENT {...}; 100 times
```

**Insert 100 records, 1 transaction**

```sql
BEGIN; INSERT INTO Merchant CONTENT {...}; 100 times; COMMIT;
```

**Read one document by record id**

```sql
SELECT FROM :rid
```

**Accounts within 1 transfer**

```sql
SELECT count(*) AS n FROM (TRAVERSE both('TRANSFERS_TO') FROM :start MAXDEPTH 1 STRATEGY BREADTH_FIRST)
```

**Accounts within 2 transfers**

```sql
SELECT count(*) AS n FROM (TRAVERSE both('TRANSFERS_TO') FROM :start MAXDEPTH 2 STRATEGY BREADTH_FIRST)
```

**Accounts within 3 transfers**

```sql
SELECT count(*) AS n FROM (TRAVERSE both('TRANSFERS_TO') FROM :start MAXDEPTH 3 STRATEGY BREADTH_FIRST)
```

**Accounts within 4 transfers**

```sql
SELECT count(*) AS n FROM (TRAVERSE both('TRANSFERS_TO') FROM :start MAXDEPTH 4 STRATEGY BREADTH_FIRST)
```

**Shortest path between two accounts**

```sql
SELECT shortestPath(:a, :b, 'BOTH', 'TRANSFERS_TO').size() AS n
```

**Pairs of customers sharing a device**

```sql
SELECT count(*) AS n FROM (MATCH {class: Customer, as: a} -USES_DEVICE-> {class: Device, as: d, where: (in('USES_DEVICE').size() > 1)} <-USES_DEVICE- {class: Customer, as: b} RETURN a.customerId AS a, b.customerId AS b) WHERE a < b
```

**Circular transfers over three accounts**

```sql
SELECT count(*) AS n FROM (MATCH {class: Account, as: a} -TRANSFERS_TO-> {as: b} -TRANSFERS_TO-> {as: c} -TRANSFERS_TO-> {as: a} RETURN a, b, c)
```

**Transactions and volume per day**

```sql
SELECT day, count(*) AS transactions, sum(amount) AS volume FROM (SELECT timestamp.format('yyyy-MM-dd') AS day, amount FROM Transaction) GROUP BY day ORDER BY day
```

**Payments per merchant category, across edges**

```sql
SELECT category, sum(totalAmount) AS volume FROM (SELECT inV().category AS category, totalAmount FROM PAYS) GROUP BY category
```

**Find a transaction by its id, with index**

```sql
SELECT FROM Transaction WHERE transactionId = :id
```

**Transactions of one day, with index**

```sql
SELECT FROM Transaction WHERE timestamp >= :start AND timestamp < :end
```

**Find a transaction by its id, without index**

```sql
SELECT FROM Transaction WHERE transactionId = :id
```

**Transactions of one day, without index**

```sql
SELECT FROM Transaction WHERE timestamp >= :start AND timestamp < :end
```

