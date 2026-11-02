#!/usr/bin/env node
// REQ-20261031-003 blackbox收编守卫：隐藏模块顶层用例退役台账 + 防回潮 + 隐藏态承接核验。
// 用法：node scripts/tests/blackbox-retire-req-20261031-003.test.mjs
// 覆盖（README 验收标准 / test-cases.md）：
//   · G1 台账完整性：38 条（35 隐藏模块顶层 + 3 官网 lib 建议）、name 唯一、模块分组计数
//     与 README 一致（marketing 16=13+3、discussion 13、release 8、file-board 1）、
//     kind/单号/gist 格式合法、site-lib 恰为 site-lang/site-materials/webapp-profile；
//   · G2 退役核验：38 文件在 scripts/tests/ 全部不存在（防回潮）；
//   · G3 隐藏态承接核验：SC-PROJECT-05/08 在 blackbox/project/project.test.mjs 真实存在；
//   · G4 存量解耦核验：action-completion 不再读取已退役 file-board.test.mjs，
//     files-cache-legacy.mjs 承接路径仍在（原 9 条业务断言承接不受影响）；
//   · EV 覆盖率套件内自证：子进程经 selfverify-hook 插桩辅助模块，断言全部函数执行、
//     分支覆盖 100%、执行源码与磁盘 SHA-256 一致；父进程断言插桩不泄漏（REQ-20261021-011 口径）。

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

const CHILD = process.env.ATB_RETIRE_GUARD_CHILD === '1';
const helperUrl = new URL('./lib/retire-guard-req-20261031-003.mjs', import.meta.url);
const helperPath = fileURLToPath(helperUrl);

// EV 自证装配（仅子进程）：先登记插桩目标与钩子，再动态导入辅助模块——
// 模块注册表钩子只对 register 之后加载的模块生效，辅助模块不得被静态导入。
if (CHILD) {
  process.env.ATB_SELFVERIFY_TARGET = helperPath;
  const { register } = await import('node:module');
  register(new URL('./lib/selfverify-hook.mjs', import.meta.url));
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

test('G1 台账完整性：38 条、name 唯一、模块分组计数与 README 一致、格式合法', () => {
  assert.equal(manifest.requirement, 'REQ-20261031-003');
  assert.equal(manifest.files.length, 38, '退役台账必须恰好 38 条（35 模块顶层 + 3 官网 lib 建议）');
  assert.equal(new Set(names).size, 38, '退役文件名不得重复');
  for (const file of manifest.files) {
    assert.match(file.name, /^[a-z0-9][a-z0-9-]*$/, `${file.name} 文件名格式`);
    assert.ok(['marketing', 'discussion', 'release', 'file-board'].includes(file.module), `${file.name} 模块归属`);
    assert.ok(['module', 'site-lib'].includes(file.kind), `${file.name} kind 取值`);
    assert.ok(file.gist && file.gist.length > 0, `${file.name} 业务要点必填`);
    assert.ok(file.item === '' || /^(REQ|BUG)-\d{8}-\d{3}$/.test(file.item), `${file.name} 单号格式`);
  }
  assert.deepEqual(guard.countByModule(manifest.files),
    { marketing: 16, discussion: 13, release: 8, 'file-board': 1 },
    '模块分组计数须与 README 一致（marketing 16=13 模块顶层+3 官网 lib）');
  assert.deepEqual(guard.siteLibNames(manifest.files), ['site-lang', 'site-materials', 'webapp-profile'],
    '官网 lib 建议随组退役项恰为 site-lang/site-materials/webapp-profile');
  assert.equal(manifest.files.filter((file) => file.kind === 'module').length, 35, '隐藏模块顶层测试必须恰好 35 条');
});

test('G2 退役核验：38 个顶层测试文件全部不存在（防回潮）', () => {
  assert.deepEqual(guard.retiredStillPresent(guard.testsRoot, names), [],
    `仍存在的退役文件：${guard.retiredStillPresent(guard.testsRoot, names).join('、')}`);
});

test('G3 隐藏态承接核验：SC-PROJECT-05/08 在 blackbox 真实存在', () => {
  assert.equal(guard.scenarioPresent(guard.blackboxRoot, path.join('project', 'project.test.mjs'), 'SC-PROJECT-05'),
    true, 'SC-PROJECT-05（隐藏模块旧深链回落）缺失');
  assert.equal(guard.scenarioPresent(guard.blackboxRoot, path.join('project', 'project.test.mjs'), 'SC-PROJECT-08'),
    true, 'SC-PROJECT-08 缺失');
});

test('G4 存量解耦核验：action-completion 不再读取已退役 file-board.test.mjs', () => {
  const completion = readFileSync(new URL('./action-completion-req-20261007-001.test.mjs', import.meta.url), 'utf8');
  assert.equal(completion.includes("'./file-board.test.mjs'"), false, '不得再读取已退役的 file-board.test.mjs');
  assert.equal(existsSync(new URL('./web-actions/contract-hidden-files-cache-legacy.mjs', import.meta.url)), true,
    '原 9 条业务断言承接文件 files-cache-legacy.mjs 应仍在');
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
