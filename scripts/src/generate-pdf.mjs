import PDFDocument from "/tmp/node_modules/pdfkit/js/pdfkit.standalone.js";
import { readFileSync, createWriteStream } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "../..");
const outPath = resolve(root, "docs/FoodLoop_Technical_Appendix_Investor.pdf");

const logoPath = resolve(root, "attached_assets/FoodLoop_Logo_ohne_Hintergrund_1782996990050.png");
const mdText = readFileSync(resolve(root, "docs/technical-appendix-investor.md"), "utf8");

// ── Colors ─────────────────────────────────────────────────────────────────
const C = {
  ink:       "#111114",
  secondary: "#3C3C43",
  tertiary:  "#8E8E93",
  border:    "#D1D1D6",
  surface:   "#F5F5F7",
  codeBg:    "#1C1C1E",
  codeText:  "#E5E5EA",
  white:     "#FFFFFF",
  headerFg:  "#FFFFFF",
};

// ── Page geometry ───────────────────────────────────────────────────────────
const PW = 595.28, PH = 841.89;   // A4 points
const ML = 56, MR = 56, MT = 56, MB = 60;
const CW = PW - ML - MR;          // content width

// ── Fonts ──────────────────────────────────────────────────────────────────
const F = {
  reg:    "Helvetica",
  bold:   "Helvetica-Bold",
  italic: "Helvetica-Oblique",
  mono:   "Courier",
};

// ── Parse Markdown ─────────────────────────────────────────────────────────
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
    if (tableLines.length < 2) { tableLines = []; inTable = false; return; }
    const headers = tableLines[0].split("|").filter(c=>c.trim()).map(c=>c.trim());
    const rows = tableLines.slice(2).map(row =>
      row.split("|").filter(c=>c.trim()).map(c=>c.trim())
    ).filter(r=>r.length > 0);
    nodes.push({ type: "table", headers, rows });
    tableLines = []; inTable = false;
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
    if (line.startsWith("# "))  { nodes.push({ type: "h1", text: line.slice(2).trim() }); continue; }
    if (line.startsWith("## ")) { nodes.push({ type: "h2", text: line.slice(3).trim() }); continue; }
    if (line.startsWith("### ")){ nodes.push({ type: "h3", text: line.slice(4).trim() }); continue; }
    if (line.startsWith("#### ")){ nodes.push({ type: "h4", text: line.slice(5).trim() }); continue; }
    if (line.match(/^---+$/))   { nodes.push({ type: "hr" }); continue; }
    if (line.match(/^[\d]+\.\s/)) { nodes.push({ type: "li", text: line.replace(/^\d+\.\s*/,""), ordered: true }); continue; }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      nodes.push({ type: "li", text: line.slice(2) }); continue;
    }
    nodes.push({ type: "p", text: line });
  }
  if (inTable) flushTable();
  if (inCode) flushCode();
  return nodes;
}

// ── Strip inline markdown ──────────────────────────────────────────────────
function strip(t) {
  return t
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*/g, "");
}

// ── PDF helpers ─────────────────────────────────────────────────────────────
function hRule(doc, y, color = C.border, lw = 0.5) {
  doc.save().strokeColor(color).lineWidth(lw).moveTo(ML, y).lineTo(PW-MR, y).stroke().restore();
}

function drawRect(doc, x, y, w, h, fillColor, strokeColor, radius = 0) {
  doc.save();
  if (strokeColor) doc.strokeColor(strokeColor).lineWidth(0.5);
  if (fillColor) doc.fillColor(fillColor);
  if (radius > 0) doc.roundedRect(x, y, w, h, radius);
  else doc.rect(x, y, w, h);
  if (fillColor && strokeColor) doc.fillAndStroke();
  else if (fillColor) doc.fill();
  else doc.stroke();
  doc.restore();
}

// ── Page number footer ──────────────────────────────────────────────────────
let pageNum = 0;
function addPageNum(doc) {
  pageNum++;
  if (pageNum <= 2) return; // cover + toc
  const n = pageNum - 2;
  doc.save()
    .font(F.reg).fontSize(8).fillColor(C.tertiary)
    .text(`FoodLoop · Technischer Anhang · Vertraulich`, ML, PH - 36, { width: CW/2, align: "left" })
    .text(`${n}`, ML, PH - 36, { width: CW, align: "right" })
    .restore();
}

