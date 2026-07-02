"use strict";

const PDFDocument = require("/tmp/node_modules/pdfkit");
const { readFileSync, createWriteStream } = require("fs");
const { resolve } = require("path");

const root = resolve(__dirname, "../..");
const outPath = resolve(root, "docs/FoodLoop_Technical_Appendix_Investor.pdf");
const logoPath = resolve(root, "attached_assets/FoodLoop_Logo_ohne_Hintergrund_1782996990050.png");
const mdText = readFileSync(resolve(root, "docs/technical-appendix-investor.md"), "utf8");
const logoBuffer = readFileSync(logoPath);

// ── Colors ──────────────────────────────────────────────────────────────────
const C = {
  ink:      "#111114",
  second:   "#3C3C43",
  tertiary: "#8E8E93",
  border:   "#D1D1D6",
  surface:  "#F5F5F7",
  codeBg:   "#1C1C1E",
  codeText: "#E5E5EA",
  white:    "#FFFFFF",
};

// ── Page geometry ────────────────────────────────────────────────────────────
const PW = 595.28, PH = 841.89;
const ML = 56, MR = 56, MT = 52, MB = 56;
const CW = PW - ML - MR;

const F = { reg: "Helvetica", bold: "Helvetica-Bold", italic: "Helvetica-Oblique", mono: "Courier" };

// ── Markdown parser ──────────────────────────────────────────────────────────
function parseMd(text) {
  const lines = text.split("\n");
  const nodes = [];
  let inCode = false, codeLines = [], codeLang = "";
  let inTable = false, tableLines = [];

  function flushCode() {
    if (codeLines.length) nodes.push({ type: "code", lang: codeLang, text: codeLines.join("\n") });
    codeLines = []; codeLang = ""; inCode = false;
  }
  function flushTable() {
    if (tableLines.length >= 2) {
      const headers = tableLines[0].split("|").map(c => c.trim()).filter(Boolean);
      const rows = tableLines.slice(2)
        .map(row => row.split("|").map(c => c.trim()).filter(Boolean))
        .filter(r => r.length > 0);
      nodes.push({ type: "table", headers, rows });
    }
    tableLines = []; inTable = false;
  }
  function strip(t) {
    return t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1")
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*/g, "");
  }

  for (const line of lines) {
    if (line.startsWith("```")) {
      if (inCode) { flushCode(); continue; }
      if (inTable) flushTable();
      inCode = true; codeLang = line.slice(3).trim(); continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    if (line.startsWith("|")) { inTable = true; tableLines.push(line); continue; }
    if (inTable) flushTable();

    if (!line.trim()) { nodes.push({ type: "spacer" }); continue; }
    if (line.startsWith("# "))   { nodes.push({ type: "h1", text: strip(line.slice(2).trim()) }); continue; }
    if (line.startsWith("## "))  { nodes.push({ type: "h2", text: strip(line.slice(3).trim()) }); continue; }
    if (line.startsWith("### ")) { nodes.push({ type: "h3", text: strip(line.slice(4).trim()) }); continue; }
    if (line.startsWith("#### ")){ nodes.push({ type: "h4", text: strip(line.slice(5).trim()) }); continue; }
    if (/^---+$/.test(line.trim())) { nodes.push({ type: "hr" }); continue; }
    if (/^\d+\.\s/.test(line))  { nodes.push({ type: "li", text: strip(line.replace(/^\d+\.\s*/, "")), ordered: true }); continue; }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      nodes.push({ type: "li", text: strip(line.slice(2)) }); continue;
    }
    nodes.push({ type: "p", text: strip(line) });
  }
  if (inTable) flushTable();
  if (inCode) flushCode();
  return nodes;
}

// ── Drawing helpers ──────────────────────────────────────────────────────────
function hRule(doc, y, color, lw) {
  doc.save().strokeColor(color || C.border).lineWidth(lw || 0.5)
    .moveTo(ML, y).lineTo(PW - MR, y).stroke().restore();
}

function fillRect(doc, x, y, w, h, fill, stroke, r) {
  doc.save();
  if (r) doc.roundedRect(x, y, w, h, r); else doc.rect(x, y, w, h);
  if (fill && stroke) { doc.fillColor(fill).strokeColor(stroke).lineWidth(0.4).fillAndStroke(); }
  else if (fill) { doc.fillColor(fill).fill(); }
  else if (stroke) { doc.strokeColor(stroke).lineWidth(0.4).stroke(); }
  doc.restore();
}

