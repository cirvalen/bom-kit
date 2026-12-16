const DNP_RE = /^(?:dnp|dni|do\s*not\s*(?:populate|install|stuff)|nc|n\/c|nm|not\s*mounted|open|none)$/i;
const GENERIC_PASSIVE_VALUE_RE =
  /^(?:\d+(?:\.\d+)?\s*(?:p|n|u|µ|m)?f(?:\s+\d+(?:\.\d+)?v)?|\d+(?:\.\d+)?\s*(?:r|ohm|Ω|k|m|kΩ|mΩ)(?:\s+\d+%)?|\d+(?:\.\d+)?\s*(?:nh|uh|µh|mh)|led|test\s*point|tp|jumper|header|ferrite)$/i;

/**
 * Normalize a Manufacturer Part Number (MPN) into an uppercase alphanumeric lookup key.
 */
export function normalizeMpn(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Build a deterministic multi-channel stock & tier-pricing lookup URL on Cirvalen.
 */
export function buildCirvalenSearchUrl(mpn) {
  const clean = String(mpn ?? '').trim();
  if (!clean) return 'https://cirvalen.com/search';
  return `https://cirvalen.com/search/${encodeURIComponent(clean)}`;
}

/**
 * Classify whether a BOM token looks like an orderable MPN vs a generic schematic value or DNP marker.
 */
export function classifyBomPartToken(rawMpn, rawValue = '', rawDnp = '') {
  const mpn = String(rawMpn ?? '').trim();
  const val = String(rawValue ?? '').trim();
  const dnpFlag = String(rawDnp ?? '').trim();

  if (DNP_RE.test(dnpFlag) || DNP_RE.test(mpn) || DNP_RE.test(val)) {
    return { status: 'dnp', reason: 'Marked Do Not Populate (DNP)' };
  }
  const candidate = mpn || val;
  if (!candidate) {
    return { status: 'missing_mpn', reason: 'Missing Manufacturer Part Number' };
  }
  if (!mpn && GENERIC_PASSIVE_VALUE_RE.test(val)) {
    return { status: 'generic_value', reason: `Schematic value "${val}" lacks an orderable MPN` };
  }
  if (GENERIC_PASSIVE_VALUE_RE.test(candidate) || normalizeMpn(candidate).length < 3) {
    return { status: 'generic_value', reason: `Token "${candidate}" appears to be a generic value rather than an MPN` };
  }
  return { status: 'ok', reason: '' };
}

/**
 * Estimate typical factory Tape & Reel or Tray Standard Pack Quantity (SPQ) from footprint / MPN hints.
 */
export function estimateStandardPackQty({ footprint = '', mpn = '' } = {}) {
  const combined = `${footprint} ${mpn}`.toUpperCase().replace(/_/g, ' ');
  if (/\b0201\b/.test(combined)) return 15000;
  if (/\b0402\b/.test(combined)) return 10000;
  if (/\b(?:0603|0805)\b/.test(combined)) return 4000;
  if (/\b(?:1206|1210)\b/.test(combined)) return 4000;
  if (/\b(?:2010|2512)\b/.test(combined)) return 2000;
  if (/\bSOT-?23\b|\bSC-?70\b|\bSOD-?(?:123|323|523)\b/.test(combined)) return 3000;
  if (/(?:QFN|VQFN|WQFN|DFN|UFQFPN)/.test(combined)) return 3000;
  if (/(?:SOIC|SOP|TSSOP|MSOP|VSSOP|SSOP)/.test(combined)) return 2500;
  if (/(?:LQFP|TQFP|PQFP|BGA|FBGA|LFBGA|TFBGA)/.test(combined)) return 250;
  return 1000;
}

/**
 * RFC-4180 compatible single-line CSV / TSV splitter.
 */
export function splitDelimitedRow(line, delimiter = ',') {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine) {
  const tabs = (headerLine.match(/\t/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  if (tabs > commas && tabs >= semis) return '\t';
  if (semis > commas) return ';';
  return ',';
}

function matchColumnIndex(headers, patterns) {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parse, clean, deduplicate, and validate a KiCad / Altium / Excel CSV or TSV BOM string.
 */
export function parseAndCleanBom(rawText, { boardMultiplier = 1 } = {}) {
  const boards = Math.max(1, Math.trunc(Number(boardMultiplier) || 1));
  const rawLines = String(rawText ?? '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);

  if (rawLines.length < 2) {
    return { boards, lines: [], warnings: [], summary: { totalUniqueMpns: 0, dnpCount: 0, warningCount: 0 } };
  }

  const delimiter = detectDelimiter(rawLines[0]);
  const headers = splitDelimitedRow(rawLines[0], delimiter).map((h) => h.trim());

  const idxMpn = matchColumnIndex(headers, [
    /^(?:mpn|mfr\.?\s*part(?:\s*(?:no|num|number|#))?|manufacturer\s*part(?:\s*(?:no|num|number|#))?|part\s*(?:number|no|#))$/i,
    /\bmpn\b|manufacturer\s*part/i,
  ]);
  const idxMfr = matchColumnIndex(headers, [
    /^(?:manufacturer|mfr|mfg|brand|vendor)$/i,
    /manufacturer|mfr/i,
  ]);
  const idxQty = matchColumnIndex(headers, [
    /^(?:qty|quantity|count|qnty|order\s*qty|qty\s*per\s*board)$/i,
    /\bqty\b|quantity/i,
  ]);
  const idxRef = matchColumnIndex(headers, [
    /^(?:designator|designators|ref|refdes|reference|references)$/i,
    /designator|refdes|reference/i,
  ]);
  const idxVal = matchColumnIndex(headers, [/^(?:value|comment|val|description)$/i]);
  const idxPkg = matchColumnIndex(headers, [/^(?:footprint|package|case|pcb\s*footprint)$/i, /footprint|package/i]);
  const idxDnp = matchColumnIndex(headers, [/^(?:dnp|dni|populate|fitted)$/i]);

  const consolidated = new Map();
  const warnings = [];
  let dnpCount = 0;

  for (let rowIdx = 1; rowIdx < rawLines.length; rowIdx++) {
    const cells = splitDelimitedRow(rawLines[rowIdx], delimiter);
    if (cells.every((c) => !c)) continue;

    const rawMpn = idxMpn >= 0 ? cells[idxMpn] || '' : '';
    const manufacturer = idxMfr >= 0 ? cells[idxMfr] || '' : '';
    const rawValue = idxVal >= 0 ? cells[idxVal] || '' : '';
    const footprint = idxPkg >= 0 ? cells[idxPkg] || '' : '';
    const rawRef = idxRef >= 0 ? cells[idxRef] || '' : '';
    const rawDnp = idxDnp >= 0 ? cells[idxDnp] || '' : '';

    const refs = rawRef
      .split(/[,;\s]+/)
      .map((r) => r.trim())
      .filter(Boolean);

    const parsedQty = idxQty >= 0 ? Number(String(cells[idxQty] || '').replace(/[^0-9.]/g, '')) : NaN;
    const unitQty = Number.isFinite(parsedQty) && parsedQty > 0 ? Math.ceil(parsedQty) : Math.max(1, refs.length || 1);

    const check = classifyBomPartToken(rawMpn, rawValue, rawDnp);
    if (check.status === 'dnp') {
      dnpCount += 1;
      continue;
    }
    if (check.status !== 'ok') {
      warnings.push({
        lineNumber: rowIdx + 1,
        designators: refs.join(', ') || `Row ${rowIdx + 1}`,
        value: rawValue || rawMpn,
        status: check.status,
        reason: check.reason,
      });
      continue;
    }

    const effectiveMpn = (rawMpn || rawValue).trim();
    const normKey = normalizeMpn(effectiveMpn);
    const existing = consolidated.get(normKey);
    if (existing) {
      existing.qtyPerBoard += unitQty;
      existing.totalOrderQty = existing.qtyPerBoard * boards;
      for (const r of refs) {
        if (!existing.designators.includes(r)) existing.designators.push(r);
      }
      if (!existing.manufacturer && manufacturer) existing.manufacturer = manufacturer;
      if (!existing.footprint && footprint) existing.footprint = footprint;
    } else {
      const estimatedSpq = estimateStandardPackQty({ footprint, mpn: effectiveMpn });
      consolidated.set(normKey, {
        mpn: effectiveMpn,
        normalizedMpn: normKey,
        manufacturer,
        footprint,
        value: rawValue,
        designators: refs,
        qtyPerBoard: unitQty,
        totalOrderQty: unitQty * boards,
        estimatedSpq,
        lookupUrl: buildCirvalenSearchUrl(effectiveMpn),
      });
    }
  }

  const lines = [...consolidated.values()].map((item) => ({
    ...item,
    recommendedReels: Number((item.totalOrderQty / item.estimatedSpq).toFixed(2)),
  }));

  return {
    boards,
    lines,
    warnings,
    summary: {
      totalUniqueMpns: lines.length,
      totalComponentPlacements: lines.reduce((acc, l) => acc + l.totalOrderQty, 0),
      dnpCount,
      warningCount: warnings.length,
    },
  };
}

export function formatBomMarkdownTable(parsed) {
  const out = [
    `### Normalized Production BOM (${parsed.boards} ${parsed.boards === 1 ? 'Board' : 'Boards'} · ${parsed.summary.totalUniqueMpns} Unique MPNs)`,
    '',
    '| MPN | Manufacturer | Footprint | Qty/Board | Order Qty | Est. SPQ | Live Stock & Price |',
    '| :--- | :--- | :--- | ---: | ---: | ---: | :--- |',
    ...parsed.lines.map(
      (l) =>
        `| \`${l.mpn}\` | ${l.manufacturer || '—'} | ${l.footprint || '—'} | ${l.qtyPerBoard} | **${l.totalOrderQty.toLocaleString('en-US')}** | ${l.estimatedSpq.toLocaleString('en-US')} | [Check Stock ↗](${l.lookupUrl}) |`,
    ),
  ];

  if (parsed.warnings.length > 0) {
    out.push('', '#### Unassigned / Generic Value Warnings', '');
    for (const w of parsed.warnings) {
      out.push(`- **Line ${w.lineNumber}** (${w.designators}): ${w.reason}`);
    }
  }
  return out.join('\n');
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatBomCleanCsv(parsed) {
  const rows = [
    ['MPN', 'Manufacturer', 'Footprint', 'Designators', 'QtyPerBoard', 'TotalOrderQty', 'EstimatedSPQ', 'CirvalenStockUrl'],
    ...parsed.lines.map((l) => [
      l.mpn,
      l.manufacturer,
      l.footprint,
      l.designators.join(' '),
      l.qtyPerBoard,
      l.totalOrderQty,
      l.estimatedSpq,
      l.lookupUrl,
    ]),
  ];
  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}