// ── Render inline bold/code text ───────────────────────────────────────────
function drawInlineText(doc, rawText, x, y, opts = {}) {
  const size = opts.size || 10.5;
  const lineW = opts.width || CW;
  const color = opts.color || C.secondary;
  const parts = rawText.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  let cx = x;
  let lineHeight = size * 1.65;
  let maxW = lineW;

  // Simplified: render as single block (pdfkit handles word wrap)
  const cleaned = strip(rawText);
  doc.font(F.reg).fontSize(size).fillColor(color);
  doc.text(cleaned, x, y, { width: lineW, align: opts.align || "left", lineGap: size * 0.25 });
  return doc.y;
}

// ── TABLE renderer ─────────────────────────────────────────────────────────
function renderTable(doc, node) {
  const { headers, rows } = node;
  const colCount = headers.length;
  if (!colCount) return;

  // Calculate column widths
  const colW = Math.floor(CW / colCount);
  const lastColW = CW - colW * (colCount - 1);
  const colWidths = headers.map((_, i) => i === colCount - 1 ? lastColW : colW);

  const cellPadX = 8, cellPadY = 6;
  const headerH = 24;
  const rowH = 22;

  // Check if table fits on page
  const totalH = headerH + rows.length * rowH + 4;
  if (doc.y + totalH > PH - MB - 40) {
    doc.addPage();
    addPageNum(doc);
  }

  let ty = doc.y;

  // Header row
  let cx = ML;
  for (let i = 0; i < colCount; i++) {
    const isFirst = i === 0, isLast = i === colCount - 1;
    drawRect(doc, cx, ty, colWidths[i], headerH, C.ink, null,
      isFirst ? 3 : isLast ? 3 : 0);
    doc.save().font(F.bold).fontSize(8.5).fillColor(C.white)
      .text(headers[i], cx + cellPadX, ty + cellPadY, {
        width: colWidths[i] - cellPadX * 2, lineBreak: false, ellipsis: true
      }).restore();
    cx += colWidths[i];
  }
  ty += headerH;

  // Data rows
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const bg = r % 2 === 0 ? C.surface : C.white;
    cx = ML;
    const cells = [];
    // Pre-calculate row height by measuring text
    let maxCellLines = 1;
    for (let c = 0; c < colCount; c++) {
      const text = strip(row[c] || "");
      cells.push(text);
    }

    for (let c = 0; c < colCount; c++) {
      drawRect(doc, cx, ty, colWidths[c], rowH, bg, C.border);
      doc.save()
        .font(c === 0 ? F.bold : F.reg)
        .fontSize(8.5)
        .fillColor(c === 0 ? C.ink : C.secondary)
        .text(cells[c], cx + cellPadX, ty + cellPadY, {
          width: colWidths[c] - cellPadX * 2, lineBreak: false, ellipsis: true
        }).restore();
      cx += colWidths[c];
    }
    ty += rowH;
  }

  doc.y = ty + 10;
}

// ── CODE BLOCK renderer ─────────────────────────────────────────────────────
function renderCode(doc, node) {
  const lines = node.text.split("\n");
  const lineH = 11.5;
  const padX = 14, padY = 12;
  const blockH = lines.length * lineH + padY * 2;

  if (doc.y + blockH > PH - MB - 40) {
    doc.addPage();
    addPageNum(doc);
  }

  const by = doc.y;
  drawRect(doc, ML, by, CW, blockH, C.codeBg, null, 8);
  doc.save().font(F.mono).fontSize(8).fillColor(C.codeText);
  for (let i = 0; i < lines.length; i++) {
    doc.text(lines[i], ML + padX, by + padY + i * lineH, {
      width: CW - padX * 2, lineBreak: false, ellipsis: true
    });
  }
  doc.restore();
  doc.y = by + blockH + 10;
}

