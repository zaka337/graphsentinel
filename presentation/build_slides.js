// Builds GraphSentinel.pptx. Charts read database/evidence/benchmark.json; pictures come from screenshots/.
//   npm install pptxgenjs   (once, in any folder on NODE_PATH)
//   node presentation/build_slides.js
const fs = require("node:fs");
const path = require("node:path");
const pptxgen = require("pptxgenjs");

const ROOT = path.join(__dirname, "..");
const shot = (name) => path.join(ROOT, "screenshots", `${name}.png`);
const bench = JSON.parse(fs.readFileSync(path.join(ROOT, "database/evidence/benchmark.json"), "utf8"));
const sizes = bench.sizes;
const last = sizes.at(-1);
const avg = (key, customers = last.customers) => bench.results.find((r) => r.key === key && r.customers === customers).avgMs;
const ms = (value) => `${value < 100 ? value.toFixed(1) : Math.round(value)} ms`;
const tx = sizes.map((s) => s.transactions.toLocaleString("en-US"));

const INK = "14231C", MUTED = "4A5C53", ACCENT = "0F6044", ORANGE = "C4511A", WASH = "E9F2ED", LINE = "A7B9AF", WHITE = "FFFFFF", NIGHT = "10271E", RED = "B92533", PALE = "A9C0B4";
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "Financial Fraud Detection and Investigation System";
pres.subject = "Financial fraud detection with OrientDB";
pres.theme = { headFontFace: "Calibri", bodyFontFace: "Calibri" };

const TITLE = { name: "title", type: "title", x: 0.6, y: 0.4, w: 12.1, h: 0.85, fontSize: 34, bold: true, color: INK, align: "left", valign: "middle", margin: 0 };
pres.defineSlideMaster({
  title: "CONTENT", background: { color: WHITE },
  objects: [{ placeholder: { options: TITLE, text: "" } }, { text: { text: "GraphSentinel", options: { x: 0.6, y: 7.0, w: 4, h: 0.3, fontSize: 11, color: MUTED, margin: 0 } } }],
  slideNumber: { x: 12.1, y: 7.0, w: 0.6, h: 0.3, fontSize: 11, color: MUTED, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK", background: { color: NIGHT },
  objects: [{ placeholder: { options: { ...TITLE, y: 1.2, w: 6.4, h: 2, fontSize: 42, color: WHITE }, text: "" } }],
});

const slide = (title, notes, masterName = "CONTENT") => {
  const s = pres.addSlide({ masterName });
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
};
const text = (s, value, x, y, w, h, options = {}) =>
  s.addText(value, { x, y, w, h, fontSize: 16, color: INK, margin: 0, valign: "top", isTextBox: true, ...options });
const bullets = (s, items, x, y, w, h, options = {}) =>
  text(s, items.map((item, i) => ({ text: item, options: { bullet: { indent: 16 }, breakLine: i < items.length - 1 } })), x, y, w, h, { fontSize: 18, paraSpaceAfter: 10, ...options });
const box = (s, value, x, y, w, h, options = {}) =>
  s.addText(value, { shape: pres.ShapeType.rect, x, y, w, h, fontSize: 15, align: "center", valign: "middle", color: INK, fill: { color: WASH }, line: { color: LINE, width: 1 }, margin: 5, ...options });
const node = (s, value, cx, cy, options = {}) => {
  const { w = 1.7, h = 0.62, ...rest } = options;
  s.addText(value, { shape: pres.ShapeType.roundRect, rectRadius: 0.3, x: cx - w / 2, y: cy - h / 2, w, h, fontSize: 14, bold: true, align: "center", valign: "middle", color: WHITE, fill: { color: ACCENT }, margin: 2, ...rest });
};
const arrow = (s, x1, y1, x2, y2, options = {}) =>
  s.addShape(pres.ShapeType.line, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), flipH: x2 < x1, flipV: y2 < y1, line: { color: MUTED, width: 1.75, endArrowType: "triangle", ...options } });
const label = (s, value, x, y, w, options = {}) => text(s, value, x, y, w, 0.28, { fontSize: 12, color: MUTED, align: "center", ...options });
const table = (s, head, rows, x, y, w, colW, options = {}) =>
  s.addTable(
    [head.map((t) => ({ text: t, options: { bold: true, color: WHITE, fill: { color: ACCENT } } })), ...rows.map((row) => row.map((t) => ({ text: String(t) })))],
    { x, y, w, colW, fontSize: 15, color: INK, border: { type: "solid", pt: 0.75, color: "D3DFD8" }, valign: "middle", margin: [0.05, 0.1, 0.05, 0.1], ...options },
  );
