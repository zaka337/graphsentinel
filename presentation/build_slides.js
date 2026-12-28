// Builds the slides. The design follows the application: every account is a line, money moves between the lines,
// and money that comes back is red. The names of the speakers are in team.json.
//   npm install pptxgenjs jszip   (once, in any folder on NODE_PATH; icons come from frontend/node_modules)
//   node presentation/build_slides.js
//   powershell -ExecutionPolicy Bypass -File presentation/finish_slides.ps1     adds links, animations and transitions
const fs = require("node:fs");
const path = require("node:path");
const pptxgen = require("pptxgenjs");
const JSZip = require("jszip");

const ROOT = path.join(__dirname, "..");
const web = (name) => require(path.join(ROOT, "frontend/node_modules", name));
const React = web("react"), { renderToStaticMarkup } = web("react-dom/server"), sharp = web("sharp"), lucide = web("lucide-react");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const { members, course, instructor, university } = read("presentation/team.json");
const TESTS = read("presentation/test_results.json");
const bench = read("database/evidence/benchmark.json");
const sizes = bench.sizes, last = sizes.at(-1);
const avg = (key, customers = last.customers) => bench.results.find((r) => r.key === key && r.customers === customers).avgMs;
const shot = (name) => path.join(ROOT, "screenshots", `${name}.png`);

const COLORS = { dk1: "12211A", lt1: "FBFCFA", dk2: "10291F", lt2: "E3EEE7", accent1: "0A5C43", accent2: "B3202C", accent3: "8FA295", accent4: "3F5248", accent5: "F67D86", accent6: "A9C0B2", hlink: "0A5C43", folHlink: "0A5C43" };
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "Financial Fraud Detection and Investigation System";
pres.subject = "GraphSentinel, built on OrientDB";
pres.theme = { headFontFace: "Segoe UI Semibold", bodyFontFace: "Segoe UI" };
const C = pres.SchemeColor, S = pres.ShapeType;
const INK = C.text1, PAPER = C.background1, NIGHT = C.text2, WASH = C.background2, GREEN = C.accent1, RED = C.accent2, LINE = C.accent3, MUTED = C.accent4, CORAL = C.accent5, PALE = C.accent6;
const MONO = "Consolas";

const TITLE = { name: "title", type: "title", x: 0.7, y: 0.42, w: 11.9, h: 1.0, fontSize: 30, color: INK, align: "left", valign: "middle", margin: 0 };
pres.defineSlideMaster({ title: "Content", background: { color: PAPER }, objects: [{ placeholder: { options: TITLE, text: "" } }], slideNumber: { x: 12.0, y: 6.98, w: 0.63, h: 0.3, fontSize: 11, color: MUTED, align: "right", margin: 0 } });
pres.defineSlideMaster({ title: "Dark", background: { color: NIGHT }, objects: [{ placeholder: { options: { ...TITLE, y: 0.6, fontSize: 34, color: PAPER }, text: "" } }] });
pres.defineSlideMaster({ title: "Cover", background: { color: NIGHT }, objects: [{ placeholder: { options: { ...TITLE, y: 0.7, w: 9.6, h: 1.6, fontSize: 42, color: PAPER }, text: "" } }] });

// ---- what finish_slides.ps1 adds afterwards -------------------------------------------------------------------
const plan = [], numberOf = {};
let s, now;
const PARTS = [["Problem", "agenda"], ["Database", "part2"], ["Detection", "part3"], ["Application", "part4"]];
const SECTIONS = ["1 Problem", "2 Database", "3 Detection", "4 Application", "Conclusion", "Opened by a click"];
SECTIONS.forEach((title) => pres.addSection({ title }));

function add(key, title, notes, { part = 0, dark = false, layout = dark ? "Dark" : "Content", section = part, hidden = false, move = "fade" } = {}) {
  s = pres.addSlide({ masterName: layout, sectionTitle: SECTIONS[section] });
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  if (hidden) s.hidden = true;
  numberOf[key] = plan.length + 1;
  now = { key, move, links: [], steps: [] };
  plan.push(now);
  if (layout === "Content") {
    const strip = part < 4 ? part : -1;
    PARTS.forEach(([name, target], i) => {
      const on = i === strip;
      text(`${i + 1}  ${name}`, 0.7 + i * 1.75, 6.93, 1.65, 0.38, { fontSize: 12, bold: on, color: on ? GREEN : MUTED, valign: "middle", objectName: `Go to part ${i + 1}` });
      link(`Go to part ${i + 1}`, target);
    });
  }
}
/** Clicking the shape opens a slide, an address, or "back". */
const link = (name, to) => now.links.push({ name, to });
/** One step of an animation. on: "click", "after" the step before, or "with" it. */
const step = (names, { on = "click", effect = "fade", from = "left", ms = 450 } = {}) => now.steps.push({ names: [names].flat(), on, effect, from, ms });

// ---- drawing --------------------------------------------------------------------------------------------------
let serial = 0;
const named = (options, prefix) => ({ ...options, objectName: options.objectName ?? `${prefix} ${++serial}` });
function text(value, x, y, w, h, options = {}) {
  s.addText(value, { x, y, w, h, fontSize: 16, color: INK, margin: 0, valign: "top", isTextBox: true, ...named(options, "Text") });
}
const shape = (kind, x, y, w, h, options = {}) => s.addShape(kind, { x, y, w, h, ...named(options, "Shape") });
const block = (value, x, y, w, h, options = {}) =>
  s.addText(value, { shape: S.rect, x, y, w, h, fontSize: 15, align: "center", valign: "middle", color: INK, fill: { color: WASH }, margin: 5, ...named(options, "Block") });
const line = (x1, y1, x2, y2, options = {}, name) =>
  shape(S.line, Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), { flipH: x2 < x1, flipV: y2 < y1, line: { color: LINE, width: 1.5, ...options }, objectName: name });
const flow = (x1, y1, x2, y2, name, options = {}) => line(x1, y1, x2, y2, { color: GREEN, width: 4, beginArrowType: "oval", endArrowType: "triangle", ...options }, name);
/** The arrow of money that comes back: a curve that bulges to the right. */
const back = (x, yFrom, yTo, name, { color = RED, width = 4, bulge = 0.55 } = {}) => {
  const h = Math.abs(yFrom - yTo), up = yTo < yFrom, a = up ? h : 0, b = up ? 0 : h;
  shape(S.custGeom, x, Math.min(yFrom, yTo), bulge, h, {
    points: [{ x: 0, y: a, moveTo: true }, { x: 0, y: b, curve: { type: "cubic", x1: bulge * 1.33, y1: a + (b - a) * 0.3, x2: bulge * 1.33, y2: a + (b - a) * 0.7 } }],
    line: { color, width, beginArrowType: "oval", endArrowType: "triangle" }, objectName: name });
};
const icons = {}, crops = {};
async function drawIcons() {
  const wanted = { customer: "UserRound", account: "Landmark", device: "Smartphone", ip: "Globe", merchant: "Store", transaction: "ArrowLeftRight", alert: "Bell", case: "BriefcaseBusiness", investigator: "UserRoundCheck", evidence: "FileText", log: "ScrollText", score: "Gauge", rule: "ListChecks", session: "KeyRound", bench: "Timer", user: "Users", stop: "X", ok: "Check", lock: "Lock", play: "Play", again: "Undo2" };
  for (const [key, name] of Object.entries(wanted))
    for (const [tone, color] of [["green", COLORS.accent1], ["white", COLORS.lt1], ["red", COLORS.accent2]]) {
      if (!lucide[name]) throw new Error(`No icon ${name}`);
      const svg = renderToStaticMarkup(React.createElement(lucide[name], { color: `#${color}`, size: 256, strokeWidth: 1.75 }));
      icons[`${key}-${tone}`] = "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
    }
}
const icon = (kind, tone, cx, cy, size, options = {}) => s.addImage({ data: icons[`${kind}-${tone}`], x: cx - size / 2, y: cy - size / 2, w: size, h: size, altText: kind, ...named(options, "Icon") });
/** A record as the graph explorer draws it: a circle with its icon, the name below. */
function record(kind, name, cx, cy, { r = 0.36, risk = false, on = false, id = name, size = 13, below = true, w = 1.6, mask = false } = {}) {
  s.addShape(S.ellipse, { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, fill: { color: on ? GREEN : PAPER }, line: { color: risk ? RED : GREEN, width: risk ? 3 : 1.75 }, objectName: `Circle ${id}` });
  icon(kind, on ? "white" : risk ? "red" : "green", cx, cy, r * 1.05, { objectName: `Icon ${id}` });
  if (below) text(name, cx - w / 2, cy + r + 0.05, w, 0.28, { fontSize: size, bold: on, align: "center", objectName: `Name ${id}`, ...(mask ? { fill: { color: PAPER } } : {}) });
}
const picture = (name, x, y, w, alt, options = {}) => s.addImage({ path: shot(name), x, y, w, h: (w * 1350) / 2160, altText: alt, ...named(options, "Picture") });
const code = (lines, x, y, w, h, size = 16) => {
  shape(S.rect, x, y, w, h, { fill: { color: NIGHT } });
  text(lines.map(([value, hot], i) => ({ text: value, options: { color: hot ? PAPER : PALE, bold: !!hot, breakLine: i < lines.length - 1 } })), x + 0.3, y + 0.2, w - 0.5, h - 0.4, { fontFace: MONO, fontSize: size, valign: "middle" });
};
const speaker = (i, seconds, words) => `${members[i]}, about ${seconds} seconds\n\n${words}`;
const HANDOVER = (i) => `\n\nHand over to ${members[i]}.`;