// ── COVER PAGE ──────────────────────────────────────────────────────────────
function renderCover(doc) {
  // Background
  drawRect(doc, 0, 0, PW, PH, C.ink, null);

  // Logo (white)
  try {
    doc.save().opacity(0.95)
      .image(logoPath, PW/2 - 50, 160, { width: 100, fit: [100, 100] })
      .restore();
    // Invert to white: draw a white-filled rect with multiply blend? Not easy in pdfkit.
    // Instead overlay a semi-transparent white rect
    // pdfkit doesn't support blend modes, so use the image directly
    // The logo is dark on transparent — on black bg it looks inverted (like white)
  } catch(e) { console.log("Logo skip:", e.message); }

  // FoodLoop wordmark
  doc.save().font(F.bold).fontSize(24).fillColor(C.white)
    .text("FoodLoop", 0, 275, { align: "center", width: PW }).restore();

  // Title
  doc.save().font(F.bold).fontSize(30).fillColor(C.white)
    .text("Technischer Anhang\nfür Investoren", 0, 330, {
      align: "center", width: PW, lineGap: 4
    }).restore();

  // Subtitle
  doc.save().font(F.reg).fontSize(13).fillColor("rgba(255,255,255,0.6)")
    .fillColor("#9A9A9F")
    .text("Vollständige Systemarchitektur · Stand Juli 2026", 0, 400, {
      align: "center", width: PW
    }).restore();

  // Divider
  doc.save().strokeColor("#3A3A3F").lineWidth(1)
    .moveTo(PW/2 - 30, 432).lineTo(PW/2 + 30, 432).stroke().restore();

  // Stats grid (2 rows × 3 cols)
  const stats = [
    ["~80", "API-Endpunkte"],
    ["29", "Datenbanktabellen"],
    ["585", "Automatische Tests"],
    ["8", "Shared Libraries"],
    ["17", "Kapitel"],
    ["4", "Säulen (Score)"],
  ];
  const gridW = 480, gridH = 120;
  const gx = (PW - gridW) / 2, gy = 452;
  const boxW = gridW / 3, boxH = gridH / 2;

  for (let i = 0; i < stats.length; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const bx = gx + col * boxW, by = gy + row * boxH;
    drawRect(doc, bx + 4, by + 4, boxW - 8, boxH - 8, "#1A1A1F", "#2E2E34", 10);
    doc.save().font(F.bold).fontSize(20).fillColor(C.white)
      .text(stats[i][0], bx + 4, by + 14, { align: "center", width: boxW - 8 }).restore();
    doc.save().font(F.reg).fontSize(8.5).fillColor("#6E6E73")
      .text(stats[i][1], bx + 4, by + 37, { align: "center", width: boxW - 8 }).restore();
  }

  // Footer
  doc.save().font(F.reg).fontSize(8).fillColor("#3A3A3F")
    .text("Vertraulich · FoodLoop GmbH · foodloop.life", 0, PH - 44, {
      align: "center", width: PW
    }).restore();
}