// ── Page-number counter ──────────────────────────────────────────────────────
let pageNum = 0;

function pageFooter(doc) {
  pageNum++;
  if (pageNum <= 2) return;
  const p = pageNum - 2;
  doc.save().font(F.reg).fontSize(7.5).fillColor(C.tertiary)
    .text("FoodLoop · Technischer Anhang · Vertraulich", ML, PH - 36, { width: CW / 2, align: "left" })
    .text(String(p), ML, PH - 36, { width: CW, align: "right" })
    .restore();
}

function newPage(doc) {
  doc.addPage();
  pageFooter(doc);
  doc.y = MT;
}

function checkRoom(doc, needed) {
  if (doc.y + needed > PH - MB - 30) newPage(doc);
}

// ── Table renderer ───────────────────────────────────────────────────────────
function renderTable(doc, node) {
  const { headers, rows } = node;
  if (!headers.length) return;
  const n = headers.length;
  // Distribute widths: first col wider for name/key columns
  const baseW = Math.floor(CW / n);
  const colW = headers.map(() => baseW);
  colW[n - 1] = CW - baseW * (n - 1); // last col absorbs remainder

  const hH = 22, rH = 20, px = 8, py = 5;
  const totalH = hH + rows.length * rH + 6;
  checkRoom(doc, totalH);

  let ty = doc.y;

  // Header
  let cx = ML;
  for (let c = 0; c < n; c++) {
    const r = c === 0 ? 3 : (c === n - 1 ? 3 : 0);
    fillRect(doc, cx, ty, colW[c], hH, C.ink, null, r);
    doc.save().font(F.bold).fontSize(8).fillColor(C.white)
      .text(headers[c], cx + px, ty + py, { width: colW[c] - px * 2, lineBreak: false, ellipsis: true })
      .restore();
    cx += colW[c];
  }
  ty += hH;

  // Rows
  for (let r = 0; r < rows.length; r++) {
    const bg = r % 2 === 0 ? C.surface : C.white;
    cx = ML;
    for (let c = 0; c < n; c++) {
      fillRect(doc, cx, ty, colW[c], rH, bg, C.border, 0);
      const cell = (rows[r][c] || "");
      doc.save()
        .font(c === 0 ? F.bold : F.reg).fontSize(8.5)
        .fillColor(c === 0 ? C.ink : C.second)
        .text(cell, cx + px, ty + py, { width: colW[c] - px * 2, lineBreak: false, ellipsis: true })
        .restore();
      cx += colW[c];
    }
    ty += rH;
  }
  doc.y = ty + 10;
}

// ── Code block renderer ──────────────────────────────────────────────────────
function renderCode(doc, node) {
  const lines = node.text.split("\n");
  const lH = 11, px = 14, py = 10;
  const blockH = lines.length * lH + py * 2;
  checkRoom(doc, blockH);
  const by = doc.y;
  fillRect(doc, ML, by, CW, blockH, C.codeBg, null, 8);
  doc.save().font(F.mono).fontSize(7.8).fillColor(C.codeText);
  lines.forEach((line, i) => {
    doc.text(line, ML + px, by + py + i * lH,
      { width: CW - px * 2, lineBreak: false, ellipsis: true });
  });
  doc.restore();
  doc.y = by + blockH + 10;
}

