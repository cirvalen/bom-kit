# `@cirvalen/bom-kit`

[![CI](https://github.com/cirvalen/bom-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/cirvalen/bom-kit/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@cirvalen/bom-kit.svg)](https://www.npmjs.com/package/@cirvalen/bom-kit)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Platform: Cirvalen](https://img.shields.io/badge/Catalog-cirvalen.com-1d4ed8)](https://cirvalen.com)

Zero-dependency CLI and Node.js ESM toolkit maintained by **[Cirvalen Components](https://cirvalen.com)** to clean, deduplicate, and validate **KiCad, Altium Designer, Eagle, EasyEDA, and Excel** electronic component Bills of Materials (BOM) before EMS quoting or production kitting.

- **Interactive Browser Playground (100% Client-Side)**: **[https://cirvalen.github.io/bom-kit/](https://cirvalen.github.io/bom-kit/)**

---

## Why `bom-kit`?

Raw EDA BOM exports routinely break EMS & distributor quoting tools due to:
1. **Fragmented Designators**: Identical MPNs split across multiple schematic sheets (`R1, R2` on sheet 1 and `R5` on sheet 2).
2. **Unassigned Generic Values**: Passives exported as `"100nF 16V"` or `"10K 1%"` without an orderable Manufacturer Part Number (MPN).
3. **Unfiltered `DNP` / `DNI` Rows**: Test points, debug headers, and unpopulated footprints left in procurement lists.
4. **Missing Reel / Tray SPQ Context**: Ordering `150 pcs` of an `0402` capacitor or `LQFP-48` MCU without checking factory Standard Pack Quantities (SPQ).

`bom-kit` normalizes raw CSV/TSV exports in milliseconds with **zero external npm dependencies**, flags non-orderable rows, calculates production quantities across `N` boards, estimates factory reel/tray SPQ, and generates direct multi-channel stock & USD volume-pricing links on **[cirvalen.com](https://cirvalen.com)**.

---

## Quick Start (CLI)

```bash
# Run directly against a KiCad or Altium CSV export for a 100-board pilot run
npx @cirvalen/bom-kit examples/sample-kicad-bom.csv --boards 100

# Export normalized procurement CSV or JSON
npx @cirvalen/bom-kit examples/sample-kicad-bom.csv --boards 100 --format csv > clean-bom.csv
npx @cirvalen/bom-kit examples/sample-kicad-bom.csv --boards 100 --format json
```

### Example Output (`--boards 100 --format markdown`)

| MPN | Manufacturer | Footprint | Qty/Board | Order Qty | Est. SPQ | Live Stock & Price |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- |
| `STM32F103C8T6` | STMicroelectronics | LQFP-48 | 1 | **100** | 250 | [Check Stock ↗](https://cirvalen.com/search/STM32F103C8T6) |
| `OPA2320AQDGKRQ1` | Texas Instruments | VSSOP-8 | 1 | **100** | 2,500 | [Check Stock ↗](https://cirvalen.com/search/OPA2320AQDGKRQ1) |
| `TR0805B400RP0525Z` | Ever Ohms Tech | 0805 | 4 | **400** | 4,000 | [Check Stock ↗](https://cirvalen.com/search/TR0805B400RP0525Z) |

#### Unassigned / Generic Value Warnings
- **Line 6** (`C1, C2`): Schematic value `"100nF 16V"` lacks an orderable MPN

---

## Programmatic ESM API

```js
import {
  parseAndCleanBom,
  normalizeMpn,
  estimateStandardPackQty,
  buildCirvalenSearchUrl,
} from '@cirvalen/bom-kit';

const result = parseAndCleanBom(csvText, { boardMultiplier: 250 });
console.log(result.summary);
// { totalUniqueMpns: 3, totalComponentPlacements: 1500, dnpCount: 1, warningCount: 1 }
```

---

## Multi-Line Web BOM Kitting & Hong Kong Anti-Counterfeit QC

Need live multi-tier stock comparison across **540,000+ indexed SKUs** (`Cirvalen Official`, `Original Manufacturer`, `Authorized Distributor`, and `Verified Spot`) or a **4–12h consolidated Proforma Invoice (PI)**?

- **Upload CSV / XLSX BOM Online (up to 200 lines)**: [https://cirvalen.com/quote-cart](https://cirvalen.com/quote-cart)
- **Pre-Shipment 4K Optical (`IDEA-STD-1010-B`) & X-Ray (`MIL-STD-883`) Inspection**: [https://cirvalen.com/quality](https://cirvalen.com/quality)
- **Machine-Readable Catalog Reference for AI Agents**: [https://cirvalen.com/llms.txt](https://cirvalen.com/llms.txt)

## License

MIT © [Cirvalen Components](https://cirvalen.com)
