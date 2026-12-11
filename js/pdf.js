// Builds the doctor report as a real PDF file, without any library.
//
// Why this exists: an iPhone web app opened from the home screen silently
// ignores window.print(), so there Clary makes the PDF itself and hands it to
// the share sheet (Print, Save to Files, Mail). Everywhere else the browser's
// own print dialog is used.
//
// The PDF uses the standard fonts Helvetica and Helvetica-Bold (nothing is
// embedded) with WinAnsi encoding, which covers English and Dutch text, the
// euro sign and typographic quotes. The output is plain ASCII, so string
// lengths are byte offsets.

// Character widths (1/1000 em) for WinAnsi codes 32-255, from the Helvetica
// and Helvetica-Bold AFM metrics.
const W_REGULAR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,556,222,556,333,1000,556,556,333,1000,667,333,1000,556,611,556,556,222,222,333,333,350,556,1000,333,1000,500,333,944,556,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,611,278,556,500,1000,556,556,333,1000,667,333,1000,611,611,611,611,278,278,500,500,350,556,1000,333,1000,556,333,944,611,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
// Unicode characters that WinAnsi puts in its 0x80-0x9F range.
const WIN = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
  0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
// Stand-ins for a few characters WinAnsi doesn't have.
const FALLBACK = { 0x2264: '<=', 0x2265: '>=', 0x2212: '-', 0x2011: '-', 0x2010: '-', 0x2192: '->', 0x2009: ' ', 0x202f: ' ', 0x200b: '' };

export function toWinAnsi(str) {
  const out = [];
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    if (c === 9 || c === 10 || c === 13) out.push(32);
    else if ((c >= 32 && c < 127) || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else if (WIN[c]) out.push(WIN[c]);
    else if (c in FALLBACK) for (const f of FALLBACK[c]) out.push(f.charCodeAt(0));
    else out.push(63); // '?'
  }
  return out;
}

export function textWidth(str, size, bold = false) {
  const table = bold ? W_BOLD : W_REGULAR;
  let w = 0;
  for (const c of toWinAnsi(str)) w += table[c - 32] || 0;
  return (w * size) / 1000;
}