// ── Cover page ───────────────────────────────────────────────────────────────
function renderCover(doc) {
  fillRect(doc, 0, 0, PW, PH, C.ink);

  // Logo: draw as-is (dark on black = barely visible)
  // We invert it by tinting: draw a white filled rect and use the logo as a mask
  // pdfkit doesn't support blend modes — instead we draw white over the logo
  // area using destination-out. Since we can't do that, draw logo then overlay
  // semi-transparent white rect with xor-like effect.
  // Best approach: render logo using pdfkit's image and rely on the fact that
  // the logo has transparent bg and dark icon → on black bg it looks dark.
  // We'll add a white bg pill behind it to make it visible on black.
  
  // White circle behind logo
  fillRect(doc, PW/2 - 56, 140, 112, 112, C.white, null, 56);
  
  // Logo centered
  doc.image(logoBuffer, PW/2 - 44, 152, { width: 88, fit: [88, 88] });

  // Wordmark
  doc.save().font(F.bold).fontSize(26).fillColor(C.white)
    .text("FoodLoop", 0, 266, { align: "center", width: PW }).restore();

  // Title
  doc.save().font(F.bold).fontSize(28).fillColor(C.white)
    .text("Technischer Anhang\nfür Investoren", 0, 308, { align: "center", width: PW, lineGap: 6 })
    .restore();

  // Subtitle
  doc.save().font(F.reg).fontSize(12).fillColor("#9A9A9F")
    .text("Vollständige Systemarchitektur · Stand Juli 2026", 0, 382, { align: "center", width: PW })
    .restore();

  // Thin rule
  doc.save().strokeColor("#333338").lineWidth(0.8)
    .moveTo(PW/2 - 36, 412).lineTo(PW/2 + 36, 412).stroke().restore();

  // Stats 2×3 grid
  const stats = [
    ["~80", "API-Endpunkte"], ["29", "DB-Tabellen"], ["585", "Tests"],
    ["8",   "Shared Libs"],   ["17", "Kapitel"],     ["4",  "Score-Säulen"],
  ];
  const gW = 474, gH = 118, gx = (PW - gW) / 2, gy = 432;
  const bw = gW / 3, bh = gH / 2;
  stats.forEach(([val, lbl], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const bx = gx + col * bw + 5, by = gy + row * bh + 4;
    fillRect(doc, bx, by, bw - 10, bh - 8, "#1D1D22", "#2C2C32", 10);
    doc.save().font(F.bold).fontSize(22).fillColor(C.white)
      .text(val, bx, by + 10, { align: "center", width: bw - 10 }).restore();
    doc.save().font(F.reg).fontSize(8.5).fillColor("#6E6E73")
      .text(lbl, bx, by + 36, { align: "center", width: bw - 10 }).restore();
  });

  // Footer
  doc.save().font(F.reg).fontSize(7.5).fillColor("#333338")
    .text("Vertraulich · FoodLoop GmbH · foodloop.life", 0, PH - 44, { align: "center", width: PW })
    .restore();
}

// ── TOC page ─────────────────────────────────────────────────────────────────
function renderToc(doc) {
  doc.addPage();
  pageFooter(doc);

  // Small logo
  doc.image(logoBuffer, ML, MT, { width: 30, fit: [30, 30] });

  doc.save().font(F.bold).fontSize(20).fillColor(C.ink)
    .text("Inhaltsverzeichnis", ML, MT + 44).restore();

  hRule(doc, MT + 68, C.ink, 1.2);

  const tocItems = [
    "Architekturüberblick",
    "Monorepo-Struktur",
    "Mobile App — Technischer Stack",
    "API-Server",
    "Datenbankschema",
    "Score-Engine (deterministischer Kern)",
    "KI-Coach-Architektur",
    "Consent & Privacy-Architektur (DSGVO)",
    "Wearable-Integrationen",
    "Monetarisierung & Billing",
    "Observability, Logging & Sicherheit",
    "Geteilte Bibliotheken (@workspace)",
    "API-Oberfläche (vollständige Route-Liste)",
    "Test-Architektur",
    "Build, Deployment & EAS",
    "Skalierbarkeit & Betrieb",
    "Technische Differenzierung (Moat)",
  ];

  let ty = MT + 80;
  for (let i = 0; i < tocItems.length; i++) {
    if (i % 2 === 0) fillRect(doc, ML - 2, ty - 2, CW + 4, 22, C.surface, null, 3);
    doc.save().font(F.bold).fontSize(9.5).fillColor(C.tertiary)
      .text(String(i + 1), ML + 2, ty + 2, { width: 22 }).restore();
    doc.save().font(F.reg).fontSize(10.5).fillColor(C.ink)
      .text(tocItems[i], ML + 24, ty + 2, { width: CW - 24 }).restore();
    ty += 22;
  }

  doc.save().font(F.italic).fontSize(8.5).fillColor(C.tertiary)
    .text("Alle Angaben beziehen sich auf den produktiven Stand der Codebasis, Juli 2026.",
      ML, ty + 18).restore();
}