const code = (s, value, x, y, w, h, options = {}) =>
  text(s, value, x, y, w, h, { fontFace: "Courier New", fontSize: 14, color: "E6F0EA", fill: { color: "10271E" }, margin: 12, valign: "middle", ...options });
const AXES = { catAxisLabelFontSize: 12, valAxisLabelFontSize: 12, catAxisLabelColor: MUTED, valAxisLabelColor: MUTED, catAxisLabelFontFace: "Calibri", valAxisLabelFontFace: "Calibri", valGridLine: { color: "D3DFD8", size: 0.75 }, catGridLine: { style: "none" }, showTitle: true, titleFontSize: 15, titleColor: INK, titleFontFace: "Calibri", legendFontFace: "Calibri", legendFontSize: 12, legendColor: MUTED, showCatAxisTitle: true, catAxisTitle: "Transactions in the database", catAxisTitleFontSize: 12, catAxisTitleColor: MUTED, valAxisMinVal: 0 };
const ring = (s, x, y, scale, ink) => {
  const at = [[x, y], [x + 3.4 * scale, y + 1.1 * scale], [x + 0.9 * scale, y + 3 * scale]];
  const flows = [["9,500", at[0], at[1]], ["9,400", at[1], at[2]], ["9,300", at[2], at[0]]];
  for (const [amount, [x1, y1], [x2, y2]] of flows) {
    const length = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / length, uy = (y2 - y1) / length, gap = 0.62 * scale + 0.1;
    arrow(s, x1 + ux * gap, y1 + uy * gap, x2 - ux * gap, y2 - uy * gap, { color: ink ? "F0935F" : ORANGE, width: 3 });
    text(s, amount, (x1 + x2) / 2 - uy * -0.5 - 0.45, (y1 + y2) / 2 - ux * 0.42 - 0.15, 0.9, 0.3, { fontSize: 14, bold: true, align: "center", color: ink ? "F0935F" : ORANGE });
  }
  ["Ana", "Ben", "Cara"].forEach((name, i) => {
    const r = 0.62 * scale;
    s.addText(name, { shape: pres.ShapeType.ellipse, x: at[i][0] - r, y: at[i][1] - r, w: 2 * r, h: 2 * r, fontSize: 18, bold: true, color: WHITE, align: "center", valign: "middle", fill: { color: ACCENT }, margin: 0 });
  });
};
const image = (s, name, x, y, w, alt) => s.addImage({ path: shot(name), x, y, w, h: (w * 900) / 1440, altText: alt });

let s = slide("Financial Fraud Detection and Investigation System", "Welcome. Our project is a financial fraud detection and investigation system called GraphSentinel. It finds and helps investigate suspicious patterns in financial data. It is built on OrientDB, which combines a graph and a document database. All data is invented.", "DARK");
text(s, "GraphSentinel, built on the OrientDB multi-model graph database", 0.6, 3.5, 5.8, 1, { fontSize: 22, color: "E6F0EA" });
text(s, "Advanced Database Management Systems\n[Student names and roll numbers]\n24 December 2026", 0.6, 5.4, 6, 1.2, { fontSize: 16, color: PALE });
ring(s, 8.1, 2.2, 1.1, true);

s = slide("Fraud hides in connections, not in single payments", "Three customers look unrelated. Money leaves Ana's account and comes back through Ben and Cara within 33 minutes. Each transfer alone looks ordinary. This is the example scenario of our scripts.");
ring(s, 1.7, 2.2, 1.15, false);
text(s, "Each transfer looks normal", 7.2, 1.8, 5.5, 0.4, { fontSize: 22, bold: true });
bullets(s, ["Three customers, three transfers", "Money returns to its origin in 33 minutes", "All three share one phone and one proxy address"], 7.2, 2.4, 5.5, 1.9);
text(s, "GraphSentinel stores these links and lets an investigator follow them, from the first alert to the closed case.", 7.2, 4.6, 5.5, 1.2, { fontSize: 18, color: MUTED });