// ---- the trail, on dark ---------------------------------------------------------------------------------------
const RING = [["Ana", "Ben", "9,500", "14:05"], ["Ben", "Cara", "9,400", "14:21"], ["Cara", "Ana", "9,300", "14:38"]];
/** The four speakers as lines; every handover is a transfer, and the red one returns to the opening question. The last speaker also closes the talk. */
function roster(active) {
  const y = (i) => 2.35 + i * 1.08, x = (i) => 3.55 + i * 2.1;
  const what = ["The problem and the idea", "How OrientDB stores it", "How fraud is found", "The system and its proof"];
  for (let i = 0; i < 4; i++) {
    const on = active === i || active === "all";
    text(members[i], 0.7, y(i) - 0.32, 2.6, 0.34, { fontSize: 16, bold: true, color: on ? PAPER : PALE, valign: "middle" });
    text(what[i], 0.7, y(i) + 0.03, 2.7, 0.3, { fontSize: 13, color: PALE, valign: "middle" });
    line(3.55, y(i), 12.63, y(i), { color: MUTED, width: 1.5 });
  }
  for (let i = 0; i < 3; i++) {
    const on = active === "all" || active === i + 1;
    flow(x(i) + 1.55, y(i) + 0.3, x(i) + 1.55, y(i + 1) - 0.06, `Handover ${i + 1}`, { color: on ? PAPER : MUTED, width: on ? 4 : 2.5 });
  }
  back(12.0, y(3), y(0) + 0.05, "Return", { color: active === "all" || active === "end" ? CORAL : MUTED, width: active === "all" || active === "end" ? 4 : 2.5 });
  for (let i = 0; i < 4; i++) {
    const on = active === "all" || active === i;
    block(PARTS[i][0], x(i), y(i) - 0.3, 1.85, 0.6, { fontSize: 16, bold: true, color: on ? NIGHT : PALE, fill: { color: on ? PAPER : GREEN }, objectName: `Part ${i + 1}` });
    link(`Part ${i + 1}`, i === 0 ? "question" : PARTS[i][1]);
  }
}

