import 'litenvi-node/network-guard.cjs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

// 直接运行与 npm test 均启动带 VM 支持的独立测试进程，不改聚合入口。
if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { encoding: 'utf8', timeout: 30000 });
  process.stdout.write(child.stdout || '');
  process.stderr.write(child.stderr || '');
  process.exit(child.status ?? 1);
}

import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

// 场景：生产结果合同识别全部有效红灯、回归与开发全量结果。
// 输入：独立模拟服务环境、方法/用例清单及执行器观察到的终结事件。
// 预期：空清单、漏执行、跳过、环境错误、提前通过及非零全量退出均不能完成。
// 单号：REQ-20261007-001；这里只验证合同，不把手工事件冒充已生成系统证据。
const environment = await buildMockEnvironment({
  srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) {
    fs.mkdirSync('/p/agent-team-board/runtime/status', { recursive: true });
    fs.mkdirSync('/p/agent-team-board/data/requirements', { recursive: true });
    fs.mkdirSync('/p/agent-team-board/data/bugs', { recursive: true });
    fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}');
  },
  sideEntries: [{ key: 'results', file: fileURLToPath(new URL('../lib/testing-results.mjs', import.meta.url)) }],
});
const { validateCaseManifest, verifyAnalysisResults, verifyDevelopmentResults } = environment.exports.results;
const plain = value => JSON.parse(JSON.stringify(value));
const method = { id: 'AM-01', file: 'scripts/web/actions/testing.mjs', factory: 'createTestingActions', method: 'loadEvidence', change: 'added' };
const manifest = () => ({ version: 1, methods: [method], cases: [
  { id: 'RED-01', methodId: 'AM-01', file: 'tests/new.test.mjs', name: 'RED-01 加载证据', kind: 'new', scenario: '证据存在', input: '当前项目和条目', expected: '返回项目绑定结果' },
  { id: 'REG-01', methodId: 'AM-01', file: 'tests/new.test.mjs', name: 'REG-01 旧行为', kind: 'regression', scenario: '旧调用', input: '已有记录', expected: '保留兼容' },
] });
const red = () => [
  { id: 'RED-01', file: 'tests/new.test.mjs', name: 'RED-01 加载证据', status: 'fail', executed: true, error: { code: 'ERR_ASSERTION', operator: 'strictEqual', message: '尚未返回证据' } },
  { id: 'REG-01', file: 'tests/new.test.mjs', name: 'REG-01 旧行为', status: 'pass', executed: true },
];
function reject(fn, pattern, label) { assert.throws(fn, pattern, label); }
try {
  assert.equal(environment.http.isListening(), true);
  const validated = validateCaseManifest(manifest());
  assert.deepEqual(plain(validated), manifest(), 'PLAN-01 完整合同原样保留');
  assert.equal(verifyAnalysisResults(validated, red()).phase, 'valid-red', 'RED-01 全部新增有效红且回归通过');
  const green = red().map(value => ({ ...value, status: 'pass', error: undefined }));
  assert.equal(verifyDevelopmentResults(validated, green, { exitCode: 0, total: 2, passed: 2, failed: 0, skipped: 0, unrun: 0 }).phase, 'verified');
  for (const [change, pattern] of [
    [value => { value.cases = []; }, /不能为空/],
    [value => { value.methods = []; }, /方法/],
    [value => { value.version = 2; }, /版本/],
    [value => { value.cases[0].kind = 'unknown'; }, /类型/],
    [value => { value.cases[0].expected = ''; }, /expected/],
    [value => { value.cases[0].file = '../outside.mjs'; }, /路径/],
    [value => { value.cases[0].methodId = 'missing'; }, /方法/],
    [value => { value.cases[1].id = 'RED-01'; }, /重复/],
    [value => { value.methods.push({ ...method }); }, /重复/],
    [value => { value.methods[0] = { ...method, factory: '' }; }, /factory/],
  ]) { const value = manifest(); change(value); reject(() => validateCaseManifest(value), pattern, 'PLAN 合同无效必须拒绝'); }
  reject(() => validateCaseManifest(null), /清单/);
  reject(() => validateCaseManifest({ version: 1, methods: null, cases: [] }), /方法/);
  for (const [change, pattern] of [
    [values => values.pop(), /未执行|缺失/],
    [values => values.push({ ...values[0] }), /重复/],
    [values => { values[0].status = 'pass'; }, /提前通过/],
    [values => { values[0].status = 'skip'; }, /未执行|跳过/],
    [values => { values[0].executed = false; }, /未执行/],
    [values => { values[0].error.code = 'ERR_MODULE_NOT_FOUND'; }, /环境/],
    [values => { values[0].error.operator = 'fail'; }, /人为/],
    [values => { values[0].error = undefined; }, /环境/],
    [values => { values[1].status = 'fail'; }, /回归/],
    [values => { values[0].file = 'tests/another.test.mjs'; }, /绑定/],
    [values => { values[0].name = '别的用例'; }, /绑定/],
    [values => values.push({ ...values[0], id: 'unknown' }), /未登记/],
  ]) { const values = red(); change(values); reject(() => verifyAnalysisResults(manifest(), values), pattern, 'RED 无效结果不能冻结'); }
  reject(() => verifyAnalysisResults(manifest(), null), /结果/);
  const regression = manifest(); regression.cases = [regression.cases[1]];
  assert.equal(verifyAnalysisResults(regression, [red()[1]]).phase, 'regression', 'RED-07 纯重构不强造红');
  reject(() => verifyDevelopmentResults(manifest(), red(), { exitCode: 0 }), /用例/);
  for (const summary of [null, {}, { exitCode: 1 }, { exitCode: 0, total: 3, passed: 2, failed: 1, skipped: 0, unrun: 0 },
    { exitCode: 0, total: 2, passed: 2, failed: 0, skipped: 1, unrun: 0 }, { exitCode: 0, total: 0, passed: 0, failed: 0, skipped: 0, unrun: 0 },
    { exitCode: 0, total: 2, passed: 1, failed: 0, skipped: 0, unrun: 0 }, { exitCode: 0, total: 2, passed: 2, failed: 0, skipped: 0, unrun: 1 }]) {
    reject(() => verifyDevelopmentResults(manifest(), green, summary), /全量/);
  }
  console.log('✓ PLAN-01、RED-01～05、RED-07、CASE-03～04：生产结果合同拒绝无效完成');
} finally { await environment.dispose(); }
