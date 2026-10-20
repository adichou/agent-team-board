import 'litenvi-node/network-guard.cjs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { encoding: 'utf8', timeout: 30000 });
  process.stdout.write(child.stdout || ''); process.stderr.write(child.stderr || '');
  process.exit(child.status ?? 1);
}

// 场景：实际执行器事件按稳定用例身份关联，日志不能伪造绿色结果。
// 输入：独立模拟服务器，官方 Node 24 事件合同、有效断言失败及全量摘要。
// 预期：提取真正的断言原因；缺摘要、重复/缺用例、跳过和越界事件拒绝。
// 单号：REQ-20261007-001；事件合同输入不冒充正式分析证据。
const world = await buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) { fs.mkdirSync('/p', { recursive: true }); fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}'); },
  sideEntries: [{ key: 'observer', file: fileURLToPath(new URL('../lib/testing-observer.mjs', import.meta.url)) }] });
const manifest = { version: 1, methods: [], noActionChanges: '无 Action 方法新增或调整；测试执行器 Core。', cases: [
  { id: 'RED-01', file: 'tests/a.test.mjs', name: 'RED-01 读取', kind: 'new', scenario: '未实现读取', input: '合法编号', expected: '读取结果' },
  { id: 'REG-01', file: 'tests/a.test.mjs', name: 'REG-01 原行为', kind: 'regression', scenario: '原行为', input: '既有数据', expected: '原结果' },
] };
const event = (type, data) => ({ type, data });
const base = (entry, extra = {}) => ({ file: '/p/' + entry.file, name: entry.name, testId: entry.id, details: { type: 'test' }, ...extra });
const stream = () => [
  event('test:start', base(manifest.cases[0])),
  event('test:fail', base(manifest.cases[0], { details: { type: 'test', error: { code: 'ERR_TEST_FAILURE', failureType: 'testCodeFailure', cause: { code: 'ERR_ASSERTION', operator: 'strictEqual', message: '缺少业务值' } } } })),
  event('test:start', base(manifest.cases[1])), event('test:pass', base(manifest.cases[1])),
  event('test:summary', { success: false, counts: { tests: 2, passed: 1, failed: 1, skipped: 0, todo: 0, cancelled: 0 } }),
];
const plain = value => JSON.parse(JSON.stringify(value));
try {
  assert.equal(world.http.isListening(), true);
  const observe = events => world.exports.observer.observeNodeTests(events, { projectRoot: '/p', manifest });
  const actual = observe(stream());
  assert.equal(actual.results.length, 2, 'CASE-04 必须采集全部实际用例');
  assert.equal(actual.results[0].error.code, 'ERR_ASSERTION', 'RED-01 解开官方错误包装');
  assert.equal(actual.results[0].error.operator, 'strictEqual');
  assert.equal(actual.results[0].executed, true);
  assert.deepEqual(plain(actual.full), { exitCode: 1, total: 2, passed: 1, failed: 1, skipped: 0, unrun: 0 });
  console.log('✓ OBS-01：官方逐例事件与断言失败原因关联');
} finally { await world.dispose(); }
