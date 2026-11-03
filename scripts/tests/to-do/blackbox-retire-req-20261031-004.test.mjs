#!/usr/bin/env node
// REQ-20261031-004 blackbox收编守卫：部分覆盖顶层用例退役台账 + 防回潮 + 承接与回填核验。
// 用法：node scripts/tests/to-do/blackbox-retire-req-20261031-004.test.mjs
// 覆盖（README 验收标准 / test-cases.md 映射表）：
//   · G1 台账完整性：123 条、name 唯一、单号/模块格式合法、模块分组计数与 README 一致
//     （build 49、requirements 34、tasks 16、confirms 7、dispatch 1、setting 13、project 2、
//     commands 1）、特例 build-snapshot-bug-20261026-003 注明直接归组且 scenarios 为空；
//   · G2 退役核验：123 文件在 scripts/tests/ 全部不存在（防回潮）；
//   · G3 承接核验：台账全部 SC 目标在 blackbox 真实存在；build-snapshot 已原样迁入
//     blackbox/build/build-snapshot.test.mjs；
//   · G4 回填核验：每个 单号+来源 注解出现在对应 SC 用例「场景」注释（「已覆盖」同口径）；
//   · G5 一致性核验：blackbox 全部 test() 用例紧邻注释含「场景」与「单号」；
//   · U 组 辅助模块单元矩阵（合成夹具：注释块/空行/代码截断/15 行窗口、目录递归/非测试
//     文件跳过、回填缺口三路、注释一致性三路、退役存在/不存在、计数首遇/复遇、特例落位）；
//   · EV 组 覆盖率套件内自证：子进程经 selfverify-hook 插桩辅助模块，断言全部函数执行、
//     分支覆盖 100%、执行源码与磁盘 SHA-256 一致；父进程断言插桩不泄漏（REQ-20261021-011）。

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const CHILD = process.env.ATB_RETIRE_GUARD_CHILD === '1';
const helperUrl = new URL('../lib/retire-guard-req-20261031-004.mjs', import.meta.url);
const helperPath = fileURLToPath(helperUrl);

// EV 自证装配（仅子进程）：先登记插桩目标与钩子，再动态导入辅助模块——
// 模块注册表钩子只对 register 之后加载的模块生效，辅助模块不得被静态导入。
if (CHILD) {
  process.env.ATB_SELFVERIFY_TARGET = helperPath;
  const { register } = await import('node:module');
  register(new URL('../lib/selfverify-hook.mjs', import.meta.url));
}
const guard = await import(helperUrl.href);
const manifest = guard.loadManifest(guard.manifestPath);
const names = manifest.files.map((file) => file.name);

if (!CHILD) {
  // 覆盖率自证子进程：同文件重入（ATB_RETIRE_GUARD_CHILD），辅助模块经钩子插桩。
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
    env: { ...process.env, ATB_RETIRE_GUARD_CHILD: '1', ATB_SELFVERIFY_TARGET: helperPath },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 120_000,
  });
  process.stdout.write(child.stdout);
  process.stderr.write(child.stderr);
  assert.ifError(child.error, '退役守卫自证子进程应正常结束');
  assert.equal(child.status, 0, `退役守卫自证子进程应 exit 0，实得 ${child.status}`);
}

test('G1 台账完整性：123 条、name 唯一、单号与模块格式合法、分组计数与 README 一致', () => {
  assert.equal(manifest.requirement, 'REQ-20261031-004');
  assert.equal(manifest.files.length, 123, '退役台账必须恰好 123 条（部分覆盖缺口归并）');
  assert.equal(new Set(names).size, 123, '退役文件名不得重复');
  for (const file of manifest.files) {
    assert.match(file.name, /^[a-z0-9][a-z0-9-]*$/, `${file.name} 文件名格式`);
    assert.match(file.item, /^(REQ|BUG)-\d{8}-\d{3}$/, `${file.name} 单号格式`);
    assert.ok(['build', 'requirements', 'tasks', 'confirms', 'dispatch', 'setting', 'project', 'commands'].includes(file.module), `${file.name} 模块归属`);
    assert.ok(Array.isArray(file.scenarios), `${file.name} scenarios 必须为数组`);
    assert.ok(file.gist && file.gist.length > 0, `${file.name} 业务要点必填`);
    for (const sc of file.scenarios) assert.match(sc, /^SC-[A-Z]+(?:-[A-Z]+)*-\d+[a-z]?$/, `${file.name} SC 编号格式：${sc}`);
  }
  assert.deepEqual(guard.countByModule(manifest.files),
    { build: 49, requirements: 34, tasks: 16, confirms: 7, dispatch: 1, setting: 13, project: 2, commands: 1 },
    '模块分组计数须与 README 一致');
  const snapshot = manifest.files.find((file) => file.name === 'build-snapshot-bug-20261026-003');
  assert.ok(snapshot, '台账必须含特例 build-snapshot-bug-20261026-003');
  assert.deepEqual(snapshot.scenarios, [], '已是黑盒形态直接归组的特例 scenarios 必须为空');
  assert.match(/已是黑盒形态/.test(manifest.note) ? manifest.note : '', /已是黑盒形态/, '台账 note 须注明特例直接归组口径');
});