s = slide("Investigators need links, reasons and records", "The problem has three parts. The question at the bottom is the one our system answers.");
[["Links", "Rules on single payments miss patterns across several accounts and devices."], ["Reasons", "A score without an explanation cannot justify a decision."], ["Records", "Alerts, evidence and notes in separate tools are hard to check later."]].forEach(([head, body], i) => {
  const x = 0.6 + i * 4.1;
  box(s, "", x, 1.7, 3.85, 2.9, { line: { color: WASH } });
  text(s, head, x + 0.3, 2.0, 3.25, 0.5, { fontSize: 24, bold: true, color: ACCENT });
  text(s, body, x + 0.3, 2.65, 3.25, 1.7, { fontSize: 18 });
});
text(s, "How can one database hold the network, find suspicious patterns, explain them and document the investigation?", 0.6, 5.2, 12.1, 1, { fontSize: 22, bold: true });

s = slide("In tables, every step of the money needs another join", "A relational database can answer these questions, with several joins or a recursive query. We did not measure one, so this slide is about how the question is written, not about speed.");
text(s, "Relational: three self-joins", 0.6, 1.5, 5.8, 0.4, { fontSize: 20, bold: true });
code(s, "SELECT ...\nFROM transfer t1\nJOIN transfer t2 ON t2.sender = t1.receiver\nJOIN transfer t3 ON t3.sender = t2.receiver\nWHERE t3.receiver = t1.sender", 0.6, 2.0, 5.8, 2.3);
text(s, "Graph: one pattern", 6.9, 1.5, 5.8, 0.4, { fontSize: 20, bold: true });
code(s, "MATCH {class: Account, as: a}\n  -TRANSFERS_TO-> {as: b}\n  -TRANSFERS_TO-> {as: c}\n  -TRANSFERS_TO-> {as: a}\nRETURN a, b, c", 6.9, 2.0, 5.8, 2.3);
bullets(s, ["Unknown path length: recursive query in tables, one function in the graph", "Separate systems for documents and audit logs add effort", "Speed against a relational database was not measured"], 0.6, 4.8, 12.1, 1.8);

s = slide("Five objectives guided the project", "Each objective was checked at the end; the results follow in the presentation.");
[["Model", "Customers, accounts, devices and cases as one graph"], ["Demonstrate", "DDL, DML, transactions, security and backup in 15 scripts"], ["Detect", "Ten patterns with scores that a person can check"], ["Investigate", "Graph explorer and cases, with rights for three roles"], ["Measure", "Repeated measurements on four dataset sizes"]].forEach(([head, body], i) => {
  const y = 1.55 + i * 1.03;
  text(s, String(i + 1), 0.6, y, 0.7, 0.75, { fontSize: 34, bold: true, color: ORANGE, valign: "middle" });
  text(s, head, 1.4, y, 2.6, 0.75, { fontSize: 22, bold: true, valign: "middle" });
  text(s, body, 4.0, y, 8.7, 0.75, { fontSize: 18, valign: "middle" });
});

s = slide("OrientDB joins graph and documents in one database", "We chose OrientDB because the project needs both models. The costs are real: a small community and gaps in the documentation, so we tested each feature before using it.");
table(s, ["The project needs", "OrientDB offers"], [["A network of people, accounts, devices", "Vertices and typed edges with properties"], ["Users, audit log, risk assessments", "Document classes"], ["Details that differ per payment channel", "Embedded documents"], ["Rings, paths, neighbours", "MATCH, shortestPath, TRAVERSE"], ["Valid data", "Constraints, unique indexes, transactions"]], 0.6, 1.6, 12.1, [5.6, 6.5], { fontSize: 18, rowH: 0.6 });
text(s, "The price: a small community and gaps in the documentation. Every feature was tested before use.", 0.6, 5.7, 12.1, 0.7, { fontSize: 18, color: MUTED });

s = slide("A vertex stores direct links to its edges", "On the left, the layers of one OrientDB server. On the right, why a traversal is quick: an index finds the first vertex, then stored links are followed.");
[["SQL, MATCH, TRAVERSE", "Studio and HTTP on port 2480, binary protocol on 2424"], ["Graph and document model", "Classes, inheritance, constraints, security"], ["Transactions and indexes", "Record versions, write-ahead log"], ["Local storage (plocal)", "Files on disk, cache in memory"]].forEach(([head, body], i) => {
  box(s, [{ text: head, options: { bold: true, fontSize: 18, breakLine: true } }, { text: body, options: { fontSize: 14, color: MUTED } }], 0.6, 1.6 + i * 1.2, 5.6, 1.05);
});
node(s, "Index", 7.7, 2.1, { fill: { color: MUTED }, w: 1.3 });
node(s, "Account A", 10.0, 2.1);
arrow(s, 8.4, 2.1, 9.1, 2.1);
node(s, "Account B", 8.4, 4.0); node(s, "Account C", 11.6, 4.0);
arrow(s, 9.7, 2.45, 8.7, 3.65, { color: ORANGE, width: 2.5 }); arrow(s, 10.3, 2.45, 11.3, 3.65, { color: ORANGE, width: 2.5 });
text(s, "The index is used once, to find the start. After that OrientDB follows stored links.", 7.0, 4.9, 5.7, 1.1, { fontSize: 18 });

