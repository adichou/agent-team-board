import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { analyzeChangedCoverage, mergeInstrumentedCoverage } from '../lib/testing-coverage.mjs';

// 场景：新增文件、修改函数、顶层及未加载分支进入完整分母。
// 输入：工具生成的覆盖映射、开发开始内容基线和生产源码。
// 预期：按真实分支计数判定，不用行覆盖率、舍入值或计划缩小范围。
// 单号：REQ-20261007-001；稳定用例 ID 直接写入测试名称。
const source = 'export function choose(x){if(x)return 1;return 0;}';
function mapping(text = source, hits = [1, 1]) {
  const tool = createInstrumenter({ esModules: true });
  tool.instrumentSync(text, '/p/a.mjs');
  const map = tool.lastFileCoverage();
  for (const key of Object.keys(map.b)) map.b[key] = hits.slice(0, map.b[key].length);
  for (const key of Object.keys(map.f)) map.f[key] = 1;
  return map;
}
const measure = (current, previous, map) => analyzeChangedCoverage({ sources: current, baseline: previous, coverage: map });
test('COV-01 修改函数的一行仍核验整函数分支', () => {
  const result = measure({ '/p/a.mjs': source }, { '/p/a.mjs': source.replace('1;', '2;') }, { '/p/a.mjs': mapping(source, [0, 0]) });
  assert.equal(result.changed.total, 2);
  assert.equal(result.changed.covered, 0);
  assert.equal(result.changed.complete, false);
  assert.equal(result.changed.uncovered[0].file, '/p/a.mjs');
});
test('COV-02 新增未加载文件仍纳入工具分母', () => {
  const result = measure({ '/p/a.mjs': source }, {}, {});
  assert.equal(result.changed.total, 2);
  assert.equal(result.changed.covered, 0);
  assert.equal(result.changed.functions[0].executed, false);
});
test('COV-03 使用内容基线而不是 HEAD', () => {
  const result = measure({ '/p/a.mjs': source }, { '/p/a.mjs': source }, { '/p/a.mjs': mapping() });
  assert.equal(result.changed.functions.length, 0);
  assert.equal(result.changed.percentage, null);
  assert.equal(result.all.covered, 2);
});
test('COV-04 重命名、移动与嵌套函数去重', () => {
  const text = 'export function outer(x){function inner(y){return y?1:0;}return x?inner(x):0;}';
  const result = measure({ '/p/a.mjs': text }, { '/p/old.mjs': text }, { '/p/a.mjs': mapping(text) });
  assert.equal(result.changed.functions.length, 2);
  assert.equal(result.changed.total, 4);
  assert.equal(result.changed.covered, 4);
});
test('COV-05 完成判定使用计数，保留未覆盖位置', () => {
  const text = 'export const choose=x=>x?1:0;';
  const result = measure({ '/p/a.mjs': text }, {}, { '/p/a.mjs': mapping(text, [1, 0]) });
  assert.equal(result.changed.total, 2);
  assert.equal(result.changed.complete, false);
  assert.equal(result.changed.uncovered.length, 1);
});
test('COV-06 changed 与 all 独立', () => {
  const old = 'export function old(x){return x?1:0;}';
  const result = measure({ '/p/a.mjs': source, '/p/old.mjs': old }, { '/p/old.mjs': old }, { '/p/a.mjs': mapping() });
  assert.equal(result.changed.complete, true);
  assert.equal(result.all.complete, false);
  assert.equal(result.all.total, 4);
});
test('COV-07 无分支执行与纯文档 N/A', () => {
  const text = 'export function value(){return 1;}';
  const unexecuted = measure({ '/p/a.mjs': text }, {}, {});
  assert.equal(unexecuted.changed.total, 0);
  assert.equal(unexecuted.changed.complete, false);
  const executed = measure({ '/p/a.mjs': text }, {}, { '/p/a.mjs': mapping(text) });
  assert.equal(executed.changed.percentage, null);
  assert.equal(executed.changed.complete, true);
  assert.equal(measure({}, {}, {}).changed.complete, true);
});
test('COV-02T 顶层新增条件纳入变更分支', () => {
  const text = 'export const flag=globalThis.enabled?1:0;';
  const result = measure({ '/p/a.mjs': text }, {}, { '/p/a.mjs': mapping(text, [1, 0]) });
  assert.equal(result.changed.total, 2);
  assert.equal(result.changed.complete, false);
});
test('COV-09 缺失源码、损坏或错绑映射明确拒绝', () => {
  assert.throws(() => measure({ '/p/a.mjs': 'export function {' }, {}, {}), /源码|Unexpected/);
  const map = mapping(); map.path = '/p/else.mjs';
  assert.throws(() => measure({ '/p/a.mjs': source }, {}, { '/p/a.mjs': map }), /映射/);
  const broken = mapping(); broken.b = {};
  assert.throws(() => measure({ '/p/a.mjs': source }, {}, { '/p/a.mjs': broken }), /分支/);
});
test('COV-08 独立 VM 与子进程的 Istanbul 探针结果合并、不漏未加载文件', () => {
  const text = 'export const value=()=>1;';
  const raw = { '/p/a.mjs': mapping(text) };
  const map = mergeInstrumentedCoverage([raw, raw], { '/p/a.mjs': text, '/p/b.mjs': source });
  assert.ok(map['/p/a.mjs']);
  assert.ok(map['/p/b.mjs']);
  assert.equal(measure({ '/p/a.mjs': text, '/p/b.mjs': source }, {}, map).all.complete, false);
  assert.deepEqual(mergeInstrumentedCoverage([], {}), {});
  assert.throws(() => mergeInstrumentedCoverage([{ '/p/else.mjs': mapping() }], {}), /范围/);
  const drifted = mapping(); drifted.branchMap = {};
  assert.throws(() => mergeInstrumentedCoverage([{ '/p/a.mjs': drifted }], { '/p/a.mjs': source }), /映射/);
});