// Splits text into lines no wider than maxWidth, breaking inside a word only
// when that one word is too wide on its own.
export function wrapText(str, size, bold, maxWidth) {
  const words = String(str).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  const fits = (s) => textWidth(s, size, bold) <= maxWidth;
  for (let word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (fits(candidate)) { line = candidate; continue; }
    if (line) { lines.push(line); line = ''; }
    while (!fits(word)) {
      let cut = word.length - 1;
      while (cut > 1 && !fits(word.slice(0, cut))) cut--;
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function pdfString(str) {
  let s = '(';
  for (const c of toWinAnsi(str)) {
    if (c === 40 || c === 41 || c === 92) s += `\\${String.fromCharCode(c)}`;
    else if (c < 32 || c > 126) s += `\\${c.toString(8).padStart(3, '0')}`;
    else s += String.fromCharCode(c);
  }
  return `${s})`;
}

const n2 = (v) => (Math.round(v * 100) / 100).toString();
const INK = '0.231 0.184 0.165';
const SOFT = '0.45 0.41 0.39';
const RULE = '0.86 0.83 0.8';
const RULE_DARK = '0.6 0.56 0.53';

// Relative column widths for the headache log (date, intensity, type, onset,
// duration, symptoms, medication, period, logged factors).
export const LOG_WEIGHTS = [1.25, 0.75, 1.1, 1, 1, 1.6, 1.6, 0.9, 1.7];

// blocks: [{ type: 'title' | 'heading' | 'para' | 'bullets' | 'kv' | 'table', ... }]
// options: { title, footer, author }. Returns the PDF as a Uint8Array.
export function buildPdf(blocks, { title = '', footer = '', author = '' } = {}) {
  const PAGE_W = 595.28, PAGE_H = 841.89, MARGIN = 48, FOOT = 30;
  const left = MARGIN, right = PAGE_W - MARGIN, width = right - left, bottom = MARGIN + FOOT;
  const pages = [];
  let ops, y;
  const newPage = () => { ops = []; pages.push(ops); y = PAGE_H - MARGIN; };
  const ensure = (h) => { if (y - h < bottom) newPage(); };
  const text = (x, yy, str, size, bold = false, color = INK) => {
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${n2(size)} Tf ${color} rg ${n2(x)} ${n2(yy)} Td ${pdfString(str)} Tj ET`);
  };
  const rule = (yy, color = RULE, lw = 0.5, x1 = left, x2 = right) => {
    ops.push(`${color} RG ${n2(lw)} w ${n2(x1)} ${n2(yy)} m ${n2(x2)} ${n2(yy)} l S`);
  };
  const lead = (size) => size * 1.35;

  // Draws lines of text from the current y; each line needs one leading.
  const paragraph = (str, size, { bold = false, color = INK, indent = 0, bullet = false } = {}) => {
    const lines = wrapText(str, size, bold, width - indent);
    lines.forEach((ln, i) => {
      ensure(lead(size));
      y -= lead(size);
      if (bullet && i === 0) text(left + indent - 11, y + size * 0.3, '•', size, false, color);
      text(left + indent, y + size * 0.3, ln, size, bold, color);
    });
  };

  // A table whose rows may continue on the next page (the header repeats).
  const table = (header, rows, colWidths, size) => {
    const pad = 3, gap = 6, ld = lead(size);
    const cellLines = (row, bold) => row.map((cell, i) => wrapText(cell, size, bold, colWidths[i] - gap));
    const drawRow = (row, bold, ruleColor) => {
      const lines = cellLines(row, bold);
      const h = Math.max(...lines.map((l) => l.length)) * ld + pad * 2;
      let x = left;
      lines.forEach((cl, i) => {
        cl.forEach((ln, j) => text(x, y - pad - (j + 1) * ld + size * 0.3, ln, size, bold));
        x += colWidths[i];
      });
      y -= h;
      rule(y, ruleColor, bold ? 0.8 : 0.4);
    };
    const rowHeight = (row, bold) => Math.max(...cellLines(row, bold).map((l) => l.length)) * ld + pad * 2;
    const head = () => { if (header) drawRow(header, true, RULE_DARK); };
    ensure((header ? rowHeight(header, true) : 0) + (rows[0] ? rowHeight(rows[0], false) : 0));
    head();
    for (const row of rows) {
      const h = rowHeight(row, false);
      if (y - h < bottom) { newPage(); head(); }
      drawRow(row, false, RULE);
    }
  };

  const naturalWidths = (header, rows, size) => {
    const all = header ? [header, ...rows] : rows;
    const cols = Math.max(...all.map((r) => r.length));
    const nat = [];
    for (let i = 0; i < cols; i++) {
      let w = 24;
      for (const r of all) w = Math.max(w, Math.min(220, textWidth(r[i] || '', size, r === header) + 10));
      nat.push(w);
    }
    const sum = nat.reduce((a, b) => a + b, 0);
    return nat.map((w) => (w * width) / sum);
  };

  // Widths from fixed weights, but never so narrow that a word has to be
  // split (header words always; table words up to 90pt): such columns get
  // their minimum, taken from columns with room to spare.
  const weightedWidths = (weights, header, rows, size) => {
    const total = weights.reduce((a, c) => a + c, 0);
    const widths = weights.map((w) => (w * width) / total);
    const longestWord = (cell, bold) => Math.max(0, ...String(cell || '').split(/\s+/).map((word) => textWidth(word, size, bold)));
    const min = widths.map((_, i) => 7 + Math.max(
      header ? longestWord(header[i], true) : 0,
      ...rows.map((r) => Math.min(90, longestWord(r[i], false))),
    ));
    const short = widths.reduce((sum, w, i) => sum + Math.max(0, min[i] - w), 0);
    const room = widths.reduce((sum, w, i) => sum + Math.max(0, w - min[i]), 0);
    if (!short || room <= short) return widths;
    return widths.map((w, i) => (w < min[i] ? min[i] : w - ((w - min[i]) / room) * short));
  };

  newPage();
  for (const b of blocks) {
    if (b.type === 'title') {
      paragraph(b.text, 17, { bold: true });
      y -= 6;
    } else if (b.type === 'heading') {
      ensure(lead(12) + 14 + lead(10) * 2);
      y -= 12;
      paragraph(b.text, 12, { bold: true });
      y -= 3;
    } else if (b.type === 'para') {
      const size = b.fine ? 8.5 : 10;
      paragraph(b.text, size, { color: b.fine ? SOFT : INK });
      y -= 5;
    } else if (b.type === 'bullets') {
      for (const item of b.items) { paragraph(item, 10, { indent: 13, bullet: true }); y -= 2; }
      y -= 4;
    } else if (b.type === 'kv') {
      table(null, b.rows, [width * 0.68, width * 0.32], 10);
      y -= 8;
    } else if (b.type === 'table') {
      const size = b.small ? 7 : 9;
      let colWidths;
      if (b.weights) colWidths = weightedWidths(b.weights, b.header, b.rows, size);
      else colWidths = naturalWidths(b.header, b.rows, size);
      table(b.header, b.rows, colWidths, size);
      y -= 8;
    }
  }

  // Footer with page numbers, now that the page count is known.
  pages.forEach((p, i) => {
    ops = p;
    rule(MARGIN + 14, RULE, 0.4);
    if (footer) text(left, MARGIN, footer, 7.5, false, SOFT);
    const label = `${i + 1} / ${pages.length}`;
    text(right - textWidth(label, 7.5), MARGIN, label, 7.5, false, SOFT);
  });

  // Objects: 1 catalog, 2 page tree, 3-4 fonts, 5 info, then a page and its
  // content stream for every page.
  const objects = [];
  const pageIds = pages.map((_, i) => 6 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objects[5] = `<< /Title ${pdfString(title)} /Author ${pdfString(author)} /Producer (Clary) >>`;
  pages.forEach((p, i) => {
    const content = p.join('\n');
    objects[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`;
    objects[pageIds[i] + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

// Reads the rendered doctor report (article.report) into blocks for buildPdf,
// so the PDF always shows exactly what the report on screen shows.
export function blocksFromReport(root) {
  const clean = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const blocks = [];
  for (const el of root.children) {
    const tag = el.tagName;
    if (tag === 'H2') blocks.push({ type: 'title', text: clean(el) });
    else if (tag === 'H3') blocks.push({ type: 'heading', text: clean(el) });
    else if (tag === 'P') {
      const t = clean(el);
      if (t) blocks.push({ type: 'para', text: t, fine: el.classList.contains('fine') });
    } else if (tag === 'UL' || tag === 'OL') {
      blocks.push({ type: 'bullets', items: [...el.children].map(clean).filter(Boolean) });
    } else if (tag === 'TABLE') {
      const rows = [...el.rows].map((tr) => [...tr.cells].map(clean));
      if (el.classList.contains('kv')) { blocks.push({ type: 'kv', rows }); continue; }
      const hasHeader = !!(el.rows[0] && el.rows[0].cells[0] && el.rows[0].cells[0].tagName === 'TH');
      const log = el.classList.contains('log');
      blocks.push({ type: 'table', header: hasHeader ? rows[0] : null, rows: hasHeader ? rows.slice(1) : rows, small: log, weights: log ? LOG_WEIGHTS : null });
    }
  }
  return blocks;
}