s = slide("The browser never talks to the database", "Three layers. The backend is the only program that talks to OrientDB, with two limited accounts. The Lab uses the read-only one.");
const layers = [["Browser", "Pages and graph explorer"], ["Next.js", "Port 3000, passes requests on"], ["FastAPI", "Roles, validation, risk engine, SQL"], ["OrientDB 3.2.58", "Port 2480, this computer only"]];
layers.forEach(([head, body], i) => {
  const x = 0.6 + i * 3.17;
  box(s, [{ text: head, options: { bold: true, fontSize: 20, color: i === 3 ? WHITE : INK, breakLine: true } }, { text: body, options: { fontSize: 14, color: i === 3 ? WHITE : MUTED } }], x, 1.9, 2.55, 1.6, i === 3 ? { fill: { color: ACCENT } } : {});
  if (i < 3) arrow(s, x + 2.6, 2.7, x + 3.12, 2.7);
});
table(s, ["Database account", "Used by", "Cannot"], [["gs_app", "Backend", "Change the schema, roles or the audit log"], ["gs_reader", "Database Intelligence Lab", "Change anything, see logins"], ["admin, root", "Setup and Studio", "Not used by the application"]], 0.6, 4.2, 12.1, [2.6, 3.9, 5.6], { fontSize: 16, rowH: 0.5 });

s = slide("Ten vertex and thirteen edge classes model the case", "Follow the arrows: a customer owns an account, the account initiates a transaction, an alert leads to a case, and the case holds evidence.");
const P = { C: [2.0, 2.0], D: [2.0, 4.0], IP: [2.0, 6.0], A: [5.4, 2.0], T: [5.4, 4.0], M: [5.4, 6.0], AL: [8.8, 4.0], I: [11.4, 4.0], INV: [11.4, 2.0], E: [11.4, 6.0] };
const link = (a, b, name, lx, ly, lw = 1.7) => { const [x1, y1] = P[a], [x2, y2] = P[b]; if (x1 === x2) { const d = y2 > y1 ? 1 : -1; arrow(s, x1, y1 + 0.33 * d, x2, y2 - 0.33 * d); } else if (y1 === y2) { arrow(s, x1 + 0.87, y1, x2 - 0.87, y2); } else { arrow(s, x1 + 0.87, y1 + 0.15, x2 - 0.5, y2 - 0.33); } label(s, name, lx, ly, lw); };
link("C", "A", "OWNS", 2.85, 1.68); link("C", "D", "USES_DEVICE", 0.55, 2.85, 1.35); link("D", "IP", "LOCATED_AT", 0.55, 4.85, 1.35);
link("A", "T", "INITIATED", 4.1, 2.85, 1.2); link("T", "M", "RECEIVED_BY", 5.5, 4.85, 1.3); link("A", "AL", "GENERATED_ALERT", 6.95, 2.35, 1.8); link("T", "AL", "", 6.5, 3.7);
link("AL", "I", "INVESTIGATED_IN", 9.25, 3.3, 1.7); link("I", "INV", "ASSIGNED_TO", 11.55, 2.85, 1.2); link("I", "E", "CONTAINS_EVIDENCE", 9.5, 4.85, 1.8);
for (const [key, name] of Object.entries({ C: "Customer", D: "Device", IP: "IPAddress", A: "Account", T: "Transaction", M: "Merchant", AL: "Alert", I: "Investigation", INV: "Investigator", E: "Evidence" })) node(s, name, ...P[key]);
text(s, "Also: ACCESSED_FROM, ASSOCIATED_WITH, PAYS and TRANSFERS_TO", 7.0, 6.45, 5.7, 0.4, { fontSize: 14, color: MUTED });