// ── TOC PAGE ────────────────────────────────────────────────────────────────
function renderToc(doc) {
  doc.addPage();
  addPageNum(doc);

  // Logo small
  try {
    doc.image(logoPath, ML, MT, { width: 32, fit: [32, 32] });
  } catch(e) {}

  doc.save().font(F.bold).fontSize(22).fillColor(C.ink)
    .text("Inhaltsverzeichnis", ML, MT + 48).restore();

  const items = [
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

  let ty = MT + 94;
  for (let i = 0; i < items.length; i++) {
    // alternating bg
    if (i % 2 === 0) drawRect(doc, ML - 4, ty - 3, CW + 8, 22, C.surface, null, 4);

    doc.save().font(F.bold).fontSize(9.5).fillColor(C.tertiary)
      .text(`${i + 1}`, ML, ty, { width: 22 }).restore();
    doc.save().font(F.reg).fontSize(10.5).fillColor(C.ink)
      .text(items[i], ML + 26, ty, { width: CW - 26 - 30 }).restore();
    ty += 22;
  }

  // Footer note
  doc.save().font(F.italic).fontSize(8.5).fillColor(C.tertiary)
    .text("Alle Angaben beziehen sich auf den produktiven Stand der Codebasis.", ML, ty + 20).restore();
}

// ── MAIN RENDERER ──────────────────────────────────────────────────────────
function renderContent(doc, nodes) {
  let prevType = null;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];

    // Page margin check
    if (doc.y > PH - MB - 60 && node.type !== "spacer") {
      doc.addPage();
      addPageNum(doc);
    }

    switch (node.type) {
      case "h1": {
        // New page for each major section (except first)
        if (prevType !== null) {
          doc.addPage();
          addPageNum(doc);
        }
        // Section pill strip
        drawRect(doc, ML, MT, CW, 2, C.ink, null);
        doc.y = MT + 14;
        doc.save().font(F.bold).fontSize(22).fillColor(C.ink)
          .text(strip(node.text), ML, doc.y, { width: CW }).restore();
        doc.y += 4;
        hRule(doc, doc.y, C.ink, 1.5);
        doc.y += 16;
        break;
      }
      case "h2": {
        const gap = prevType === "h1" ? 2 : 28;
        doc.y += gap;
        if (doc.y > PH - MB - 80) { doc.addPage(); addPageNum(doc); doc.y = MT; }
        doc.save().font(F.bold).fontSize(14.5).fillColor(C.ink)
          .text(strip(node.text), ML, doc.y, { width: CW }).restore();
        doc.y += 10;
        hRule(doc, doc.y, C.border, 0.5);
        doc.y += 10;
        break;
      }
      case "h3": {
        doc.y += prevType === "h2" ? 4 : 18;
        if (doc.y > PH - MB - 60) { doc.addPage(); addPageNum(doc); doc.y = MT; }
        doc.save().font(F.bold).fontSize(11.5).fillColor(C.ink)
          .text(strip(node.text), ML, doc.y, { width: CW }).restore();
        doc.y += 8;
        break;
      }
      case "h4": {
        doc.y += 12;
        doc.save().font(F.bold).fontSize(10.5).fillColor(C.secondary)
          .text(strip(node.text), ML, doc.y, { width: CW }).restore();
        doc.y += 6;
        break;
      }
      case "p": {
        const t = strip(node.text);
        if (!t) break;
        if (t.startsWith("Stand:") || t.startsWith("*")) {
          doc.save().font(F.italic).fontSize(9).fillColor(C.tertiary)
            .text(t, ML, doc.y, { width: CW }).restore();
        } else {
          doc.save().font(F.reg).fontSize(10.5).fillColor(C.secondary)
            .text(t, ML, doc.y, { width: CW, lineGap: 2 }).restore();
        }
        doc.y += 4;
        break;
      }
      case "li": {
        const t = strip(node.text);
        if (!t) break;
        const bullet = node.ordered ? "–" : "•";
        doc.save().font(F.reg).fontSize(10.5).fillColor(C.secondary)
          .text(bullet, ML + 6, doc.y, { width: 14, lineBreak: false })
          .text(t, ML + 22, doc.y, { width: CW - 22, lineGap: 2 }).restore();
        doc.y += 3;
        break;
      }
      case "hr": {
        doc.y += 8;
        hRule(doc, doc.y, C.border, 0.5);
        doc.y += 12;
        break;
      }
      case "spacer": {
        if (prevType !== "spacer") doc.y += 6;
        break;
      }
      case "code": {
        doc.y += 8;
        renderCode(doc, node);
        break;
      }
      case "table": {
        doc.y += 8;
        renderTable(doc, node);
        break;
      }
    }

    prevType = node.type;
  }
}

// ── MAIN ────────────────────────────────────────────────────────────────────
console.log("Parsing Markdown…");
const nodes = parseMd(mdText);
// Remove first H1 (title) and Stand line — we have a cover
const startIdx = nodes.findIndex(n => n.type === "h2");
const contentNodes = startIdx > 0 ? nodes.slice(startIdx) : nodes;

console.log(`Parsed ${nodes.length} nodes (${contentNodes.length} content). Generating PDF…`);

const doc = new PDFDocument({
  size: "A4",
  margin: 0,
  bufferPages: true,
  info: {
    Title: "FoodLoop — Technischer Anhang für Investoren",
    Author: "FoodLoop GmbH",
    Subject: "Systemarchitektur, API, Score-Engine, DSGVO — Juli 2026",
    Keywords: "FoodLoop, Investor, Technical Appendix, Score Engine, API",
  },
});

const stream = createWriteStream(outPath);
doc.pipe(stream);

// Cover
renderCover(doc);

// TOC
renderToc(doc);

// Content
doc.addPage();
addPageNum(doc);
doc.y = MT;
renderContent(doc, contentNodes);

doc.flushPages();
doc.end();

await new Promise((resolve, reject) => {
  stream.on("finish", resolve);
  stream.on("error", reject);
});

console.log(`✓ PDF saved → ${outPath}`);
console.log(`  File size: ${(readFileSync(outPath).length / 1024).toFixed(0)} KB`);