async function build() {
  await drawIcons();
  // The part of each screenshot that matters, large enough to recognise: left, top, width (height follows).
  for (const [name, [left, top, width]] of Object.entries({ alerts: [1115, 150, 1021], customer: [310, 215, 800], "graph-explorer": [485, 480, 660], case: [310, 130, 900] }))
    crops[name] = "image/png;base64," + (await sharp(shot(name)).extract({ left, top, width, height: Math.round((width * 2.7) / 2.81) }).toBuffer()).toString("base64");

  // ==== Part 1 =================================================================================================
  add("cover", "Financial Fraud Detection and Investigation System", speaker(0, 30, "Welcome. We are a group of four, and our project is a financial fraud detection and investigation system. We call it GraphSentinel. It is built on OrientDB, which combines a graph and a document database.\n\nLook at the lines below. Each line is one bank account, and each arrow is a transfer. The red arrow is money that comes back to where it started. We will follow this one case through the whole presentation.\n\nAll people and transactions are invented."), { layout: "Cover" });
  text("GraphSentinel, built on the OrientDB multi-model graph database", 0.7, 2.35, 9.6, 0.45, { fontSize: 20, color: PALE });
  const Y = [3.65, 4.55, 5.45];
  ["Ana", "Ben", "Cara"].forEach((name, i) => { text(name, 0.7, Y[i] - 0.2, 1.2, 0.4, { fontSize: 18, bold: true, color: PAPER, valign: "middle" }); line(2.0, Y[i], 13.33, Y[i], { color: PALE, width: 1.25 }); });
  flow(3.6, Y[0], 3.6, Y[1], "Transfer 1", { color: PAPER }); text("9,500", 3.8, Y[0] + 0.25, 1.2, 0.4, { fontSize: 20, color: PAPER, fontFace: MONO, valign: "middle", objectName: "Amount 1" });
  flow(6.9, Y[1], 6.9, Y[2], "Transfer 2", { color: PAPER }); text("9,400", 7.1, Y[1] + 0.25, 1.2, 0.4, { fontSize: 20, color: PAPER, fontFace: MONO, valign: "middle", objectName: "Amount 2" });
  back(10.4, Y[2], Y[0] + 0.03, "Transfer 3", { color: CORAL, width: 5, bulge: 0.8 }); text("9,300", 11.35, Y[1] - 0.45, 1.2, 0.4, { fontSize: 20, bold: true, color: CORAL, fontFace: MONO, valign: "middle", objectName: "Amount 3" });
  step(["Transfer 1", "Amount 1"], { on: "after", effect: "wipe", from: "top" }); step(["Transfer 2", "Amount 2"], { on: "after", effect: "wipe", from: "top" }); step(["Transfer 3", "Amount 3"], { on: "after", effect: "wipe", from: "bottom", ms: 800 });
  text(members.join("     "), 0.7, 6.3, 11.9, 0.35, { fontSize: 16, bold: true, color: PAPER, objectName: "Names" });
  text(`${course}, ${instructor}, ${university}, 24 December 2026`, 0.7, 6.68, 11.9, 0.3, { fontSize: 14, color: PALE });

  add("agenda", "One case, passed on by four speakers", speaker(0, 25, "This is our plan, drawn like a money trail. I explain the problem. Then the database, then how fraud is detected, then the finished application with its tests. At the end the trail comes back to our first question, with the conclusion.\n\n(Every box is a link. Click one to jump to that part.)"), { dark: true });
  roster("all");
  step("Handover 1", { on: "after", effect: "wipe", from: "top", ms: 300 }); step("Handover 2", { on: "after", effect: "wipe", from: "top", ms: 300 }); step("Handover 3", { on: "after", effect: "wipe", from: "top", ms: 300 }); step("Return", { on: "after", effect: "wipe", from: "bottom", ms: 700 });

  add("question", "Which of these transfers would you stop?", speaker(0, 40, "A question for you. These are three transfers from one afternoon. Which one would you stop?\n\n(Wait for an answer. Click the row that the audience chooses; every row leads on.)"));
  RING.forEach(([from, to, amount, time], i) => {
    const y = 1.75 + i * 1.5;
    block("", 0.7, y, 11.93, 1.2, { objectName: `Row ${i + 1}` });
    text(time, 1.05, y, 1.5, 1.2, { fontSize: 20, color: MUTED, fontFace: MONO, valign: "middle", objectName: `!!time${i}` });
    icon("customer", "green", 3.2, y + 0.6, 0.5); text(from, 3.6, y, 1.4, 1.2, { fontSize: 24, bold: true, valign: "middle", objectName: `From ${i + 1}` });
    line(5.0, y + 0.6, 6.5, y + 0.6, { color: GREEN, width: 4, beginArrowType: "oval", endArrowType: "triangle" }, `!!flow${i}`);
    icon("customer", "green", 7.2, y + 0.6, 0.5); text(to, 7.6, y, 1.4, 1.2, { fontSize: 24, bold: true, valign: "middle", objectName: `To ${i + 1}` });
    text(amount, 9.6, y, 2.6, 1.2, { fontSize: 28, fontFace: MONO, align: "right", valign: "middle", objectName: `!!amount${i}` });
    [`Row ${i + 1}`, `From ${i + 1}`, `To ${i + 1}`, `!!amount${i}`].forEach((name) => link(name, "trail"));
  });
  text("Click the one you suspect", 0.7, 6.3, 11.9, 0.35, { fontSize: 16, color: MUTED });

  add("trail", "None alone. Together, the money is back after 33 minutes", speaker(0, 40, "Each transfer looks normal. Now we draw the same three as a trail. Every line is an account and time runs to the right. Money leaves Ana, passes Ben and Cara, and returns to Ana 33 minutes later. 200 of the 9,500 dollars stayed behind on the way.\n\nThis drawing is also the main picture in our application."), { move: "morph" });
  const L = [2.2, 3.65, 5.1], TX = [3.7, 6.75, 10.0];
  [["Ana", "DEMO-A1"], ["Ben", "DEMO-A2"], ["Cara", "DEMO-A3"]].forEach(([name, id], i) => { text(name, 0.7, L[i] - 0.36, 1.6, 0.36, { fontSize: 20, bold: true, valign: "middle" }); text(id, 0.7, L[i] + 0.02, 1.6, 0.3, { fontSize: 13, fontFace: MONO, color: MUTED, valign: "middle" }); line(2.4, L[i], 12.63, L[i], { width: 1.75 }); });
  flow(TX[0], L[0], TX[0], L[1], "!!flow0", { width: 5 }); flow(TX[1], L[1], TX[1], L[2], "!!flow1", { width: 5 }); back(TX[2], L[2], L[0] + 0.03, "!!flow2", { width: 6, bulge: 0.95 });
  text("9,500", TX[0] + 0.25, L[0] + 0.48, 1.6, 0.5, { fontSize: 24, fontFace: MONO, valign: "middle", objectName: "!!amount0" }); text("9,400", TX[1] + 0.25, L[1] + 0.48, 1.6, 0.5, { fontSize: 24, fontFace: MONO, valign: "middle", objectName: "!!amount1" }); text("9,300", TX[2] + 1.1, L[1] - 0.72, 1.6, 0.5, { fontSize: 24, bold: true, color: RED, fontFace: MONO, valign: "middle", objectName: "!!amount2" });
  TX.forEach((x, i) => { line(x, 5.5, x, 5.65, { width: 1.5 }); text(RING[i][3], x - 0.6, 5.7, 1.2, 0.35, { fontSize: 16, fontFace: MONO, color: MUTED, align: "center", objectName: `!!time${i}` }); });
  text("16 min", TX[0], 6.1, TX[1] - TX[0], 0.32, { fontSize: 15, align: "center", color: MUTED }); text("17 min", TX[1], 6.1, TX[2] - TX[1], 0.32, { fontSize: 15, align: "center", color: MUTED });

  add("graph", "As a graph, the same case shows even more", speaker(0, 40, "Now the same three people as a graph. The ring of money is on the outside.\n\n(Click) In the middle is one phone, used by all three. (Click) And one proxy address, from which all three signed in.\n\nNone of this is visible in a list of payments. The evidence is in the connections."), { move: "morph" });
  const G = { Ana: [4.2, 2.35], Ben: [7.35, 5.65], Cara: [1.35, 5.65], phone: [3.45, 4.35], proxy: [5.05, 4.35] };
  const between = (a, b, gap = 0.55, end = gap) => { const [x1, y1] = G[a], [x2, y2] = G[b], d = Math.hypot(x2 - x1, y2 - y1), ux = ((x2 - x1) / d) * gap, uy = ((y2 - y1) / d) * gap; return [x1 + ux, y1 + uy, x2 - (ux * end) / gap, y2 - (uy * end) / gap]; };
  ["phone", "proxy"].forEach((thing) => ["Ana", "Ben", "Cara"].forEach((who) => line(...between(who, thing, who === "Ana" ? 0.95 : 0.6, 0.45), { color: LINE, width: 1.75, dashType: thing === "phone" ? "dash" : "sysDot" }, `${thing} ${who}`)));
  flow(...between("Ana", "Ben"), "!!flow0", { width: 5 }); flow(...between("Ben", "Cara"), "!!flow1", { width: 5 }); line(...between("Cara", "Ana"), { color: RED, width: 6, beginArrowType: "oval", endArrowType: "triangle" }, "!!flow2");
  text("9,500", 6.05, 3.55, 1.2, 0.4, { fontSize: 18, fontFace: MONO, objectName: "!!amount0" }); text("9,400", 3.75, 5.75, 1.2, 0.4, { fontSize: 18, fontFace: MONO, align: "center", objectName: "!!amount1" }); text("9,300", 1.45, 3.55, 1.1, 0.4, { fontSize: 18, bold: true, color: RED, fontFace: MONO, align: "right", objectName: "!!amount2" });
  for (const who of ["Ana", "Ben", "Cara"]) record("customer", who, ...G[who], { r: 0.45, risk: true, size: 18, w: 0.8 });
  record("device", "Phone", ...G.phone, { r: 0.4, size: 14, w: 0.7, mask: true }); record("ip", "Proxy", ...G.proxy, { r: 0.4, size: 14, w: 0.7, mask: true });
  [["account", "red", "One ring", "The money returns to its start through two other accounts"], ["device", "green", "One phone", "All three customers use the same device"], ["ip", "green", "One proxy address", "All three signed in through it"]].forEach(([kind, tone, head, body], i) => { const y = 2.0 + i * 1.5; icon(kind, tone, 9.05, y + 0.35, 0.55, { objectName: `Fact icon ${i}` }); text(head, 9.6, y, 3.1, 0.4, { fontSize: 22, bold: true, color: i ? INK : RED, objectName: `Fact ${i}` }); text(body, 9.6, y + 0.44, 3.05, 0.75, { fontSize: 16, color: MUTED, objectName: `Fact text ${i}` }); });
  step(["Circle Phone", "Icon Phone", "Name Phone", "phone Ana", "phone Ben", "phone Cara", "Fact icon 1", "Fact 1", "Fact text 1"]); step(["Circle Proxy", "Icon Proxy", "Name Proxy", "proxy Ana", "proxy Ben", "proxy Cara", "Fact icon 2", "Fact 2", "Fact text 2"]);

  add("join", "A table joins at every step. A graph follows the link", speaker(0, 40, "Why a graph database? In a relational database, following the money needs another join at every step, and each join searches the transfers again. In OrientDB, the relationship is stored in the record itself, so a step just follows it. The query even looks like the drawing.\n\nTo be fair: we did not measure a relational database. This slide compares how the question is written, not the speed." + HANDOVER(1)));
  text("Relational", 0.7, 1.6, 5.7, 0.4, { fontSize: 20, bold: true }); text("Graph", 6.93, 1.6, 5.7, 0.4, { fontSize: 20, bold: true, color: GREEN });
  for (let i = 0; i < 3; i++) {
    const x = 0.7 + i * 2.05;
    for (let r = 0; r < 4; r++) shape(S.rect, x, 2.2 + r * 0.28, 1.35, 0.24, { fill: { color: r === [1, 3, 0][i] ? GREEN : WASH } });
    if (i < 2) line(x + 1.4, 2.2 + [1, 3][i] * 0.28 + 0.12, x + 2.0, 2.2 + [3, 0][i] * 0.28 + 0.12, { color: GREEN, width: 2.5, endArrowType: "triangle" });
  }
  [["account", "Ana"], ["account", "Ben"], ["account", "Cara"]].forEach(([kind, name], i) => { record(kind, name, 7.35 + i * 2.35, 2.6, { id: `chain ${name}`, r: 0.38 }); if (i < 2) flow(7.85 + i * 2.35, 2.6, 9.2 + i * 2.35, 2.6, `chain flow ${i}`); });
  code([["SELECT ... FROM transfer t1"], ["JOIN transfer t2 ON t2.sender = t1.receiver", 1], ["JOIN transfer t3 ON t3.sender = t2.receiver", 1], ["WHERE t3.receiver = t1.sender"]], 0.7, 3.6, 5.7, 1.75, 14);
  code([["MATCH {class: Account, as: a}"], ["  -TRANSFERS_TO-> {as: b}", 1], ["  -TRANSFERS_TO-> {as: c}", 1], ["  -TRANSFERS_TO-> {as: a}", 1]], 6.93, 3.6, 5.7, 1.75, 14);
  text("Each join searches the transfers again", 0.7, 5.6, 5.7, 0.4, { fontSize: 18 }); text("Each step follows a link stored in the record", 6.93, 5.6, 5.7, 0.4, { fontSize: 18 });
  text("This compares how the question is written. We did not measure a relational database.", 0.7, 6.3, 11.9, 0.3, { fontSize: 14, color: MUTED });

  // ==== Part 2 =================================================================================================
  add("part2", "Part 2: How OrientDB stores the case", speaker(1, 10, "Thank you. I will show how our database stores this case."), { part: 1, dark: true });
  roster(1);

  add("orientdb", "One database holds the network and its documents", speaker(1, 45, "OrientDB is a multi-model database. On the left is the graph: customers, accounts and devices, with their connections. On the right are documents: users, the audit log and the risk assessments. Nobody follows connections between those, so they do not need to be in the graph.\n\nBoth sides share one query language and one transaction. A change and its audit entry are saved together or not at all.\n\nThe price: OrientDB has a small community and gaps in the documentation, so we tested every feature before we used it."), { part: 1 });
  shape(S.rect, 0.7, 1.65, 11.93, 4.0, { fill: { color: WASH } });
  text("Graph: who is connected to whom", 1.1, 1.9, 5.4, 0.4, { fontSize: 18, bold: true, color: GREEN }); text("Documents: records on their own", 7.4, 1.9, 5, 0.4, { fontSize: 18, bold: true, color: GREEN });
  const N = [["customer", 1.8, 3.1], ["account", 3.6, 2.95], ["account", 5.5, 3.3], ["device", 1.75, 4.75], ["transaction", 3.7, 4.65], ["merchant", 5.55, 4.8]];
  [[0, 1], [1, 2], [0, 3], [1, 4], [4, 5]].forEach(([a, b]) => line(N[a][1], N[a][2], N[b][1], N[b][2], { color: GREEN, width: 2.25 })); N.forEach(([kind, x, y], i) => record(kind, "", x, y, { id: `mini ${i}`, r: 0.38, below: false }));
  line(6.85, 1.95, 6.85, 5.35, { width: 1.25, dashType: "dash" });
  [["user", "Users"], ["session", "Sessions"], ["log", "Audit log"], ["score", "Risk assessments"], ["rule", "Risk rules"], ["bench", "Benchmark runs"]].forEach(([kind, name], i) => { const x = 7.4 + (i % 2) * 2.55, y = 2.55 + Math.floor(i / 2) * 0.98; shape(S.rect, x, y, 2.4, 0.8, { fill: { color: PAPER } }); icon(kind, "green", x + 0.4, y + 0.4, 0.38); text(name, x + 0.75, y, 1.65, 0.8, { fontSize: 14, valign: "middle" }); });
  block("One query language: SQL with MATCH and TRAVERSE", 0.7, 5.75, 5.9, 0.6, { fontSize: 16, bold: true, color: PAPER, fill: { color: GREEN } }); block("One transaction covers both sides", 6.73, 5.75, 5.9, 0.6, { fontSize: 16, bold: true, color: PAPER, fill: { color: GREEN } });

  const CLASSES = {
    Customer: ["customer", 1204, ["customerId, fullName, email", "riskScore, from 0 to 100", "accountStatus: active, suspended, closed"], "OWNS an account, USES_DEVICE, ACCESSED_FROM an address"],
    Account: ["account", 1804, ["accountNumber, accountType, currency", "currentBalance as an exact decimal", "riskScore and riskCategory"], "INITIATED a transaction, TRANSFERS_TO another account"],
    Transaction: ["transaction", 10618, ["amount, never below 0", "timestamp, channel, status", "metadata: details that differ per channel"], "RECEIVED_BY an account or a merchant"],
    Merchant: ["merchant", 124, ["merchantName, category, country", "riskCategory", "status: active or suspended"], "Receives payments from accounts (PAYS)"],
    Device: ["device", 1423, ["deviceType, operatingSystem", "deviceFingerprint, unique", "firstSeen and lastSeen"], "Used by customers, LOCATED_AT an address"],
    IPAddress: ["ip", 1209, ["ipAddress, country, city", "isProxy: yes or no", "firstSeen and lastSeen"], "Shows where customers signed in from"],
    Alert: ["alert", 161, ["alertType: the rule that fired", "severity and riskScore", "status: new, reviewed, linked, resolved"], "INVESTIGATED_IN a case"],
    Investigation: ["case", 61, ["title, priority, riskScore", "status: from open to closed", "resolution"], "ASSIGNED_TO an investigator, CONTAINS_EVIDENCE"],
    Investigator: ["investigator", 9, ["name, email, department", "status: active or inactive"], "Works on assigned cases"],
    Evidence: ["evidence", 82, ["evidenceType, description", "source", "metadata: for example a saved graph view"], "Belongs to one case"],
  };
  const AT = { Customer: [1.5, 2.15], Device: [1.5, 3.85], IPAddress: [1.5, 5.55], Account: [4.05, 2.15], Transaction: [4.05, 3.85], Merchant: [4.05, 5.55], Alert: [6.1, 3.85], Investigation: [8.0, 3.85], Investigator: [8.0, 2.15], Evidence: [8.0, 5.55] };
  const EDGES = [["Customer", "Account", "owns"], ["Customer", "Device", "uses"], ["Device", "IPAddress", "located at"], ["Account", "Transaction", "initiated"], ["Transaction", "Merchant", "received by"], ["Account", "Alert", "raised"], ["Transaction", "Alert", "raised"], ["Alert", "Investigation", "leads to"], ["Investigation", "Investigator", "assigned to"], ["Investigation", "Evidence", "contains"]];
  function model(chosen) {
    for (const [a, b, name] of EDGES) {
      const [x1, y1] = AT[a], [x2, y2] = AT[b], hot = chosen === a || chosen === b, look = { color: hot ? GREEN : LINE, width: hot ? 3 : 1.75, endArrowType: "triangle" }, words = { fontSize: 12, color: hot ? GREEN : MUTED, bold: hot };
      if (x1 === x2) { const down = y2 > y1; line(x1, down ? y1 + 0.7 : y1 - 0.4, x2, down ? y2 - 0.4 : y2 + 0.7, look); text(name, x1 + 0.12, (y1 + y2) / 2 + 0.02, 1.1, 0.26, words); }
      else if (y1 === y2) { line(x1 + 0.42, y1, x2 - 0.42, y2, look); text(name, x1 + 0.42, y1 - 0.3, x2 - x1 - 0.84, 0.26, { ...words, align: "center" }); }
      else { line(x1 + 0.38, y1 + 0.2, x2 - 0.25, y2 - 0.36, look); text(name, (x1 + x2) / 2 + 0.2, (y1 + y2) / 2 - 0.3, 0.8, 0.26, words); }
    }
    for (const [name, [x, y]] of Object.entries(AT)) { record(CLASSES[name][0], name, x, y, { on: chosen === name, r: 0.36, size: 13 }); for (const part of ["Circle", "Icon", "Name"]) link(`${part} ${name}`, `class ${name}`); }
    shape(S.rect, 9.35, 1.65, 3.28, 4.75, { fill: { color: WASH } });
  }
  add("model", "Ten kinds of records, connected by thirteen kinds of links", speaker(1, 60, "This is our data model. Follow the arrows: a customer owns an account, the account initiates a transaction, the transaction raises an alert, and the alert is investigated in a case with evidence.\n\nYou can click every class.\n\n(Click Customer, then Transaction, then Alert. The button 'Back to the model' or 'Continue' leads on. Ask the audience which class they want to see.)"), { part: 1 });
  model(null);
  text("Click a class to look inside", 9.6, 1.9, 2.8, 0.7, { fontSize: 18, bold: true });
  text("The map shows the main links.", 9.6, 6.05, 2.9, 0.3, { fontSize: 13, color: MUTED });
  [["10", "vertex classes"], ["13", "edge classes"], ["6", "document classes"], ["51", "indexes"]].forEach(([n, name], i) => { text(n, 9.6, 2.65 + i * 0.82, 0.95, 0.7, { fontSize: 32, bold: true, color: GREEN, valign: "middle" }); text(name, 10.6, 2.65 + i * 0.82, 1.95, 0.7, { fontSize: 16, valign: "middle" }); });

  add("gate", "The database itself refuses invalid data", speaker(1, 45, "The rules are in the schema, so they apply to every program that writes. We tried six writes in our scripts.\n\n(Click for each one.) The first is valid and is stored. A negative amount is refused. An unknown risk category is refused. A customer cannot own a phone, only an account. The same ownership cannot be recorded twice. And a customer ID can never change."), { part: 1 });
  shape(S.rect, 6.0, 1.65, 1.55, 4.95, { fill: { color: GREEN } }); icon("lock", "white", 6.775, 3.6, 0.6); text("Schema", 6.0, 4.0, 1.55, 0.4, { fontSize: 18, bold: true, color: PAPER, align: "center" });
  [["Transfer of 100 from Dan to Ana", "Stored", "All rules are met"], ["Amount of minus 5", "Refused", "MIN 0.01"], ["Risk category EXTREME", "Refused", "REGEXP: four known values"], ["Customer owns a phone", "Refused", "OWNS ends at an account"], ["Same ownership a second time", "Refused", "Unique index on both ends"], ["Change the ID of a customer", "Refused", "READONLY"]].forEach(([attempt, result, why], i) => {
    const y = 2.0 + i * 0.86, ok = i === 0;
    text(attempt, 0.7, y - 0.25, 4.1, 0.5, { fontSize: 17, valign: "middle", objectName: `Try ${i}` });
    line(4.75, y, ok ? 8.05 : 5.95, y, { color: ok ? GREEN : RED, width: 4, beginArrowType: "oval", endArrowType: ok ? "triangle" : "none" }, `Try line ${i}`);
    if (ok) { line(6.0, y, 7.55, y, { color: PAPER, width: 4 }, `Try pass ${i}`); }
    icon(ok ? "ok" : "stop", ok ? "green" : "red", 8.4, y, 0.42, { objectName: `Try icon ${i}` });
    text([{ text: `${result}  `, options: { bold: true, color: ok ? GREEN : RED } }, { text: why }], 8.8, y - 0.25, 3.9, 0.5, { fontSize: 16, valign: "middle", objectName: `Try result ${i}` });
    step([`Try ${i}`, `Try line ${i}`, ...(ok ? [`Try pass ${i}`] : []), `Try icon ${i}`, `Try result ${i}`], { effect: "wipe" });
  });

  add("transaction", "A transfer is five writes, or none", speaker(1, 45, "One transfer needs five writes: take money from one account, add it to the other, store the transaction, and connect it to both accounts. All five are saved together.\n\n(Click) Here we try a transfer of minus 5,000. The debit works, but the next write is invalid. The database undoes the debit as well. Our script checks the balance afterwards: still 8,100.\n\nFifteen scripts like this one cover the whole range, from creating classes to security, and each checks its own results." + HANDOVER(2)), { part: 1 });
  text("Transfer of 100", 0.7, 1.75, 4, 0.4, { fontSize: 20, bold: true }); line(0.7, 2.85, 12.63, 2.85, { width: 1.75 });
  ["Debit\nDan", "Credit\nAna", "Store the\ntransaction", "Link to\nthe sender", "Link to the\nreceiver"].forEach((value, i) => { block(value, 0.95 + i * 2.0, 2.45, 1.7, 0.8, { fontSize: 15, color: PAPER, fill: { color: GREEN }, objectName: `Write ${i}` }); });
  icon("ok", "green", 11.75, 2.45, 0.5, { objectName: "Saved icon" }); text("All five saved", 10.85, 3.0, 1.8, 0.35, { fontSize: 16, bold: true, align: "center", color: GREEN, objectName: "Saved" });
  text("Transfer of minus 5,000", 0.7, 4.05, 5, 0.4, { fontSize: 20, bold: true, objectName: "Bad title" }); line(0.7, 5.15, 12.63, 5.15, { width: 1.75 }, "Bad lane");
  block("Debit\nDan", 0.95, 4.75, 1.7, 0.8, { fontSize: 15, color: PAPER, fill: { color: GREEN }, objectName: "Bad 0" }); block("Store the\ntransaction", 2.95, 4.75, 1.7, 0.8, { fontSize: 15, color: PAPER, fill: { color: RED }, objectName: "Bad 1" });
  text("Refused: the amount is below 0", 4.9, 4.72, 4.5, 0.35, { fontSize: 16, bold: true, color: RED, objectName: "Bad reason" });
  shape(S.custGeom, 1.8, 5.6, 2.0, 0.5, { points: [{ x: 2.0, y: 0, moveTo: true }, { x: 0, y: 0, curve: { type: "cubic", x1: 1.7, y1: 0.62, x2: 0.3, y2: 0.62 } }], line: { color: RED, width: 4, endArrowType: "triangle" }, objectName: "Undo" });
  text("The debit is undone too. The balance is still 8,100.", 4.9, 5.75, 7.7, 0.4, { fontSize: 18, objectName: "Undone" });
  [0, 1, 2, 3, 4].forEach((i) => step(`Write ${i}`, { on: i ? "after" : "click", effect: "wipe", ms: 250 })); step(["Saved icon", "Saved"], { on: "after" });
  step(["Bad title", "Bad lane"]); step("Bad 0", { on: "after", effect: "wipe" }); step(["Bad 1", "Bad reason"], { on: "after", effect: "wipe" }); step(["Undo", "Undone"], { effect: "wipe", from: "right", ms: 700 });

  // ==== Part 3 =================================================================================================
  add("part3", "Part 3: How the system finds fraud", speaker(2, 10, "Thank you. The data is stored. Now I show how the system finds suspicious patterns in it."), { part: 2, dark: true });
  roster(2);

  add("pattern", "One query finds every ring in the database", speaker(2, 45, `This query finds money that returns to its start. Read it next to the drawing: start at account a, follow a transfer to b, then to c, and then back to a. The last line uses the same name as the first, and that closes the ring.\n\nWith 40,000 transactions, searching the whole graph takes about ${Math.round(avg("rings"))} milliseconds on our laptop.\n\nYou can run it in our Database Intelligence Lab, which uses an account that can only read.`), { part: 2 });
  const M = [2.2, 3.25, 4.3];
  ["a", "b", "c"].forEach((name, i) => { text(name, 0.7, M[i] - 0.3, 0.5, 0.6, { fontSize: 28, bold: true, fontFace: MONO, valign: "middle" }); line(1.3, M[i], 5.2, M[i], { width: 1.75 }); });
  flow(2.0, M[0], 2.0, M[1], "Match 1", { width: 5 }); flow(3.2, M[1], 3.2, M[2], "Match 2", { width: 5 }); back(4.2, M[2], M[0] + 0.03, "Match 3", { width: 6, bulge: 0.7 });
  shape(S.rect, 5.7, 1.65, 6.93, 3.2, { fill: { color: NIGHT } });
  [["MATCH {class: Account, as: a}", PALE], ["  -TRANSFERS_TO-> {as: b}", PAPER], ["  -TRANSFERS_TO-> {as: c}", PAPER], ["  -TRANSFERS_TO-> {as: a}", CORAL], ["RETURN a, b, c", PALE]].forEach(([value, color], i) => text(value, 6.1, 1.9 + i * 0.55, 6.3, 0.5, { fontSize: 22, fontFace: MONO, color, valign: "middle", objectName: `Code ${i}` }));
  step(["Code 1", "Match 1"], { effect: "wipe", from: "top" }); step(["Code 2", "Match 2"], { effect: "wipe", from: "top" }); step(["Code 3", "Match 3"], { effect: "wipe", from: "bottom", ms: 700 });
  text(`${Math.round(avg("rings"))} ms`, 0.7, 5.35, 3.0, 0.9, { fontSize: 44, bold: true, color: GREEN, valign: "middle" }); text(`to search the whole graph with ${last.transactions.toLocaleString("en-US")} transactions. Average on one laptop, for three accounts per ring.`, 3.7, 5.35, 8.9, 0.9, { fontSize: 18, valign: "middle" });

  add("rules", "Ten rules give points that anyone can check", speaker(2, 45, "The risk engine checks ten rules. Each one gives a fixed number of points. Circular transfers give the most, 40, because they are rarely an accident.\n\nThe four red rules apply to Ana, and we add them up on the next slide.\n\nWe chose the points ourselves. They were not learned from real cases, and we say so openly."), { part: 2 });
  const RULES = [["Circular transfers", 40, 1], ["Transfer chain", 30], ["Shared device", 25, 1], ["Shared proxy address", 20, 1], ["Rapid transfer sequence", 20], ["Dormant account reactivated", 20], ["High transaction frequency", 15], ["Large transaction", 15], ["Back-and-forth transfers", 15], ["Linked to a flagged account", 10, 1]];
  s.addChart(pres.charts.BAR, [{ name: "Points", labels: RULES.map((r) => r[0]), values: RULES.map((r) => r[1]) }], { x: 0.5, y: 1.55, w: 8.4, h: 5.1, barDir: "bar", catAxisOrientation: "maxMin", valAxisHidden: true, valAxisMinVal: 0, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: false, chartColors: RULES.map((r) => (r[2] ? COLORS.accent2 : COLORS.accent1)), barGapWidthPct: 35, showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 16, dataLabelFontBold: true, dataLabelColor: INK, dataLabelFontFace: "+mn-lt", catAxisLabelFontSize: 15, catAxisLabelColor: INK, catAxisLabelFontFace: "+mn-lt", showLegend: false, showTitle: false, altText: "Points of the ten rules", objectName: "Rules chart" });
  text("Points become a level", 9.3, 1.75, 3.3, 0.4, { fontSize: 18, bold: true });
  [["75", "Critical", RED, 1.5], ["50", "High", GREEN, 1.15], ["25", "Medium", GREEN, 0.8], ["0", "Low", GREEN, 0.45]].forEach(([from, name, color], i) => { const y = 2.35 + i * 0.68; text(from, 9.3, y, 0.7, 0.5, { fontSize: 22, bold: true, color, align: "right", valign: "middle" }); text(name, 10.2, y, 2.4, 0.5, { fontSize: 18, valign: "middle" }); });
  text([{ text: "Red", options: { bold: true, color: RED } }, { text: ": the four rules that apply to Ana" }], 9.3, 5.35, 3.3, 0.8, { fontSize: 16 });

  add("score", "Ana's score of 95, one reason at a time", speaker(2, 50, "Let us calculate Ana's score together.\n\n(Click) The money came back: 40 points. (Click) Three customers use the same phone: 25 more, now 65. (Click) They share a proxy address: 20 more, 85. (Click) And she trades with accounts that are already flagged: 10 more.\n\nThe total is 95 of 100, which is critical. An investigator sees exactly these four reasons. A score is a reason to look, not proof."), { part: 2 });
  const X = (points) => 0.7 + points * 0.1193;
  line(X(0), 4.0, X(100), 4.0, { width: 1.75 });
  [[0, "Low"], [25, "Medium"], [50, "High"], [75, "Critical"]].forEach(([at, name]) => { line(X(at), 3.95, X(at), 4.2, { width: 1.5 }); text([{ text: `${at}  `, options: { bold: true } }, { text: name }], X(at) + 0.06, 4.08, 1.8, 0.3, { fontSize: 14, color: MUTED }); });
  let sum = 0;
  [["account", 40, "Circular transfers", "9,500 left Ana's account and 9,300 came back"], ["device", 25, "Shared device", "Three customers, one phone"], ["ip", 20, "Shared proxy", "Three customers, one address"], ["alert", 10, "Flagged contacts", "Trades with two flagged accounts"]].forEach(([kind, points, name, why], i) => {
    block(`+${points}`, X(sum), 2.6, points * 0.1193 - 0.05, 1.3, { fontSize: 32, bold: true, color: PAPER, fill: { color: RED, transparency: i * 9 }, objectName: `Points ${i}` });
    const x = 0.7 + i * 2.4; icon(kind, "red", x + 0.22, 5.0, 0.42, { objectName: `Why icon ${i}` }); text(name, x, 5.32, 2.25, 0.35, { fontSize: 16, bold: true, objectName: `Why ${i}` }); text(why, x, 5.68, 2.2, 0.85, { fontSize: 14, color: MUTED, objectName: `Why text ${i}` });
    sum += points; step([`Points ${i}`, `Why icon ${i}`, `Why ${i}`, `Why text ${i}`], { effect: "wipe" });
  });
  text("95", 10.45, 4.75, 2.2, 1.05, { fontSize: 66, bold: true, color: RED, align: "right", valign: "middle", objectName: "Total" }); text("of 100, critical", 10.45, 5.85, 2.18, 0.35, { fontSize: 16, bold: true, color: RED, align: "right", objectName: "Total text" }); step(["Total", "Total text"], { on: "after" });
  text("A score is a reason to look, not proof.", 0.7, 1.65, 11.9, 0.4, { fontSize: 18, color: MUTED });

  add("found", "The engine found all 135 planted cases", speaker(2, 45, "How do we know that it works? We hid 135 suspicious cases in our invented data, and the database gave no hint where they were. The engine found all of them. Every filled dot is one planted case.\n\nThe open dots are 25 further findings. Fifteen of them are ordinary large purchases, so they are false alarms.\n\nThis shows that the rules work as we specified them. It does not show how well they would catch real fraud, because we made both the rules and the cases." + HANDOVER(3)), { part: 2 });
  [["Large transaction", 25, 40], ["High transaction frequency", 15, 15], ["Rapid transfer sequence", 15, 15], ["Transfer chain", 15, 21], ["Circular transfers", 15, 16], ["Shared device", 14, 15], ["Shared proxy address", 12, 13], ["Back-and-forth transfers", 12, 12], ["Dormant account reactivated", 12, 13]].forEach(([name, planted, found], i) => {
    const y = 1.95 + i * 0.46; text(name, 0.7, y - 0.2, 2.9, 0.4, { fontSize: 15, valign: "middle" });
    for (let d = 0; d < found; d++) shape(S.ellipse, 3.7 + d * 0.136, y - 0.055, 0.11, 0.11, { fill: d < planted ? { color: GREEN } : { color: PAPER }, line: { color: d < planted ? GREEN : LINE, width: 1 } });
  });
  shape(S.ellipse, 3.7, 6.22, 0.13, 0.13, { fill: { color: GREEN }, line: { color: GREEN, width: 1 } }); text("Planted and found", 3.95, 6.12, 2.0, 0.32, { fontSize: 14, valign: "middle" }); shape(S.ellipse, 6.1, 6.22, 0.13, 0.13, { fill: { color: PAPER }, line: { color: LINE, width: 1 } }); text("Found in addition", 6.35, 6.12, 2.4, 0.32, { fontSize: 14, valign: "middle" });
  text("135 of 135", 9.6, 1.65, 3.05, 0.75, { fontSize: 34, bold: true, color: GREEN }); text("The rules work as specified.", 9.6, 2.4, 3.0, 0.7, { fontSize: 17 });
  text("25 more", 9.6, 3.3, 3.05, 0.6, { fontSize: 28, bold: true, color: MUTED }); text("15 of them are ordinary large purchases: false alarms.", 9.6, 3.9, 3.0, 0.9, { fontSize: 17 });
  text("We made both the rules and the cases, so this says nothing about real fraud.", 9.6, 5.05, 3.0, 1.2, { fontSize: 15, color: MUTED });

  // ==== Part 4 =================================================================================================
  add("part4", "Part 4: The system at work, and the proof", speaker(3, 10, "Thank you. I show the finished application, and how we tested it."), { part: 3, dark: true });
  roster(3);

  add("layers", "The browser never reaches the database", speaker(3, 45, "This is what happens when an investigator opens an alert. Again, every line is one station and time runs to the right.\n\n(Click for each step.) The browser asks the website. The website passes the request to our backend, written with FastAPI. The backend checks who is asking and which role they have. Only then does it query OrientDB. The answer goes back the same way.\n\nThe database accepts connections from this computer only, and the backend uses an account with limited rights."), { part: 3 });
  const Q = [2.1, 3.2, 4.3, 5.4];
  shape(S.rect, 0.5, 2.7, 12.33, 3.25, { fill: { color: WASH } }); text("On our server", 10.4, 2.78, 2.25, 0.3, { fontSize: 13, color: MUTED, align: "right" });
  [["Browser", "Pages and graph explorer"], ["Website", "Next.js"], ["Backend", "FastAPI, Python"], ["Database", "OrientDB 3.2.58"]].forEach(([name, what], i) => { text(name, 0.7, Q[i] - 0.36, 2.4, 0.36, { fontSize: 19, bold: true, valign: "middle" }); text(what, 0.7, Q[i] + 0.01, 2.4, 0.3, { fontSize: 13, color: MUTED, valign: "middle" }); line(3.2, Q[i], 12.63, Q[i], { width: 1.75 }); });
  flow(3.9, Q[0], 3.9, Q[1], "Ask 1"); text("Open an alert", 4.1, Q[0] + 0.36, 1.8, 0.35, { fontSize: 15, objectName: "Ask text 1" });
  flow(5.5, Q[1], 5.5, Q[2], "Ask 2"); text("Pass it on", 5.7, Q[1] + 0.38, 1.5, 0.35, { fontSize: 15, objectName: "Ask text 2" });
  block("Check session and role", 6.0, Q[2] - 0.28, 2.5, 0.56, { fontSize: 15, bold: true, color: PAPER, fill: { color: GREEN }, objectName: "Check" });
  flow(8.9, Q[2], 8.9, Q[3], "Ask 3"); text("Query", 9.1, Q[2] + 0.38, 1.0, 0.35, { fontSize: 15, objectName: "Ask text 3" });
  back(10.6, Q[3], Q[0] + 0.03, "Answer", { color: GREEN, width: 4, bulge: 0.8 }); text("Answer", 11.5, Q[1] + 0.38, 1.1, 0.35, { fontSize: 15, objectName: "Answer text" });
  step(["Ask 1", "Ask text 1"], { effect: "wipe", from: "top" }); step(["Ask 2", "Ask text 2"], { effect: "wipe", from: "top" }); step("Check", { effect: "wipe" }); step(["Ask 3", "Ask text 3"], { effect: "wipe", from: "top" }); step(["Answer", "Answer text"], { effect: "wipe", from: "bottom", ms: 700 });
  text("The backend's database account cannot change the schema, the roles or the audit log.", 0.7, 6.2, 11.9, 0.4, { fontSize: 17 });

  const TOUR = [["alerts", "1  Alert", "The trail shows where the money went"], ["customer", "2  Score", "Every point has a reason"], ["graph-explorer", "3  Graph", "Follow the links, find a path"], ["case", "4  Case", "Evidence, notes and a timeline"]];
  add("demo", "Live: from the first alert to the closed case", speaker(3, 150, "(Live demonstration, about two and a half minutes. Click 'Open the live application'. It opens the live website, so you need internet and must already be signed in.)\n\n1. Open Alerts, choose a circular transfer and press J for the next one.\n2. Open the customer and show 'Why this score'.\n3. Open the graph explorer and expand an account.\n4. Add the view to a case and show the timeline.\n\nIf the live application does not work, click the pictures. Each one opens large."), { part: 3 });
  TOUR.forEach(([name, head, body], i) => {
    const x = 0.7 + i * 3.04; text(head, x, 1.6, 2.8, 0.45, { fontSize: 20, bold: true, color: GREEN });
    s.addImage({ data: crops[name], x, y: 2.15, w: 2.81, h: 2.7, altText: `${head}: ${body}`, objectName: `Picture ${name}` }); shape(S.rect, x, 2.15, 2.81, 2.7, { fill: { color: PAPER, transparency: 100 }, line: { color: LINE, width: 1 }, objectName: `Frame ${name}` });
    link(`Frame ${name}`, `tour ${name}`); text(body, x, 4.98, 2.75, 0.65, { fontSize: 16 });
  });
  block("Open the live application", 0.7, 5.95, 3.9, 0.7, { fontSize: 18, bold: true, color: PAPER, fill: { color: GREEN }, objectName: "Open live" }); link("Open live", "https://graphsentinel.centralindia.cloudapp.azure.com");
  text("Or click a picture to see it large", 4.9, 5.95, 6, 0.7, { fontSize: 16, color: MUTED, valign: "middle" });

  const times = Math.round(avg("lookup-id-without") / avg("lookup-id-with"));
  add("speed", `An index makes one lookup ${times} times faster`, speaker(3, 45, `We measured four sizes of the database, 30 runs each. Without an index, finding one transaction takes longer as the data grows, up to ${Math.round(avg("lookup-id-without"))} milliseconds. With an index it stays below one millisecond.\n\nFollowing the money from one account over four transfers stays below 3 milliseconds at every size, because only the neighbourhood matters.\n\nThis was one laptop with one user, and we measured only OrientDB. We do not claim that it is faster than another database.`), { part: 3 });
  s.addChart(pres.charts.LINE, [["lookup-id-without", "Without index"], ["lookup-id-with", "With index"]].map(([key, name]) => ({ name, labels: sizes.map((z) => z.transactions.toLocaleString("en-US")), values: sizes.map((z) => avg(key, z.customers)) })), { x: 0.5, y: 1.95, w: 7.3, h: 4.5, chartColors: [COLORS.accent3, COLORS.accent1], lineSize: 4, lineDataSymbolSize: 9, showLegend: false, valAxisMinVal: 0, valAxisMaxVal: 120, valAxisMajorUnit: 40, valGridLine: { color: "D3DDD5", size: 0.75 }, catGridLine: { style: "none" }, valAxisLabelFontSize: 13, catAxisLabelFontSize: 13, valAxisLabelColor: MUTED, catAxisLabelColor: MUTED, valAxisLabelFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", showCatAxisTitle: true, catAxisTitle: "Transactions in the database", catAxisTitleFontSize: 13, catAxisTitleColor: MUTED, catAxisTitleFontFace: "+mn-lt", altText: "Time to find one transaction, with and without index", objectName: "Speed chart" });
  text("Time to find one transaction, in ms", 0.7, 1.55, 6, 0.35, { fontSize: 15, bold: true });
  text(`Without index: ${Math.round(avg("lookup-id-without"))} ms`, 4.1, 2.35, 2.5, 0.35, { fontSize: 15, bold: true, color: MUTED, align: "right" }); text(`With index: ${avg("lookup-id-with").toFixed(1)} ms`, 4.9, 4.98, 2.5, 0.35, { fontSize: 15, bold: true, color: GREEN, align: "right" });
  text("Under 3 ms", 8.4, 1.75, 4.2, 0.7, { fontSize: 36, bold: true, color: GREEN }); text("to follow the money over four transfers, at every size we measured", 8.4, 2.5, 4.2, 0.8, { fontSize: 18 });
  [0, 1, 2, 3, 4].forEach((i) => { const x = 8.62 + i * 0.88; if (i < 4) line(x + 0.2, 3.85, x + 0.68, 3.85, { color: GREEN, width: 3, endArrowType: "triangle" }); shape(S.ellipse, x - 0.18, 3.67, 0.36, 0.36, { fill: { color: i ? PAPER : GREEN }, line: { color: GREEN, width: 2 } }); });
  text("How we measured", 8.4, 4.6, 4.2, 0.35, { fontSize: 15, bold: true }); text("Average of 30 runs per size, one laptop, one user. Only OrientDB was measured, so this says nothing about other databases.", 8.4, 4.98, 4.2, 1.3, { fontSize: 15, color: MUTED });

  add("security", "We attacked our own database and closed a gap", speaker(3, 45, "While testing security, we found a real problem. OrientDB gives applications a default role called writer. We found that this role could grant itself every right. With a stolen backend password, someone could have read all database accounts.\n\n(Click) We closed the gap, and an automated test tries the same attack every time.\n\nOn the right are our final test results. We also restored a backup, and it matched the original in all 33 points that we compared.\n\nThis brings me to the conclusion."), { part: 3 });
  text("Before", 0.7, 1.65, 3, 0.4, { fontSize: 18, bold: true, color: RED }); block("Role writer", 0.7, 2.15, 1.9, 0.85, { fontSize: 16, bold: true }); line(2.7, 2.58, 4.75, 2.58, { color: RED, width: 4, beginArrowType: "oval", endArrowType: "triangle" }); text("GRANT ALL", 2.75, 2.15, 1.9, 0.35, { fontSize: 14, fontFace: MONO, color: RED, align: "center" }); block("Every right", 4.85, 2.15, 1.9, 0.85, { fontSize: 16, bold: true, color: PAPER, fill: { color: RED } });
  text("After", 0.7, 3.5, 3, 0.4, { fontSize: 18, bold: true, color: GREEN, objectName: "After" }); block("Role writer", 0.7, 4.0, 1.9, 0.85, { fontSize: 16, bold: true, objectName: "After role" }); line(2.7, 4.43, 3.95, 4.43, { color: GREEN, width: 4, beginArrowType: "oval" }, "After line"); shape(S.rect, 3.95, 3.95, 0.14, 0.95, { fill: { color: GREEN }, objectName: "After wall" }); icon("lock", "green", 4.6, 4.43, 0.55, { objectName: "After icon" }); text("Refused", 5.0, 4.18, 1.7, 0.5, { fontSize: 18, bold: true, color: GREEN, valign: "middle", objectName: "After text" });
  step(["After", "After role", "After line", "After wall", "After icon", "After text"], { effect: "wipe" });
  text("A test repeats this attack at every run.", 0.7, 5.4, 6.1, 0.4, { fontSize: 17 }); text("Restored backup: identical in all 33 compared points.", 0.7, 5.85, 6.1, 0.4, { fontSize: 17 });
  TESTS.forEach(([name, passed], i) => { const y = 1.65 + i * 0.93; shape(S.rect, 7.4, y, 5.23, 0.78, { fill: { color: WASH } }); icon("ok", "green", 7.8, y + 0.39, 0.38); text(name, 8.2, y, 2.6, 0.78, { fontSize: 16, valign: "middle" }); text(passed, 10.6, y, 1.85, 0.78, { fontSize: 18, bold: true, color: GREEN, align: "right", valign: "middle" }); });

  // ==== Conclusion =============================================================================================
  add("limits", "Every limit points to the next step", speaker(3, 40, "Our project has limits, and each one tells us what to do next. The data is invented and we chose the points ourselves, so the next step is to learn them from decided cases. The engine runs on request; next, it should check each transaction as it arrives. We used one laptop, so we would test several servers. And we measured only OrientDB, so a fair comparison with a relational database is still open."), { part: 4 });
  [["Invented data, points chosen by us", "Learn the points from decided cases"], ["The engine runs on request", "Check each transaction as it arrives"], ["One laptop, one user", "Several servers, many users at once"], ["Only OrientDB was measured", "Same questions in a relational database"]].forEach(([limit, next], i) => { const y = 2.15 + i * 1.17; block(limit, 0.7, y, 5.2, 0.85, { fontSize: 17 }); line(6.0, y + 0.425, 7.3, y + 0.425, { color: GREEN, width: 4, beginArrowType: "oval", endArrowType: "triangle" }); block(next, 7.43, y, 5.2, 0.85, { fontSize: 17, bold: true, color: PAPER, fill: { color: GREEN } }); });
  text("Limit today", 0.7, 1.65, 5.2, 0.4, { fontSize: 18, bold: true, color: MUTED }); text("Next step", 7.43, 1.65, 5.2, 0.4, { fontSize: 18, bold: true, color: GREEN });

  add("end", "Stored as data, relationships leave a trail", speaker(3, 25, "The trail is back at its start. The main idea of our project: relationships are data. When a database stores them, rings, chains and shared devices become short questions, and a person can check every answer.\n\nThank you. We are happy to take your questions.\n\n(Every box is a link, so you can jump back to a part when a question comes.)"), { part: 4, dark: true });
  roster("all");
  text("Thank you. Questions?", 0.7, 6.55, 7, 0.45, { fontSize: 22, bold: true, color: CORAL });

  // ==== Opened by a click ======================================================================================
  const back2 = (label, to, x, y, w) => { block(label, x, y, w, 0.5, { fontSize: 14, bold: true, color: PAPER, fill: { color: GREEN }, objectName: label }); link(label, to); };
  for (const [name, [kind, count, fields, links]] of Object.entries(CLASSES)) {
    add(`class ${name}`, "Ten kinds of records, connected by thirteen kinds of links", `Opened by clicking ${name} in the model. Click another class, go back to the model, or continue.`, { part: 1, section: 5, hidden: true });
    model(name);
    icon(kind, "green", 9.85, 2.05, 0.46); text(name, 10.2, 1.8, 2.4, 0.5, { fontSize: 20, bold: true, color: GREEN, valign: "middle" });
    text(`${count.toLocaleString("en-US")} records`, 9.6, 2.42, 2.9, 0.32, { fontSize: 15, bold: true });
    text(fields.map((f, i) => ({ text: f, options: { breakLine: i < fields.length - 1 } })), 9.6, 2.85, 2.9, 1.65, { fontSize: 14, paraSpaceAfter: 5 });
    text("Links", 9.6, 4.45, 2.9, 0.28, { fontSize: 14, bold: true }); text(links, 9.6, 4.75, 2.9, 0.85, { fontSize: 14, color: MUTED });
    back2("Back", "model", 9.6, 5.72, 1.3); back2("Continue", "gate", 11.05, 5.72, 1.35);
  }
  TOUR.forEach(([name, head, body], i) => {
    add(`tour ${name}`, `${head.slice(3)}: ${body[0].toLowerCase()}${body.slice(1)}`, "Opened by clicking a picture on the demonstration slide.", { part: 3, section: 5, hidden: true });
    picture(name, 0.7, 1.5, 8.4, `${head}: ${body}`); shape(S.rect, 0.7, 1.5, 8.4, 5.25, { fill: { color: PAPER, transparency: 100 }, line: { color: LINE, width: 1 } });
    const tell = { alerts: ["Choose an alert on the left", "The red arrow is the money coming back", "J and K move through the list"], customer: ["The score lists each rule", "Every rule shows its points and its evidence", "One click opens the graph"], "graph-explorer": ["Red borders mark high risk", "Expand an account to see its neighbours", "Search the path between two people"], case: ["Alerts and graph views become evidence", "The timeline records each step", "The audit log keeps who did it"] }[name];
    tell.forEach((value, t) => { text(String(t + 1), 9.45, 1.55 + t * 1.15, 0.45, 0.6, { fontSize: 26, bold: true, color: GREEN }); text(value, 9.95, 1.62 + t * 1.15, 2.7, 0.95, { fontSize: 17 }); });
    if (i < 3) back2("Next picture", `tour ${TOUR[i + 1][0]}`, 9.45, 5.1, 3.18);
    back2("Back to the overview", "demo", 9.45, 5.68, 3.18); back2("Continue", "speed", 9.45, 6.26, 3.18);
  });

  // ==== Write, then put our colours into the theme, which pptxgenjs cannot do ==================================
  const file = path.join(__dirname, "slides_raw.pptx");
  const zip = await JSZip.loadAsync(await pres.write({ outputType: "nodebuffer" }));
  for (const name of Object.keys(zip.files).filter((n) => /theme\/theme\d+\.xml$/.test(n))) {
    let xml = await zip.file(name).async("string");
    for (const [slot, hex] of Object.entries(COLORS)) xml = xml.replace(new RegExp(`<a:${slot}>.*?</a:${slot}>`, "s"), `<a:${slot}><a:srgbClr val="${hex}"/></a:${slot}>`);
    zip.file(name, xml.replace(/<a:clrScheme name="[^"]*"/, '<a:clrScheme name="GraphSentinel"'));
  }
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  for (const slide of plan) for (const l of slide.links) if (l.to in numberOf) l.to = numberOf[l.to]; else if (!l.to.startsWith("http")) throw new Error(`${slide.key}: no slide ${l.to}`);
  fs.writeFileSync(path.join(__dirname, "slides_plan.json"), JSON.stringify(plan));
  console.log(`${plan.length} slides, ${Object.keys(numberOf).indexOf("class Customer")} of them in the talk`);
}
build();