s = slide("The database itself rejects invalid data", "The schema enforces the rules, whichever program writes. Users and audit events are documents because nobody traverses them.");
table(s, ["Rule", "How OrientDB enforces it"], [["A business key is unique and never changes", "MANDATORY, READONLY, unique index"], ["Amounts are not negative, scores are 0 to 100", "MIN and MAX on the property"], ["Only known status values", "REGEXP with a fixed list"], ["A customer cannot own a device", "Typed ends of each edge class"], ["No duplicate relationship", "Unique index on (out, in)"]], 0.6, 1.6, 7.6, [3.9, 3.7], { fontSize: 15, rowH: 0.62 });
[["10", "vertex classes"], ["13", "edge classes"], ["6", "document classes"], ["50", "indexes"]].forEach(([n, name], i) => {
  text(s, n, 8.8, 1.5 + i * 1.2, 1.5, 1, { fontSize: 48, bold: true, color: ACCENT, align: "right", valign: "middle" });
  text(s, name, 10.5, 1.5 + i * 1.2, 2.2, 1, { fontSize: 18, valign: "middle" });
});

s = slide("15 scripts demonstrate the database and check themselves", "The picture shows OrientDB Studio with a real result. Scripts state what they expect; a result that differs counts as a failure.");
image(s, "studio-query", 5.1, 1.55, 7.6, "OrientDB Studio with the result of a query");
[["DDL", "Classes, properties, indexes: 01 to 04"], ["DML", "Create, link, update, delete: 05 to 09"], ["Queries", "Select, graph, analytics: 10 to 12"], ["Control", "Security, transactions, validation: 13 to 15"]].forEach(([head, body], i) => {
  text(s, head, 0.6, 1.55 + i * 1.2, 4.1, 0.4, { fontSize: 20, bold: true, color: ACCENT });
  text(s, body, 0.6, 1.97 + i * 1.2, 4.1, 0.6, { fontSize: 16 });
});

s = slide("One pattern finds money that returns to its origin", "The Lab runs this query with parameters. The last step ends at the alias it began with. The comparison keeps each ring only once.");
code(s, "SELECT FROM (\n  MATCH {class: Account, as: a}\n    -TRANSFERS_TO-> {as: b}\n    -TRANSFERS_TO-> {as: c}\n    -TRANSFERS_TO-> {as: a}\n  RETURN a.accountId AS first,\n         b.accountId AS second,\n         c.accountId AS third)\nWHERE first < second\n  AND first < third", 0.6, 1.6, 5.4, 3.7);
text(s, `Average ${ms(avg("rings"))} over all accounts with ${last.transactions.toLocaleString("en-US")} transactions stored`, 0.6, 5.55, 5.4, 0.8, { fontSize: 18, bold: true });
image(s, "lab", 6.4, 1.6, 6.3, "Database Intelligence Lab with a query, its result and its execution time");

s = slide("Ten rules add up to a score that anyone can check", "The score is a sum of points, at most 100. We set the points ourselves. The engine found all 135 planted cases, which shows that the rules work as specified, not that they catch real fraud.");
s.addChart(pres.charts.BAR, [{ name: "Points", labels: ["Circular transfers", "Transfer chain", "Shared device", "Shared proxy", "Rapid sequence", "Dormant account", "High frequency", "Large transaction", "Back-and-forth", "Linked to flagged"], values: [40, 30, 25, 20, 20, 20, 15, 15, 15, 10] }], { x: 0.6, y: 1.5, w: 7.2, h: 5.2, barDir: "bar", catAxisOrientation: "maxMin", chartColors: [ACCENT], barGapWidthPct: 45, showLegend: false, showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 13, dataLabelColor: INK, valAxisHidden: true, ...AXES, valGridLine: { style: "none" }, showCatAxisTitle: false, title: "Points per rule", catAxisLabelFontSize: 14 });
text(s, "135 of 135", 8.4, 1.7, 4.3, 0.9, { fontSize: 48, bold: true, color: ACCENT });
text(s, "planted cases found", 8.4, 2.6, 4.3, 0.4, { fontSize: 18 });
bullets(s, ["25 is medium, 50 high, 75 critical", "Every score lists its rules and evidence", "Weights are our judgement, not learned", "A score is a reason to look, not proof"], 8.4, 3.5, 4.3, 2.8);

