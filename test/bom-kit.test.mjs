import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCirvalenSearchUrl,
  classifyBomPartToken,
  estimateStandardPackQty,
  formatBomCleanCsv,
  formatBomMarkdownTable,
  normalizeMpn,
  parseAndCleanBom,
} from '../src/index.mjs';

test('normalizeMpn strips punctuation into uppercase canonical token', () => {
  assert.equal(normalizeMpn(' stm32f103c8t6-tr '), 'STM32F103C8T6TR');
  assert.equal(normalizeMpn('TR0805B400RP0525Z'), 'TR0805B400RP0525Z');
});

test('classifyBomPartToken flags DNP rows and bare schematic values lacking MPNs', () => {
  assert.equal(classifyBomPartToken('', '100nF 16V', '').status, 'generic_value');
  assert.equal(classifyBomPartToken('10K', '10K', '').status, 'generic_value');
  assert.equal(classifyBomPartToken('DNP', '0R', '').status, 'dnp');
  assert.equal(classifyBomPartToken('OPA2320AQDGKRQ1', 'OpAmp', '').status, 'ok');
});

test('estimateStandardPackQty maps SMD passives, QFN, and LQFP/BGA packages accurately', () => {
  assert.equal(estimateStandardPackQty({ footprint: 'R_0402_1005Metric' }), 10000);
  assert.equal(estimateStandardPackQty({ footprint: 'C_0805_2012Metric' }), 4000);
  assert.equal(estimateStandardPackQty({ footprint: 'LQFP-48_7x7mm' }), 250);
  assert.equal(estimateStandardPackQty({ footprint: 'VQFN-24' }), 3000);
});

test('parseAndCleanBom consolidates duplicate MPNs, skips DNP, multiplies boards, and flags bare values', () => {
  const sampleCsv = [
    'Designator,Comment,Footprint,Manufacturer,MPN,Qty,DNP',
    '"U1",MCU,LQFP-48,STMicroelectronics,STM32F103C8T6,1,',
    '"R1, R2",400R 0.1%,0805,Ever Ohms Tech,TR0805B400RP0525Z,2,',
    '"R3",400R 0.1%,0805,Ever Ohms Tech,TR0805B400RP0525Z,1,',
    '"C1, C2",100nF,0402,,,2,',
    '"TP1",TestPoint,TP,,,1,DNP',
  ].join('\n');

  const res = parseAndCleanBom(sampleCsv, { boardMultiplier: 50 });
  assert.equal(res.summary.totalUniqueMpns, 2);
  assert.equal(res.summary.dnpCount, 1);
  assert.equal(res.summary.warningCount, 1);

  const mcu = res.lines.find((l) => l.mpn === 'STM32F103C8T6');
  assert.equal(mcu.totalOrderQty, 50);
  assert.equal(mcu.estimatedSpq, 250);
  assert.equal(mcu.lookupUrl, buildCirvalenSearchUrl('STM32F103C8T6'));

  const resLine = res.lines.find((l) => l.mpn === 'TR0805B400RP0525Z');
  assert.equal(resLine.qtyPerBoard, 3);
  assert.equal(resLine.totalOrderQty, 150);
  assert.deepEqual(resLine.designators, ['R1', 'R2', 'R3']);

  const md = formatBomMarkdownTable(res);
  assert.match(md, /STM32F103C8T6/);
  assert.match(md, /https:\/\/cirvalen\.com\/search\/TR0805B400RP0525Z/);

  const csvOut = formatBomCleanCsv(res);
  assert.match(csvOut, /STM32F103C8T6,STMicroelectronics,LQFP-48,U1,1,50,250/);
});
