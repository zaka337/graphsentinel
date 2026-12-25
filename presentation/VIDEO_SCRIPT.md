# Video script

Planned length: about 10 minutes. This is a script; no video has been recorded. Prepare everything with [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md) first. For the presentation in class, use [SPEAKERS.md](SPEAKERS.md) instead.

Speak at a normal pace. Text in **bold** is what you do on the screen.

## 0:00 Introduction (45 s)

**Show slides 1 and 2.**

> Hello. This is our financial fraud detection and investigation system, called GraphSentinel. It is built on OrientDB, a database that combines graphs and documents. All people and transactions you will see are invented.

## 0:45 The problem (60 s)

**Show slides 3 to 6.**

> A single transfer of nine thousand dollars tells us little. But if the money goes from Ana to Ben, from Ben to Cara, and back to Ana within 33 minutes, it is worth a look. The signal is in the connections. In a table we need one join for every step. In a graph we follow the links.

## 1:45 Why OrientDB (60 s)

**Show slide 8.**

> OrientDB stores people, accounts and devices as vertices, and their relationships as edges. Each vertex holds direct links to its edges. The same database also stores documents, for example our audit log. We use version 3.2.58, the free Community edition.

## 2:45 Schema (60 s)

**Open Studio, tab Schema. Scroll through the vertex and edge classes. Open Customer.**

> We have ten vertex classes and thirteen edge classes. The database itself enforces the rules: a customer ID is unique and can never change, an amount cannot be negative, and a customer cannot own a device.

## 3:45 DDL and DML (75 s)

**In the terminal, run script 14.**

```powershell
python database\run_script.py 14
```

> Fifteen scripts show the whole range from creating classes to security. This one shows transactions. A transfer consists of five writes. Here the last write is invalid, so the database also undoes the debit before it. Statements that are expected to fail are part of the test.

## 5:00 Graph queries (75 s)

**In the application, open the Database Intelligence Lab. Run "Circular transfers" and point to the result, the time and the plan.**

> This query looks for money that returns to its start over three accounts. It has one pattern, and the last step ends at the account where it began. The Lab runs prepared queries only, with an account that cannot change anything.

## 6:15 Fraud detection and investigation (105 s)

**Open Alerts. Choose a circular transfer in the list, point to the money trail, and press J once for the next alert. Then open the highest-risk customer and show "Why this score".**

> Each line is an account, and time runs to the right. The red arrow is the money coming back. The risk engine checks ten rules. The score is a sum, and every part is explained. We chose the points ourselves; they were not learned from real cases.

**Open the record in the graph explorer. Expand one account. Then use Path to connect two customers.**

> Red borders mark high risk. I expand this account and see where the money went next. The path search answers how two people are connected.

**Add the view to a case. Open the case and show evidence and timeline.**

> The finding becomes evidence in a case, and the audit log records who added it.

## 8:00 Performance (60 s)

**Open Benchmarks.**

> With forty thousand transactions, finding one of them takes less than one millisecond with an index, and about a tenth of a second without. Following an account over four transfers stays below three milliseconds at every size. We measured only OrientDB, on one laptop, with one user. So we do not claim that it is faster than another database.

## 9:00 Security (30 s)

**Sign in as auditor and show that the menu has no user page and cases have no edit buttons.**

> The backend checks the role on every request. We also found that the default role of the backend's database account could give itself more rights. We closed that gap, and a test guards it.

## 9:30 Conclusion (30 s)

**Show slides 22 and 23.**

> Relationships are stored, not computed. That makes rings, chains and shared devices short queries. Next steps would be checking transactions as they arrive and testing with several servers. Thank you for watching.

## Recording checklist

- [ ] Screen at 1920 × 1080, browser zoom 100%, notifications off
- [ ] Test the microphone with a 10-second sample
- [ ] `.env`, password managers and other windows closed
- [ ] Sign in before recording, so that no password is typed on screen
- [ ] Studio already open and signed in as `admin`
- [ ] Laptop connected to the power supply
- [ ] Watch the whole video once: sound, readable text, no private data
- [ ] Length between 8 and 12 minutes