// ── Section header helper ─────────────────────────────────────────────────────
function renderH1(doc, text) {
  newPage(doc);
  doc.y = MT;
  fillRect(doc, ML, MT - 4, CW, 2, C.ink);
  doc.y = MT + 10;
  doc.save().font(F.bold).fontSize(20).fillColor(C.ink)
    .text(text, ML, doc.y, { width: CW }).restore();
  doc.y += 6;
  hRule(doc, doc.y, C.ink, 1.5);
  doc.y += 14;
}

// ── Content renderer ──────────────────────────────────────────────────────────
function renderContent(doc, nodes) {
  let prevType = null;

  for (const node of nodes) {
    if (node.type !== "spacer" && doc.y > PH - MB - 65) newPage(doc);

    switch (node.type) {
      case "h1":
        renderH1(doc, node.text);
        break;

      case "h2":
        doc.y += prevType === "h1" ? 2 : 24;
        checkRoom(doc, 60);
        doc.save().font(F.bold).fontSize(13.5).fillColor(C.ink)
          .text(node.text, ML, doc.y, { width: CW }).restore();
        doc.y += 6;
        hRule(doc, doc.y, C.border);
        doc.y += 8;
        break;

      case "h3":
        doc.y += prevType === "h2" ? 4 : 16;
        checkRoom(doc, 50);
        doc.save().font(F.bold).fontSize(11.5).fillColor(C.ink)
          .text(node.text, ML, doc.y, { width: CW }).restore();
        doc.y += 6;
        break;

      case "h4":
        doc.y += 10;
        doc.save().font(F.bold).fontSize(10.5).fillColor(C.second)
          .text(node.text, ML, doc.y, { width: CW }).restore();
        doc.y += 4;
        break;

      case "p": {
        if (!node.text.trim()) break;
        const isNote = node.text.startsWith("Stand:") || node.text.startsWith("Alle Angaben");
        doc.save()
          .font(isNote ? F.italic : F.reg)
          .fontSize(isNote ? 9 : 10.5)
          .fillColor(isNote ? C.tertiary : C.second)
          .text(node.text, ML, doc.y, { width: CW, lineGap: 2 }).restore();
        doc.y += 4;
        break;
      }

      case "li": {
        if (!node.text.trim()) break;
        const bullet = node.ordered ? "–" : "•";
        const startY = doc.y;
        doc.save().font(F.reg).fontSize(10.5).fillColor(C.second)
          .text(bullet, ML + 6, startY, { width: 14, lineBreak: false }).restore();
        doc.save().font(F.reg).fontSize(10.5).fillColor(C.second)
          .text(node.text, ML + 22, startY, { width: CW - 22, lineGap: 2 }).restore();
        doc.y += 3;
        break;
      }

      case "hr":
        doc.y += 8;
        hRule(doc, doc.y, C.border);
        doc.y += 12;
        break;

      case "spacer":
        if (prevType !== "spacer") doc.y += 6;
        break;

      case "code":
        doc.y += 8;
        renderCode(doc, node);
        break;

      case "table":
        doc.y += 8;
        renderTable(doc, node);
        break;
    }

    prevType = node.type;
  }
}

// ── Entry point ───────────────────────────────────────────────────────────────
console.log("Parsing Markdown…");
const nodes = parseMd(mdText);
// Skip the title H1 + Stand line — we have a cover page
const startIdx = nodes.findIndex(n => n.type === "h2");
const contentNodes = startIdx > 0 ? nodes.slice(startIdx) : nodes;
console.log(`Parsed ${nodes.length} nodes → ${contentNodes.length} content nodes`);

const doc = new PDFDocument({
  size: "A4",
  margin: 0,
  bufferPages: true,
  info: {
    Title: "FoodLoop — Technischer Anhang für Investoren",
    Author: "FoodLoop GmbH",
    Subject: "Systemarchitektur, API, Score-Engine, DSGVO — Juli 2026",
  },
});

const stream = createWriteStream(outPath);
doc.pipe(stream);

renderCover(doc);
renderToc(doc);

doc.addPage();
pageFooter(doc);
doc.y = MT;
renderContent(doc, contentNodes);

doc.end();

stream.on("finish", () => {
  const kb = (readFileSync(outPath).length / 1024).toFixed(0);
  console.log(`✓ PDF → ${outPath}  (${kb} KB)`);
});
stream.on("error", e => { console.error("PDF error:", e); process.exit(1); });
