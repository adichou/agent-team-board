import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { analyzeChangedCoverage } from '../lib/testing-coverage.mjs';

// 场景：工具计数损坏或隐式 else 无独立源码坐标。
// 输入：Infinity、负数、小数计数，以及真实 if 探针的两个去向。
// 预期：非法计数不产生完成结果；隐式 else 定位到所属条件。
// 单号：REQ-20261007-001。
const source = 'export function choose(value){if(value)return 1;return 0;}';
const tool = createInstrumenter({ esModules: true });
tool.instrumentSync(source, '/p/a.mjs');
const shape = tool.lastFileCoverage();
const measure = map => analyzeChangedCoverage({ sources: { '/p/a.mjs': source }, baseline: {}, coverage: { '/p/a.mjs': map } });
for (const value of [Infinity, -1, 0.5]) {
  const map = structuredClone(shape);
  map.f['0'] = value;
  assert.throws(() => measure(map), /函数覆盖/);
}
for (const value of [Infinity, -1, 0.5]) {
  const map = structuredClone(shape);
  map.b['0'][0] = value;
  assert.throws(() => measure(map), /分支覆盖/);
}
const map = structuredClone(shape);
map.f['0'] = 1; map.b['0'] = [1, 0];
assert.equal(measure(map).changed.uncovered[0].location.start.line, 1);
console.log('✓ COV-09C：非法工具计数拒绝，隐式 else 具有源码位置');
