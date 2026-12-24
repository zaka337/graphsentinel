"""Deterministic synthetic financial dataset.

The same seed always gives the same data. Only raw facts are created here: customers, accounts,
movements, devices and addresses. Suspicious scenarios are planted among normal activity and
listed separately in Dataset.planted, which is used for checking and never stored in the
database. The risk engine has to find them by itself.

Everything is invented. E-mail addresses use example.com, phone numbers the fictional 555-01xx
range, and IP addresses 198.18.0.0/15, a block reserved for testing (RFC 2544).
"""

from __future__ import annotations

import hashlib
import json
import random
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta

SEED = 20261130
END = datetime(2026, 11, 30, 23, 59, 59)
DAYS = 180
START = END.replace(hour=0, minute=0, second=0) - timedelta(days=DAYS - 1)

CUSTOMERS, SECOND_ACCOUNTS, MERCHANTS = 1200, 600, 120

FIRST = """Adam Aisha Alan Alina Amir Ana Andre Anita Bella Bilal Boris Carla Chen Clara Dana Daniel
Diego Elena Emil Emma Farah Felix Fiona George Grace Hana Hugo Ida Imran Iris Jack Jana Jonas Julia
Kamal Karin Kofi Lara Leo Lina Lucas Maya Milan Mina Nadia Nina Noah Nora Omar Oscar Paula Petra
Rafael Rania Rosa Samir Sara Sofia Tariq Tomas Uma Victor Wendy Yusuf Zara Zoe""".split()
LAST = """Abbot Ahmed Almeida Bauer Berg Blake Castro Chan Costa Dahl Diaz Ekman Farooq Fischer Flores
Garcia Haddad Hansen Hoffman Hussain Ito Jensen Kaya Keller Khan Klein Kovacs Kumar Larsen Lee Lopez
Malik Martin Mendes Meyer Moreau Nagy Novak Okafor Olsen Park Patel Pereira Popov Qureshi Reyes Rossi
Roy Santos Sato Schmidt Sharma Silva Singh Sousa Tanaka Torres Vega Wagner Weber Wong Yilmaz""".split()
CITIES = [("US", "Austin"), ("US", "Denver"), ("GB", "Leeds"), ("DE", "Bonn"), ("NL", "Utrecht"),
          ("ES", "Malaga"), ("PK", "Lahore"), ("CA", "Calgary"), ("IT", "Turin"), ("SE", "Uppsala")]
CATEGORIES = [("GROCERY", "LOW"), ("RESTAURANT", "LOW"), ("UTILITIES", "LOW"), ("PHARMACY", "LOW"),
              ("CLOTHING", "LOW"), ("TRAVEL", "MEDIUM"), ("ELECTRONICS", "MEDIUM"), ("JEWELLERY", "HIGH"),
              ("GAMING", "HIGH"), ("MONEY_SERVICE", "HIGH")]
SHOP_WORDS = ["Harbour", "Maple", "Summit", "Lantern", "Cobalt", "Willow", "Orchard", "Beacon", "Copper",
              "Meadow", "Granite", "Juniper"]
SYSTEMS = {"MOBILE": [("Android 14", "Chrome"), ("Android 15", "Chrome"), ("iOS 18", "Safari")],
           "DESKTOP": [("Windows 11", "Edge"), ("Windows 11", "Chrome"), ("macOS 15", "Safari"),
                       ("Ubuntu 24.04", "Firefox")],
           "TABLET": [("iPadOS 18", "Safari"), ("Android 14", "Chrome")]}


