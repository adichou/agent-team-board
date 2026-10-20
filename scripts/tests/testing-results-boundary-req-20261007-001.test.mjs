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

// 场景：非界面项目明确无 Action 变更，路径与元数据不能越过合同。
// 输入：独立内存服务器中的完整生产结果模块，纯回归及非法方法类型。
// 预期：无 Action 时保留说明，不虚构 View；非法关联与重复名称明确拒绝。
// 单号：REQ-20261007-001。
const environment = await buildMockEnvironment({
  srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) { fs.mkdirSync('/p', { recursive: true }); fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}'); },
  sideEntries: [{ key: 'results', file: fileURLToPath(new URL('../lib/testing-results.mjs', import.meta.url)) }],
});
const { validateCaseManifest, verifyAnalysisResults } = environment.exports.results;
const manifest = () => ({ version: 1, methods: [], noActionChanges: '无 Action 方法新增或调整；纯 CLI，复用既有应用服务。', cases: [
  { id: 'CLI-01', methodId: null, file: 'tests/cli.test.mjs', name: 'CLI-01 旧行为', kind: 'regression', scenario: '旧命令', input: '原参数', expected: '原输出' },
] });
try {
  assert.equal(environment.http.isListening(), true);
  const valid = validateCaseManifest(manifest());
  assert.equal(verifyAnalysisResults(valid, [{ ...valid.cases[0], executed: true, status: 'pass' }]).phase, 'regression');
  const invalidLink = manifest(); invalidLink.cases[0].methodId = 'AM-01';
  assert.throws(() => validateCaseManifest(invalidLink), /方法/);
  const invalidType = manifest(); invalidType.methods = [{ id: 'AM-01', file: 'src/action.mjs', factory: 'create', method: 'read', change: 'unknown' }];
  assert.throws(() => validateCaseManifest(invalidType), /变更类型/);
  const duplicate = manifest(); duplicate.cases.push({ ...duplicate.cases[0], id: 'CLI-02' });
  assert.throws(() => validateCaseManifest(duplicate), /名称.*重复/);
  for (const file of ['/outside.test.mjs', './relative.test.mjs', 'tests/../outside.test.mjs', 'C:\\outside.test.mjs', 'tests/\0bad.test.mjs']) {
    const invalid = manifest(); invalid.cases[0].file = file;
    assert.throws(() => validateCaseManifest(invalid), /路径/);
  }
  for (const empty of [false, 3, '', [], null]) assert.throws(() => validateCaseManifest(empty), /清单/);
  console.log('✓ STDD-03、PLAN-03、RED-07：无界面映射、非法方法与路径、纯回归合同');
} finally { await environment.dispose(); }