test('G2 退役核验：123 个顶层测试文件全部不存在（防回潮）', () => {
  assert.deepEqual(guard.retiredStillPresent(guard.testsRoot, names), [],
    `仍存在的退役文件：${guard.retiredStillPresent(guard.testsRoot, names).join('、')}`);
});

test('G3 承接核验：台账全部 SC 目标在 blackbox 真实存在，build-snapshot 已原样迁入', () => {
  const cases = guard.blackboxCases(guard.blackboxRoot);
  const ids = new Set(cases.map((c) => c.id));
  const missing = manifest.files
    .flatMap((file) => file.scenarios.filter((sc) => !ids.has(sc)).map((sc) => `${file.name} → ${sc}`));
  assert.deepEqual(missing, [], `台账 SC 目标在 blackbox 不存在：${missing.join('、')}`);
  assert.equal(guard.blackboxFilePresent(guard.blackboxRoot, path.join('build', 'build-snapshot.test.mjs')), true,
    '特例 build-snapshot-bug-20261026-003 应已原样迁入 blackbox/build/build-snapshot.test.mjs');
});

test('G4 回填核验：单号与来源注释已回填到对应 SC 用例场景注释', () => {
  const cases = guard.blackboxCases(guard.blackboxRoot);
  const gaps = guard.annotationGaps(cases, manifest.files);
  assert.deepEqual(gaps, [], `回填缺口 ${gaps.length} 处：${gaps.slice(0, 8).map((g) => `${g.file}→${g.sc}（${g.reason}）`).join('、')}`);
});

test('G5 一致性核验：blackbox 全部用例紧邻注释含「场景」与「单号」', () => {
  const cases = guard.blackboxCases(guard.blackboxRoot);
  assert.ok(cases.length > 150, `blackbox 用例数异常：${cases.length}`);
  assert.deepEqual(guard.commentIssues(cases), [], '存在缺「场景：/单号」注释的用例');
});

