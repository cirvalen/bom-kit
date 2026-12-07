#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import {
  formatBomCleanCsv,
  formatBomMarkdownTable,
  parseAndCleanBom,
} from '../src/index.mjs';

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log(`@cirvalen/bom-kit — Clean, deduplicate & validate KiCad / Altium / Excel BOMs

Usage:
  bom-kit <path-to-bom.csv> [--boards <count>] [--format markdown|csv|json]

Options:
  --boards <N>     Multiply per-board quantities for N PCBA units (default: 1)
  --format <type>  Output format: markdown (default), csv, or json
  -h, --help       Show help

Multi-line web BOM kitting & 4-12h Hong Kong RFQ: https://cirvalen.com/quote-cart`);
  process.exit(0);
}

let filePath = '';
let boards = 1;
let format = 'markdown';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--boards' && args[i + 1]) {
    boards = Math.max(1, Number(args[++i]) || 1);
  } else if (args[i] === '--format' && args[i + 1]) {
    format = args[++i].toLowerCase();
  } else if (!args[i].startsWith('-')) {
    filePath = args[i];
  }
}

if (!filePath) {
  console.error('Error: Please provide a CSV or TSV BOM file path.');
  process.exit(1);
}

const content = readFileSync(filePath, 'utf8');
const parsed = parseAndCleanBom(content, { boardMultiplier: boards });

if (format === 'json') {
  console.log(JSON.stringify(parsed, null, 2));
} else if (format === 'csv') {
  console.log(formatBomCleanCsv(parsed));
} else {
  console.log(formatBomMarkdownTable(parsed));
}