def text(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%d %H:%M:%S")


@dataclass
class Dataset:
    vertices: dict[str, list[dict]] = field(default_factory=lambda: defaultdict(list))
    edges: list[tuple[str, str, str, dict]] = field(default_factory=list)  # class, from, to, properties
    planted: list[dict] = field(default_factory=list)  # rule, subjects

    def counts(self) -> dict[str, dict[str, int]]:
        return {"vertices": {name: len(rows) for name, rows in sorted(self.vertices.items())},
                "edges": dict(sorted(Counter(edge[0] for edge in self.edges).items())),
                "planted": dict(sorted(Counter(case["rule"] for case in self.planted).items()))}

    def fingerprint(self) -> str:
        content = json.dumps([self.vertices, self.edges, self.planted], sort_keys=True)
        return hashlib.sha256(content.encode()).hexdigest()


class Generator:
    def __init__(self, seed: int = SEED):
        self.random = random.Random(seed)
        self.data = Dataset()
        self.movements: list[dict] = []  # amounts in cents
        self.accounts_of: dict[str, list[str]] = {}
        self.owner: dict[str, str] = {}
        self.home_ip: dict[str, str] = {}

    def build(self) -> Dataset:
        self._customers_and_accounts()
        self._merchants()
        # Customers are shuffled once and handed out, so no two scenarios share one by accident.
        self.free = [row["customerId"] for row in self.data.vertices["Customer"]]
        self.random.shuffle(self.free)
        self.dormant = {self._main(customer) for customer in self._take(12)}
        self._devices_and_addresses()
        self._normal_activity()
        self._suspicious_activity()
        self._store_movements()
        return self.data

    # ---- helpers

    def _take(self, count: int) -> list[str]:
        taken, self.free = self.free[:count], self.free[count:]
        return taken

    def _main(self, customer: str) -> str:
        return self.accounts_of[customer][0]

    def _moment(self, first_day: int = 0, last_day: int = DAYS - 1) -> datetime:
        day = self.random.randint(first_day, last_day)
        return START + timedelta(days=day, hours=self.random.randint(7, 21),
                                 minutes=self.random.randint(0, 59), seconds=self.random.randint(0, 59))

    def _edge(self, name: str, start: str, end: str, source: str, **properties) -> None:
        self.data.edges.append((name, start, end, {"source": source, **properties}))

    def _move(self, kind: str, sender: str | None, receiver: str | None, cents: int, when: datetime,
              channel: str, status: str = "COMPLETED", **metadata) -> dict:
        movement = {"kind": kind, "sender": sender, "receiver": receiver, "cents": cents, "when": when,
                    "channel": channel, "status": status, "metadata": metadata}
        self.movements.append(movement)
        return movement

    def _plant(self, rule: str, subjects: list[str]) -> None:
        self.data.planted.append({"rule": rule, "subjects": sorted(subjects)})

    # ---- entities

    def _customers_and_accounts(self) -> None:
        r = self.random
        for number in range(1, CUSTOMERS + 1):
            first, last = r.choice(FIRST), r.choice(LAST)
            registered = START - timedelta(days=r.randint(5, 2400))
            customer = f"C-{number:05}"
            self.data.vertices["Customer"].append({
                "customerId": customer, "fullName": f"{first} {last}",
                "email": f"{first}.{last}.{number}@example.com".lower(),
                "phone": f"+1-{r.randint(201, 989)}-555-01{r.randint(0, 99):02}",
                "nationalIdReference": f"SYN-{number:06}",
                "dateOfBirth": f"{r.randint(1945, 2006)}-{r.randint(1, 12):02}-{r.randint(1, 28):02}",
                "registrationDate": registered.strftime("%Y-%m-%d"),
                "riskLevel": "LOW", "riskScore": 0,
                "accountStatus": r.choices(["ACTIVE", "SUSPENDED", "CLOSED"], [97, 2, 1])[0],
                "createdAt": text(registered)})
            self.accounts_of[customer] = []
            self._account(customer, registered, r.choices(["CHECKING", "BUSINESS"], [85, 15])[0])
        for customer in r.sample(sorted(self.accounts_of), SECOND_ACCOUNTS):
            opened = START - timedelta(days=r.randint(1, 5))
            self._account(customer, opened, r.choices(["SAVINGS", "CHECKING"], [80, 20])[0])

    def _account(self, customer: str, opened: datetime, kind: str) -> None:
        number = len(self.owner) + 1
        account = f"A-{number:05}"
        self.owner[account] = customer
        self.accounts_of[customer].append(account)
        self.data.vertices["Account"].append({
            "accountId": account, "accountNumber": f"SYN-{number:010}", "accountType": kind,
            "currency": "USD", "accountStatus": "ACTIVE", "openedAt": text(opened),
            "riskScore": 0, "riskCategory": "LOW"})
        self._edge("OWNS", customer, account, "core-banking", relationshipCreatedAt=text(opened),
                   relationshipType="PRIMARY_HOLDER", confidence=1.0)

    def _merchants(self) -> None:
        r = self.random
        for number in range(1, MERCHANTS + 1):
            category, risk = CATEGORIES[(number - 1) % len(CATEGORIES)]
            name = f"{SHOP_WORDS[(number - 1) // len(CATEGORIES) % len(SHOP_WORDS)]} {category.replace('_', ' ').title()}"
            self.data.vertices["Merchant"].append({
                "merchantId": f"M-{number:03}", "merchantName": name, "category": category,
                "country": r.choice(CITIES)[0], "riskCategory": risk, "status": "ACTIVE"})

    def _address(self, proxy: bool = False) -> str:
        r, number = self.random, len(self.data.vertices["IPAddress"]) + 1
        country, city = r.choice(CITIES)
        self.data.vertices["IPAddress"].append({
            "ipId": f"IP-{number:05}", "ipAddress": f"198.{18 + number // 65536}.{number // 256 % 256}.{number % 256}",
            "country": country, "city": city, "isp": "Example Hosting" if proxy else f"Example Net {country}",
            "isProxy": proxy, "firstSeen": text(self._moment(0, 20)), "lastSeen": text(self._moment(160))})
        return f"IP-{number:05}"

    def _device(self, address: str) -> str:
        r, number = self.random, len(self.data.vertices["Device"]) + 1
        kind = r.choices(["MOBILE", "DESKTOP", "TABLET"], [65, 28, 7])[0]
        system, browser = r.choice(SYSTEMS[kind])
        fingerprint = hashlib.sha256(f"device-{number}".encode()).hexdigest()[:24]
        self.data.vertices["Device"].append({
            "deviceId": f"D-{number:05}", "deviceType": kind, "operatingSystem": system, "browser": browser,
            "firstSeen": text(self._moment(0, 20)), "lastSeen": text(self._moment(160)),
            "deviceFingerprint": f"syn-{fingerprint}"})
        self._edge("LOCATED_AT", f"D-{number:05}", address, "access-log")
        return f"D-{number:05}"

    def _uses(self, customer: str, device: str | None = None, address: str | None = None) -> None:
        first, last = text(self._moment(0, 40)), text(self._moment(150))
        if device:
            self._edge("USES_DEVICE", customer, device, "access-log", firstUsedAt=first, lastUsedAt=last)
        if address:
            self._edge("ACCESSED_FROM", customer, address, "access-log", firstAccessAt=first, lastAccessAt=last)

    def _devices_and_addresses(self) -> None:
        r = self.random
        everyone = sorted(self.accounts_of)
        r.shuffle(everyone)
        # 70 couples share a home address and one tablet or computer. Harmless: only two people.
        for index in range(0, 140, 2):
            pair = everyone[index:index + 2]
            address = self._address()
            shared = self._device(address)
            for customer in pair:
                self.home_ip[customer] = address
                self._uses(customer, shared, address)
            self._edge("ASSOCIATED_WITH", *pair, "customer-file", relationshipType="FAMILY", confidence=1.0)
        for customer in everyone:
            address = self.home_ip.setdefault(customer, "")
            if not address:
                address = self.home_ip[customer] = self._address()
                self._uses(customer, address=address)
            self._uses(customer, self._device(address))
            if r.random() < 0.12:
                self._uses(customer, self._device(address))
        # 25 offices: many customers behind one ordinary address. Harmless: not a proxy.
        for _ in range(25):
            address = self._address()
            for customer in r.sample(everyone, r.randint(5, 12)):
                self._uses(customer, address=address)
        # 40 private VPN users: a proxy, but with a single customer.
        for customer in r.sample(everyone, 40):
            self._uses(customer, address=self._address(proxy=True))

    # ---- normal activity

    def _normal_activity(self) -> None:
        r = self.random
        accounts = [account for account in self.owner if account not in self.dormant]
        shops = [row["merchantId"] for row in self.data.vertices["Merchant"]]
        for account in self.owner:
            last_day = 30 if account in self.dormant else DAYS - 1
            contacts = r.sample([other for other in accounts if other != account], 3)
            favourites = r.sample(shops, 4)
            for _ in range(r.randint(3, 8)):
                when = self._moment(0, last_day)
                kind = r.choices(["PAYMENT", "TRANSFER", "DEPOSIT", "WITHDRAWAL"], [50, 32, 11, 7])[0]
                status = r.choices(["COMPLETED", "FAILED", "REVERSED"], [96, 3, 1])[0]
                cents = min(max(int(r.lognormvariate(9.2, 1.0)), 300), 250_000)
                if kind == "PAYMENT":
                    self._move(kind, account, r.choice(favourites), cents, when, r.choice(["POS", "WEB", "MOBILE"]),
                               status, contactless=r.random() < 0.6)
                elif kind == "TRANSFER":
                    self._move(kind, account, r.choices(contacts, [6, 3, 1])[0], cents, when,
                               r.choice(["WEB", "MOBILE"]), status,
                               reference=r.choice(["rent", "shared bill", "gift", "invoice", "savings"]))
                elif kind == "DEPOSIT":
                    self._move(kind, None, account, cents * 3, when, r.choice(["BRANCH", "ATM"]), status)
                else:
                    self._move(kind, account, None, cents // 100 // 10 * 1000 + 2000, when, "ATM", status)
        # 15 genuine large purchases. They cross the amount threshold too: a flag is not proof.
        for customer in self._take(15):
            self._move("PAYMENT", self._main(customer), r.choice(shops), r.randint(10_500, 24_000) * 100,
                       self._moment(), "BRANCH", purpose="documented purchase")

    # ---- planted scenarios (rule numbers as in the risk engine)

    def _suspicious_activity(self) -> None:
        r = self.random
        receivers = [self._main(customer) for customer in self._take(200)]

        # Six organised groups: shared device, shared proxy and money that returns to its origin.
        for size in (3, 3, 3, 4, 4, 4):
            members = self._take(size)
            self._shared_device(members)
            self._shared_proxy(members)
            self._ring(members)
        for _ in range(8):
            self._shared_device(self._take(r.randint(3, 6)))
        for _ in range(6):
            self._shared_proxy(self._take(r.randint(3, 6)))
        for _ in range(9):
            self._ring(self._take(r.choice([3, 3, 4])))

        for customer in self._take(15):  # R03: a day full of card payments
            account, when = self._main(customer), self._moment(20, 170).replace(hour=1)
            for _ in range(r.randint(12, 18)):
                self._move("PAYMENT", account, f"M-{r.randint(1, MERCHANTS):03}", r.randint(500, 9000), when,
                           "POS", contactless=True)
                when += timedelta(minutes=r.randint(35, 70))
            self._plant("R03", [account])

        for customer in self._take(25):  # R04: one very large transfer
            account = self._main(customer)
            self._move("TRANSFER", account, r.choice(receivers), r.randint(12_000, 60_000) * 100,
                       self._moment(20), "BRANCH", reference="investment")
            self._plant("R04", [account])

        for customer in self._take(15):  # R05: many transfers within minutes
            account, when = self._main(customer), self._moment(20, 178)
            for target in r.sample(receivers, r.randint(6, 9)):
                self._move("TRANSFER", account, target, r.randint(8000, 60_000), when, "MOBILE",
                           reference="payout")
                when += timedelta(seconds=r.randint(40, 170))
            self._plant("R05", [account])

        for _ in range(15):  # R06: money passed on through a chain, a little less each time
            chain = [self._main(customer) for customer in self._take(r.randint(4, 6))]
            self._pass_on(chain, r.randint(3000, 9500) * 100, self._moment(20, 165))
            self._plant("R06", chain)

        for _ in range(12):  # R07: the same two accounts sending money back and forth
            first, second = (self._main(customer) for customer in self._take(2))
            for _ in range(r.randint(5, 7)):
                self._move("TRANSFER", first, second, r.randint(20_000, 90_000), self._moment(), "WEB")
                self._move("TRANSFER", second, first, r.randint(20_000, 90_000), self._moment(), "WEB")
            self._plant("R07", [first, second])

        for account in sorted(self.dormant):  # R08: silent for months, then a big transfer
            self._move("TRANSFER", account, r.choice(receivers), r.randint(3500, 9500) * 100,
                       self._moment(150), "WEB", reference="transfer")
            self._plant("R08", [account])

    def _shared_device(self, members: list[str]) -> None:
        device = self._device(self.home_ip[members[0]])
        for customer in members:
            self._uses(customer, device)
        self._plant("R01", members)

    def _shared_proxy(self, members: list[str]) -> None:
        address = self._address(proxy=True)
        for customer in members:
            self._uses(customer, address=address)
        self._plant("R02", members)

    def _ring(self, members: list[str]) -> None:
        accounts = [self._main(customer) for customer in members]
        self._pass_on([*accounts, accounts[0]], self.random.randint(2500, 9800) * 100, self._moment(20, 170))
        self._plant("R10", accounts)

    def _pass_on(self, path: list[str], cents: int, when: datetime) -> None:
        for sender, receiver in zip(path, path[1:]):
            self._move("TRANSFER", sender, receiver, cents, when, "WEB")
            cents = cents * self.random.randint(93, 99) // 100
            when += timedelta(minutes=self.random.randint(15, 600))

    # ---- turn movements into vertices, edges, totals and balances

    def _store_movements(self) -> None:
        r = self.random
        self.movements.sort(key=lambda m: (m["when"], m["sender"] or "", m["receiver"] or "", m["cents"]))
        change, lowest, last_seen = Counter(), Counter(), {}
        totals: dict[tuple, list] = {}
        for number, m in enumerate(self.movements, 1):
            key, when, sender, receiver = f"T-{number:06}", text(m["when"]), m["sender"], m["receiver"]
            row = {"transactionId": key, "amount": m["cents"] / 100, "currency": "USD", "transactionType": m["kind"],
                   "transactionStatus": m["status"], "timestamp": when, "channel": m["channel"],
                   "riskScore": 0, "riskCategory": "LOW"}
            if m["metadata"]:
                row["metadata"] = m["metadata"]
            self.data.vertices["Transaction"].append(row)
            if sender:
                self._edge("INITIATED", sender, key, "core-banking")
            if receiver:
                self._edge("RECEIVED_BY", key, receiver, "core-banking")
            for account in (sender, receiver):
                if account in self.owner:
                    last_seen[account] = when
            if m["status"] != "COMPLETED":
                continue
            if sender:
                change[sender] -= m["cents"]
                lowest[sender] = min(lowest[sender], change[sender])
            if receiver in self.owner:
                change[receiver] += m["cents"]
            if sender and receiver:
                name = "TRANSFERS_TO" if m["kind"] == "TRANSFER" else "PAYS"
                total = totals.setdefault((name, sender, receiver), [0, 0, when, when])
                total[0] += 1
                total[1] += m["cents"]
                total[3] = when
        for (name, sender, receiver), (count, cents, first, last) in totals.items():
            word, act = ("transferCount", "Transfer") if name == "TRANSFERS_TO" else ("paymentCount", "Payment")
            self._edge(name, sender, receiver, "core-banking", totalAmount=cents / 100,
                       **{word: count, f"first{act}At": first, f"last{act}At": last})
        for row in self.data.vertices["Account"]:
            account = row["accountId"]
            # High enough that the balance never drops below zero.
            opening = -lowest[account] + r.randint(5_000, 600_000)
            row["openingBalance"] = opening / 100
            row["currentBalance"] = (opening + change[account]) / 100
            row["lastActivityAt"] = last_seen.get(account, row["openedAt"])


def generate(seed: int = SEED) -> Dataset:
    return Generator(seed).build()


if __name__ == "__main__":
    dataset = generate()
    print(json.dumps({"seed": SEED, "fingerprint": dataset.fingerprint(), **dataset.counts()}, indent=2))