test('U1 辅助模块单元矩阵（合成夹具双路）', () => {
  // annotationFor：约定格式
  assert.equal(guard.annotationFor({ item: 'REQ-20990101-001', name: 'a' }), '单号 REQ-20990101-001（来源 a.test.mjs）');
  // precedingComment：注释块整体收集、空行跳过不收集、紧贴代码即截断、15 行窗口边界
  const lines = ['});', '', '/** 场景：a。 */', 'test(\'SC-X-1 x\', async () => {'];
  assert.equal(guard.precedingComment(lines, 3), '/** 场景：a。 */');
  assert.equal(guard.precedingComment(['const a = 1;', 'test(\'SC-X-1 x\')'], 1), '');
  const wide = Array.from({ length: 20 }, (_, i) => `// 注 ${i}`);
  wide.push('test(\'SC-X-2 y\', async () => {});');
  assert.equal(guard.precedingComment(wide, wide.length - 1).includes('// 注 4'), false, '回看窗口不超过 15 行');
  assert.equal(guard.precedingComment(wide, wide.length - 1).includes('// 注 5'), true, '窗口内注释应被收集');
  // blackboxCases：递归目录、test 行收集与非 test 行/非测试文件跳过
  const sandbox = mkdtempSync(path.join(tmpdir(), 'atb-partial-guard-'));
  mkdirSync(path.join(sandbox, 'sub'));
  writeFileSync(path.join(sandbox, 'one.test.mjs'), '/** 场景：x。单号 REQ-1。 */\ntest(\'SC-UNIT-01 用例\', () => {});\nconst after = 1;\n');
  writeFileSync(path.join(sandbox, 'sub', 'two.test.mjs'), 'test(\'SC-UNIT-02 嵌套\', () => {});\n');
  writeFileSync(path.join(sandbox, 'helper.mjs'), 'export const x = 1;\n');
  const unit = guard.blackboxCases(sandbox);
  assert.deepEqual(unit.map((c) => c.id).sort(), ['SC-UNIT-01', 'SC-UNIT-02']);
  assert.equal(unit[0].comment.includes('场景：x'), true, '用例注释应解析到场景行');
  // annotationGaps：注释齐备（命中）/缺回填/用例不存在 三路
  const files = [
    { name: 'a', item: 'REQ-1', scenarios: ['SC-UNIT-01'] },
    { name: 'b', item: 'BUG-2', scenarios: ['SC-UNIT-01'] },
    { name: 'c', item: 'REQ-3', scenarios: ['SC-UNIT-09'] },
    { name: 'd', item: 'REQ-4', scenarios: [] },
  ];
  const cs = [{ rel: 'one.test.mjs', id: 'SC-UNIT-01', comment: 'x 单号 REQ-1（来源 a.test.mjs）y' }];
  assert.deepEqual(guard.annotationGaps(cs, files), [
    { file: 'b', sc: 'SC-UNIT-01', reason: '注释缺少回填' },
    { file: 'c', sc: 'SC-UNIT-09', reason: 'SC 用例不存在' },
  ]);
  // commentIssues：缺场景 / 有场景缺单号 / 齐备 三路
  assert.deepEqual(guard.commentIssues([{ rel: 'r', id: 'A', comment: '无' }]), ['r A']);
  assert.deepEqual(guard.commentIssues([{ rel: 'r', id: 'A', comment: '场景：x' }]), ['r A']);
  assert.deepEqual(guard.commentIssues([{ rel: 'r', id: 'A', comment: '场景：x 单号' }]), []);
  // retiredStillPresent：存在/不存在 两路
  writeFileSync(path.join(sandbox, 'kept.test.mjs'), 'test(\'x\', () => {});\n');
  assert.deepEqual(guard.retiredStillPresent(sandbox, ['kept', 'gone']), ['kept']);
  // countByModule：首遇/复遇 两路
  assert.deepEqual(guard.countByModule([{ module: 'build' }, { module: 'build' }, { module: 'tasks' }]), { build: 2, tasks: 1 });
  // blackboxFilePresent：存在/不存在 两路
  assert.equal(guard.blackboxFilePresent(sandbox, 'kept.test.mjs'), true);
  assert.equal(guard.blackboxFilePresent(sandbox, 'missing.test.mjs'), false);
});

test('EV1 覆盖率自证：辅助模块全函数执行、分支 100%、SHA-256 一致（插桩仅限子进程）', () => {
  const coverage = globalThis.ATB_SELF_COVERAGE?.[helperPath];
  if (!CHILD) {
    assert.equal(coverage, undefined, '父进程不得装载插桩副本（钩子仅在子进程登记）');
    return;
  }
  assert.ok(coverage, '子进程必须取得辅助模块的插桩探针');
  const sha = createHash('sha256').update(readFileSync(helperPath)).digest('hex');
  assert.equal(globalThis.ATB_SELF_COVERAGE_SHA?.[helperPath], sha, '插桩执行源码必须与当前磁盘文件 SHA-256 一致');
  const unexecuted = Object.entries(coverage.f).filter(([, hits]) => hits === 0).map(([id]) => coverage.fnMap[id].name);
  assert.deepEqual(unexecuted, [], '辅助模块全部函数均须经套件操作执行');
  const missed = Object.entries(coverage.b).flatMap(([id, hits]) => hits.flatMap((hit, index) => hit ? [] : [{ line: coverage.branchMap[id].loc.start.line, index }]));
  assert.deepEqual(missed, [], `辅助模块分支未覆盖 100%：L${missed.map((m) => m.line).join('、L')}`);
});
