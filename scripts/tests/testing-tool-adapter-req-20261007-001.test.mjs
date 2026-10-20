import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { analyzeChangedCoverage } from '../lib/testing-coverage.mjs';

// 场景：工具适配器输出隐式 else 无独立坐标（Istanbul 不同版本的合法形式）。
// 输入：实际工具的分支计数；仅在工具边界注入缺失的展示坐标。
// 预期：调用所选适配器，以真实父条件定位；不替换被测范围/计数计算。
// 单号：REQ-20261007-001。
const source = 'export function choose(value){if(value)return 1;return 0;}';
let calls = 0;
const createTool = options => {
  calls += 1;
  const tool = createInstrumenter(options);
  return { instrumentSync: (...args) => tool.instrumentSync(...args), lastFileCoverage() {
    const map = tool.lastFileCoverage();
    map.branchMap['0'].locations[1] = { start: {}, end: {} };
    return map;
  } };
};
const tool = createTool({ esModules: true });
tool.instrumentSync(source, '/p/a.mjs');
const coverage = tool.lastFileCoverage();
coverage.f['0'] = 1; coverage.b['0'] = [1, 0];
calls = 0;
const result = analyzeChangedCoverage({ sources: { '/p/a.mjs': source }, baseline: {}, coverage: { '/p/a.mjs': coverage }, createTool });
assert.equal(calls, 1, '范围核验必须调用选定工具适配器');
assert.equal(result.changed.complete, false);
assert.equal(result.changed.uncovered[0].location.start.line, 1);
console.log('✓ COV-08-ADAPTER：所选工具参与范围核验，缺显示坐标回落实际父条件');