s = slide("From the graph to the case in one application", "Live demonstration: alert, explained score, graph explorer, path, case. If it cannot run, use the pictures in the screenshots folder.");
image(s, "graph-explorer", 0.6, 1.55, 7.6, "Graph explorer showing accounts, customers and devices around one customer");
image(s, "alerts", 8.6, 1.55, 4.1, "Alerts beside the chosen alert, with the money trail of a ring");
image(s, "case", 8.6, 4.3, 4.1, "Investigation with evidence and timeline");
text(s, "Demo: open an alert, read the score, follow the links, add the finding to a case", 0.6, 6.45, 7.6, 0.4, { fontSize: 15, color: MUTED });

s = slide(`An index makes one lookup ${Math.round(avg("lookup-id-without") / avg("lookup-id-with"))} times faster`, `At the largest size, with 40,218 transactions. Average of 30 runs per size after 5 warm-up runs, on one laptop with one client, including HTTP. An empty request takes ${ms(avg("empty"))}. Only OrientDB was measured.`);
const lines = (keys) => keys.map(([key, name]) => ({ name, labels: tx, values: sizes.map((z) => avg(key, z.customers)) }));
const chart = (data, x, w, title, colors) => s.addChart(pres.charts.LINE, data, { x, y: 1.45, w, h: 4.6, chartColors: colors, lineSize: 2.5, lineDataSymbolSize: 8, showLegend: true, legendPos: "b", ...AXES, title });
chart(lines([["lookup-id-with", "With index"], ["lookup-id-without", "Without index"]]), 0.6, 5.9, "Find one transaction (ms)", [ACCENT, ORANGE]);
chart(lines([["hops-3", "Within 3 transfers of one account"], ["rings", "All rings in the graph"]]), 6.8, 5.9, "Relationships (ms)", [ACCENT, ORANGE]);
text(s, "Average of 30 runs per size. One laptop, one client, OrientDB only: no claim about other databases.", 0.6, 6.25, 12.1, 0.5, { fontSize: 15, color: MUTED });

s = slide("Testing found a gap in a default database role", "OrientDB's default writer role can grant itself all rights. We found this by testing, closed it in script 13, and an automated test now checks it.");
text(s, "Finding", 0.6, 1.55, 6, 0.4, { fontSize: 20, bold: true, color: RED });
text(s, "The default role writer could give itself every right. With the backend's password, someone could have read all database accounts.", 0.6, 2.0, 6, 1.3, { fontSize: 18 });
text(s, "Fix", 0.6, 3.5, 6, 0.4, { fontSize: 20, bold: true, color: ACCENT });
text(s, "Roles and policies are now hidden from it. The audit log can only grow. Tests run as the limited accounts and prove both.", 0.6, 3.95, 6, 1.3, { fontSize: 18 });
text(s, "Backup: the restored copy matched the original in all 33 compared items.", 0.6, 5.5, 6, 0.8, { fontSize: 18 });
const TESTS = JSON.parse(fs.readFileSync(path.join(__dirname, "test_results.json"), "utf8"));
table(s, ["Automated check", "Passed"], TESTS, 7.1, 1.6, 5.6, [4.1, 1.5], { fontSize: 16, rowH: 0.62 });

s = slide("The limits point to the next steps", "We name the limits openly. Each has a next step.");
table(s, ["Limit today", "Next step"], [["Invented data, weights set by judgement", "Learn weights from decided cases, count false alarms"], ["Engine runs on request", "Check each transaction as it arrives"], ["One machine, one user in the measurements", "Several servers and many users at once"], ["Only OrientDB measured", "Same data and questions in a relational database"], ["Backup needs a stopped server (free edition)", "Replica server, or the Enterprise edition"], ["Plain HTTP on one computer", "HTTPS and a second factor"]], 0.6, 1.6, 12.1, [5.6, 6.5], { fontSize: 17, rowH: 0.65 });

s = slide("Relationships are data", "To conclude: rings, chains and shared devices become short queries, because relationships are stored. And the lesson of the project: test a database feature before a design depends on it. Thank you. Questions?", "DARK");
bullets(s, ["Rings, chains and shared devices become short queries", "One database holds the graph, the documents and the audit log", "Every score can be explained", "Test a feature before a design depends on it"], 0.6, 3.0, 6.6, 2.6, { fontSize: 20, color: "E6F0EA" });
text(s, "Thank you. Questions?", 0.6, 6.0, 6, 0.5, { fontSize: 20, bold: true, color: "F0935F" });
ring(s, 8.4, 2.2, 1.0, true);

pres.writeFile({ fileName: path.join(__dirname, "GraphSentinel.pptx") }).then((file) => console.log(file));
