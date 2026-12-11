import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPdf, wrapText, textWidth, toWinAnsi, LOG_WEIGHTS } from '../js/pdf.js';

const asText = (bytes) => new TextDecoder().decode(bytes);

test('buildPdf makes a well-formed PDF whose cross-reference table points at each object', () => {
  const pdf = asText(buildPdf([{ type: 'title', text: 'Doctor report' }, { type: 'para', text: 'Hello' }], { title: 'Doctor report' }));
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.ok(pdf.endsWith('%%EOF\n'));
  const xrefAt = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.ok(pdf.slice(xrefAt).startsWith('xref'));
  const offsets = [...pdf.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offsets.forEach((off, i) => assert.ok(pdf.slice(off).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
});

test('Dutch letters, the euro sign and quotes are written in WinAnsi, the rest stays ASCII', () => {
  const pdf = asText(buildPdf([{ type: 'para', text: 'Café € ‘ok’ ≥ 3' }]));
  assert.match(pdf, /\(Caf\\351 \\200 \\221ok\\222 >= 3\)/);
  assert.ok([...pdf].every((c) => c.charCodeAt(0) < 128));
  assert.deepEqual(toWinAnsi('ë'), [0xeb]);
});

test('brackets and backslashes in text are escaped', () => {
  const pdf = asText(buildPdf([{ type: 'para', text: 'a (b) \\ c' }]));
  assert.match(pdf, /\(a \\\(b\\\) \\\\ c\)/);
});

test('wrapped lines never run wider than the space they get', () => {
  const long = 'Night sweats and broken sleep the night before, then a headache the next day, again and again '.repeat(4);
  for (const line of wrapText(long, 10, false, 200)) assert.ok(textWidth(line, 10) <= 200, line);
  assert.deepEqual(wrapText('', 10, false, 100), ['']);
});

test('a long headache log continues over several pages, repeating its header', () => {
  const header = ['Date', 'Intensity', 'Type', 'Onset', 'Duration', 'Symptoms', 'Medication', 'Period', 'Logged factors'];
  const rows = Array.from({ length: 160 }, (_, i) => [`2026-0${1 + (i % 9)}-1${i % 10}`, '6', 'Migraine', 'Morning', '4-24 h', 'Nausea, light sensitivity', 'Sumatriptan (helped)', '', 'Poor sleep, stress']);
  const pdf = asText(buildPdf([{ type: 'table', header, rows, small: true, weights: LOG_WEIGHTS }]));
  const pageCount = Number(pdf.match(/\/Type \/Pages .*\/Count (\d+)/)[1]);
  assert.ok(pageCount >= 3, `pages: ${pageCount}`);
  assert.equal((pdf.match(/\(Logged factors\) Tj/g) || []).length, pageCount);
  assert.match(pdf, new RegExp(`\\(${pageCount} / ${pageCount}\\) Tj`));
});

test('log table headers are not split inside a word', () => {
  const header = ['Datum', 'Intensiteit', 'Type', 'Aanvang', 'Duur', 'Symptomen', 'Medicatie', 'Menstruatie', 'Gelogde factoren'];
  const pdf = asText(buildPdf([{ type: 'table', header, rows: [['2026-10-08', '7', 'Spanningshoofdpijn', '', '', '', '', '', 'beeldschermgebruik']], small: true, weights: LOG_WEIGHTS }]));
  assert.match(pdf, /\(Spanningshoofdpijn\) Tj/);
  assert.match(pdf, /\(Intensiteit\) Tj/);
  assert.match(pdf, /\(Menstruatie\) Tj/);
});
