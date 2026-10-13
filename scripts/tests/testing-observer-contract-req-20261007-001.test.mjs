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

// 场景：官方 Node 测试执行器事件采集合同——逐例结果、摘要交叉校验与日志通道。
// 输入：独立模拟服务器内加载生产采集器与结果合同；官方事件合同的成功、失败、摘要与越界变体。
// 预期：摘要、逐例事件、计数三方一致的观察才可采信；跳过、重复、缺用例、越界、损坏输入全部拒绝。
// 单号：REQ-20261007-001；事件合同输入不冒充正式分析证据。
const world = await buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) { fs.mkdirSync('/p', { recursive: true }); fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}'); },
  sideEntries: ['observer', 'results'].map(name => ({ key: name, file: fileURLToPath(new URL('../lib/testing-' + name + '.mjs', import.meta.url)) })) });
const { observeNodeTests } = world.exports.observer;
const { verifyAnalysisResults, verifyDevelopmentResults } = world.exports.results;
const manifest = { version: 1, methods: [], noActionChanges: '无 Action 方法新增或调整；测试执行器 Core。', cases: [
  { id: 'RED-01', file: 'tests/a.test.mjs', name: 'RED-01 读取', kind: 'new', scenario: '未实现读取', input: '合法编号', expected: '读取结果' },
  { id: 'REG-01', file: 'tests/a.test.mjs', name: 'REG-01 原行为', kind: 'regression', scenario: '原行为', input: '既有数据', expected: '原结果' },
] };
const solo = () => ({ version: 1, methods: [], noActionChanges: '无 Action 方法新增或调整；测试执行器 Core。', cases: [
  { id: 'S-01', file: 'tests/s.test.mjs', name: 'S-01 单例', kind: 'new', scenario: '单例场景', input: '合法输入', expected: '单例结果' },
] });
const event = (type, data) => ({ type, data });
const base = (entry, extra = {}) => ({ file: '/p/' + entry.file, name: entry.name, testId: entry.id, details: { type: 'test' }, ...extra });
const counts = (tests, passed, failed, skipped = 0, todo = 0, cancelled = 0) => ({ tests, passed, failed, skipped, todo, cancelled });
const redStream = () => [
  event('test:start', base(manifest.cases[0])),
  event('test:fail', base(manifest.cases[0], { details: { type: 'test', error: { code: 'ERR_TEST_FAILURE', failureType: 'testCodeFailure', cause: { code: 'ERR_ASSERTION', operator: 'strictEqual', message: '缺少业务值' } } } })),
  event('test:start', base(manifest.cases[1])), event('test:pass', base(manifest.cases[1])),
  event('test:summary', { success: false, counts: counts(2, 1, 1) }),
];
const greenStream = () => [
  event('test:pass', base(manifest.cases[0])), event('test:pass', base(manifest.cases[1])),
  event('test:stdout', { file: '/p/tests/a.test.mjs', message: 'OUT-TEXT\n' }),
  event('test:stderr', { file: '/p/tests/a.test.mjs', message: 'ERR-TEXT\n' }),
  event('test:summary', { success: true, counts: counts(2, 2, 0) }),
];
const observe = (events, options = {}) => observeNodeTests(events, { projectRoot: '/p', manifest, ...options });
const observeSolo = events => observeNodeTests(events, { projectRoot: '/p', manifest: solo() });
const reject = (fn, pattern, label) => assert.throws(fn, pattern, label);
const plain = value => JSON.parse(JSON.stringify(value));
try {
  assert.equal(world.http.isListening(), true);
  // OBS-02 全绿流、日志通道与结果合同衔接。
  const green = observe(greenStream());
  assert.ok(green.full, 'OBS-02 全绿流必须产出摘要');
  assert.equal(green.full.exitCode, 0);
  assert.equal(green.results.length, 2);
  assert.equal('error' in green.results[0], false, '通过用例不得携带失败错误');
  assert.deepEqual(plain(green.logs), [{ type: 'test:stdout', message: 'OUT-TEXT\n' }, { type: 'test:stderr', message: 'ERR-TEXT\n' }]);
  assert.equal(verifyDevelopmentResults(manifest, green.results, green.full).phase, 'verified', '采集结果必须能进入开发全量合同');
  const red = observe(redStream());
  assert.equal(verifyAnalysisResults(manifest, red.results).phase, 'valid-red', '采集结果必须能进入分析红灯合同');
  // OBS-02b 官方流先按文件发摘要再发总摘要，保留最后一份总口径。
  const multiSummary = redStream();
  multiSummary.splice(4, 0, event('test:summary', { success: false, counts: counts(1, 0, 1), file: '/p/tests/a.test.mjs' }));
  assert.equal(observe(multiSummary).full.total, 2);
  // OBS-08 官方结构事件不参与用例相关：suite 与过程事件忽略。
  const withSuite = greenStream();
  withSuite.splice(2, 0, event('test:pass', { file: '/p/tests/a.test.mjs', name: '描述套件', details: { type: 'suite' } }),
    event('test:plan', { file: '/p/tests/a.test.mjs', tests: 2 }),
    event('test:complete', base(manifest.cases[0])),
    event('test:enqueue', { file: '/p/tests/a.test.mjs', name: manifest.cases[0].name }),
    event('test:dequeue', { file: '/p/tests/a.test.mjs' }));
  assert.equal(observe(withSuite).results.length, 2, 'suite 与过程事件不得计入或干扰用例结果');
  // OBS-03 缺摘要与缺用例。
  reject(() => observe(redStream().slice(0, 4)), /摘要/, 'OBS-03 缺摘要必须拒绝');
  reject(() => observe(redStream().slice(0, 3)), /未执行|缺失/, 'OBS-03 缺用例必须拒绝');
  // OBS-04 伪造摘要计数不可采信：摘要、逐例事件、计数三方一致才通过。
  for (const [patch, pattern] of [
    [value => { value.tests = 3; }, /不一致/],
    [value => { value.failed = 0; }, /不一致/],
    [value => { value.passed = 0; }, /不自洽|不一致/],
    [value => { value.skipped = 1; }, /跳过/],
    [value => { value.todo = 1; }, /未执行/],
    [value => { value.cancelled = 1; }, /未执行/],
  ]) { const stream = redStream(); patch(stream[4].data.counts); reject(() => observe(stream), pattern, 'OBS-04 伪造摘要计数必须拒绝'); }
  // OBS-05 重复执行同一用例。
  const dup = redStream(); dup.splice(4, 0, event('test:pass', base(manifest.cases[0])));
  reject(() => observe(dup), /重复/, 'OBS-05 重复执行必须拒绝');
  // OBS-06 越界与未登记事件。
  reject(() => observe(redStream().concat(event('test:pass', { file: '/other/tests/a.test.mjs', name: 'RED-01 读取', details: { type: 'test' } }))), /越出项目/, 'OBS-06 项目外文件必须拒绝');
  reject(() => observe(redStream().concat(event('test:pass', { file: '/p/tests/a.test.mjs', name: '未登记用例', details: { type: 'test' } }))), /未登记/, 'OBS-06 未登记用例必须拒绝');
  // OBS-07 非官方事件类型与损坏输入。
  reject(() => observe(redStream().concat(event('mocha:pass', {}))), /未知/, 'OBS-07 非官方事件类型必须拒绝');
  for (const bad of [null, 42, {}, { type: 7 }]) reject(() => observe(redStream().concat(bad)), /损坏/, 'OBS-07 损坏事件必须拒绝');
  reject(() => observe(null), /数组/, 'OBS-07 事件流必须是数组');
  reject(() => observe('stream'), /数组/, 'OBS-07 事件流必须是数组');
  // OBS-09 项目根与清单入口校验。
  reject(() => observe(redStream(), { projectRoot: 'p' }), /项目根/, 'OBS-09 相对项目根必须拒绝');
  reject(() => observe(redStream(), { projectRoot: null }), /项目根/, 'OBS-09 非字符串项目根必须拒绝');
  reject(() => observe(redStream(), { projectRoot: '/p/' }), /项目根/, 'OBS-09 尾斜杠项目根必须拒绝');
  reject(() => observe(redStream(), { manifest: { ...manifest, cases: [] } }), /清单/, 'OBS-09 空清单必须拒绝');
  // 单例清单：失败详情、无 cause 包装与身份/摘要/日志损坏。
  const soloBase = extra => base(solo().cases[0], extra);
  const soloSummary = success => event('test:summary', { success, counts: success ? counts(1, 1, 0) : counts(1, 0, 1) });
  reject(() => observeSolo([event('test:fail', soloBase()), soloSummary(false)]), /错误详情/, '失败事件缺少错误详情必须拒绝');
  const noCause = observeSolo([event('test:fail', soloBase({ details: { type: 'test', error: { code: 'ERR_TEST_PANAMA', message: '无 cause 包装' } } })), soloSummary(false)]);
  assert.equal(noCause.results[0].error.code, 'ERR_TEST_PANAMA', '无 cause 包装时保持原始错误码');
  const badCause = observeSolo([event('test:fail', soloBase({ details: { type: 'test', error: { code: 'ERR_TEST_PANAMA', message: 'cause 非对象', cause: 'boom' } } })), soloSummary(false)]);
  assert.equal(badCause.results[0].error.code, 'ERR_TEST_PANAMA', 'cause 非对象时回落包装层错误码');
  reject(() => observeSolo([event('test:pass', soloBase({ details: { type: 'skip' } })), soloSummary(true)]), /未执行或跳过/, '非 test 详情类型必须拒绝');
  reject(() => observeSolo([event('test:pass', { file: '/p/tests/s.test.mjs', name: 'S-01 单例' }), soloSummary(true)]), /详情/, '缺少详情必须拒绝');
  reject(() => observeSolo([event('test:pass', { name: 'S-01 单例', details: { type: 'test' } }), soloSummary(true)]), /身份/, '缺少文件身份必须拒绝');
  reject(() => observeSolo([event('test:pass', { file: '/p/tests/s.test.mjs', name: '', details: { type: 'test' } }), soloSummary(true)]), /身份/, '空名称必须拒绝');
  reject(() => observeSolo([event('test:pass', null), soloSummary(true)]), /身份/, '缺少事件数据必须拒绝');
  for (const [summary, pattern] of [
    [event('test:summary', null), /摘要/],
    [event('test:summary', { success: 'yes', counts: counts(1, 1, 0) }), /摘要/],
    [event('test:summary', { success: true }), /摘要/],
    [event('test:summary', { success: true, counts: 'x' }), /摘要/],
    [event('test:summary', { success: true, counts: { ...counts(1, 1, 0), tests: 1.5 } }), /计数/],
    [event('test:summary', { success: true, counts: { ...counts(1, 1, 0), passed: -1 } }), /计数/],
  ]) reject(() => observeSolo([event('test:pass', soloBase()), summary]), pattern, '损坏摘要必须拒绝');
  reject(() => observeSolo([event('test:pass', soloBase()), event('test:stdout', null), soloSummary(true)]), /日志/, '损坏日志事件必须拒绝');
  reject(() => observeSolo([event('test:pass', soloBase()), event('test:stderr', { file: '/p/tests/s.test.mjs', message: 7 }), soloSummary(true)]), /日志/, '非文本日志消息必须拒绝');
  console.log('✓ OBS-02～09：官方事件采集合同——逐例关联、摘要交叉校验与日志通道');
} finally { await world.dispose(); }
