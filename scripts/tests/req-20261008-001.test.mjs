#!/usr/bin/env node
// REQ-20261008-001 插件自身源码写入门禁支持非 dev/main 分支豁免 —— 子进程实测 state-guard
// 用法：node scripts/tests/req-20261008-001.test.mjs
// 每个场景在临时目录构造真实 Git 仓库承载守卫副本（守卫以自身位置解析插件根），
// 按 B01–B20 分支矩阵断言 file / bash 两模式退出码：
//   dev/main（有锁放行 / 无锁拒绝）、其他明确分支（无锁豁免）、非 Git / detached HEAD /
//   HEAD 损坏与缺失（fail-closed 不豁免）；分支取自写目标实际所属工作区（含独立 worktree、
//   软链接、新建路径与嵌套仓库），不取调用方 cwd 分支。

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const guard = path.join(pluginRoot, 'scripts', 'state-guard.mjs');

// ---------- 临时装置 ----------

const tmpRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-branch-')));
// 无锁无看板 cwd（所有「无锁」场景的调用方位置）
const tmpNoLock = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-nolock-b-'));

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], { cwd, stdio: 'pipe' });
}

// 主插件仓库：dev 起，含全部矩阵分支；守卫副本 + 依赖 + 样本源码一并提交
const repoMain = path.join(tmpRoot, 'plugin-repo');
fs.mkdirSync(path.join(repoMain, 'scripts', 'lib'), { recursive: true });
fs.copyFileSync(guard, path.join(repoMain, 'scripts', 'state-guard.mjs'));
fs.copyFileSync(path.join(pluginRoot, 'scripts', 'lib', 'commit-store.mjs'), path.join(repoMain, 'scripts', 'lib', 'commit-store.mjs'));
fs.copyFileSync(path.join(pluginRoot, 'scripts', 'lib', 'publish-flow.mjs'), path.join(repoMain, 'scripts', 'lib', 'publish-flow.mjs'));
fs.writeFileSync(path.join(repoMain, 'scripts', 'app.mjs'), '// sample\n');
fs.mkdirSync(path.join(repoMain, 'commands'), { recursive: true });
fs.writeFileSync(path.join(repoMain, 'commands', 'dev.md'), '# dev\n');
fs.mkdirSync(path.join(repoMain, 'hooks'), { recursive: true });
fs.writeFileSync(path.join(repoMain, 'hooks', 'hooks.json'), '{}\n');
fs.mkdirSync(path.join(repoMain, '.zcode-plugin'), { recursive: true });
fs.writeFileSync(path.join(repoMain, '.zcode-plugin', 'plugin.json'), '{}\n');
git(repoMain, 'init');
git(repoMain, 'checkout', '-b', 'dev');
git(repoMain, 'add', '-A');
git(repoMain, 'commit', '-m', 'init plugin skeleton');
for (const b of ['main', 'codex/tdd-mock', 'codex/dev-tool', 'main-refactor', 'develop']) git(repoMain, 'branch', b);

// 独立 worktree（wt-feature 分支）：模拟插件被检出在另一工作树
const wt = path.join(tmpRoot, 'plugin-wt');
git(repoMain, 'worktree', 'add', wt, '-b', 'wt-feature');

// 嵌套特性仓库（feat-x）：同一 Bash 命令内出现不同分支写目标时逐一判定（B13）
const nested = path.join(repoMain, 'nested');
fs.mkdirSync(path.join(nested, 'scripts'), { recursive: true });
fs.writeFileSync(path.join(nested, 'scripts', 'app.mjs'), '// nested\n');
git(nested, 'init');
git(nested, 'checkout', '-b', 'feat-x');
git(nested, 'add', '-A');
git(nested, 'commit', '-m', 'nested repo');

// 另一仓库（other-feature）：调用方 cwd 分支不得借给目标工作区（B09）
const otherRepo = path.join(tmpRoot, 'other-repo');
fs.mkdirSync(otherRepo, { recursive: true });
fs.writeFileSync(path.join(otherRepo, 'a.txt'), 'a\n');
git(otherRepo, 'init');
git(otherRepo, 'checkout', '-b', 'other-feature');
git(otherRepo, 'add', '-A');
git(otherRepo, 'commit', '-m', 'other');

// 非 Git 副本（B14 无 .git → fail-closed）
const fakeNG = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-ng-')));
fs.mkdirSync(path.join(fakeNG, 'scripts', 'lib'), { recursive: true });
for (const [src, rel] of [
  [guard, 'scripts/state-guard.mjs'],
  [path.join(pluginRoot, 'scripts', 'lib', 'commit-store.mjs'), 'scripts/lib/commit-store.mjs'],
  [path.join(pluginRoot, 'scripts', 'lib', 'publish-flow.mjs'), 'scripts/lib/publish-flow.mjs'],
]) fs.copyFileSync(src, path.join(fakeNG, rel));
fs.writeFileSync(path.join(fakeNG, 'scripts', 'app.mjs'), '// sample\n');

// 看板项目（有效锁 / 提交门禁场景）
const boardProj = path.join(tmpRoot, 'board-proj');
fs.mkdirSync(path.join(boardProj, 'agent-team-board', 'runtime', '.locks'), { recursive: true });
const lockFile = path.join(boardProj, 'agent-team-board', 'runtime', '.locks', 'REQ-TEST-B03.lock');

function runGuardAt(guardPath, mode, toolInput, cwd) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [guardPath, mode], {
      cwd: cwd || tmpNoLock,
      env: process.env,
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let err = '';
    p.stderr.on('data', (c) => { err += c; });
    p.on('close', (code) => resolve({ code, err }));
    p.stdin.write(JSON.stringify({ tool_name: mode === 'file' ? 'Write' : 'Bash', cwd: cwd || tmpNoLock, tool_input: toolInput }));
    p.stdin.end();
  });
}

const guardAt = (repo) => path.join(repo, 'scripts', 'state-guard.mjs');
const checkout = (repo, ref) => git(repo, 'checkout', ref);
const APP = path.join(repoMain, 'scripts', 'app.mjs');

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

// ---------- B01/B02：dev、main 无锁拒绝（既有矩阵不放松） ----------

t('B01 dev 无锁：Edit 既有插件源码被拒', async () => {
  checkout(repoMain, 'dev');
  const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
  assert.equal(r.code, 2, `期望 2，得到 ${r.code}：${r.err}`);
  assert.match(r.err, /认领|claim|看板/, '提示应含流程指引');
});

t('B02 main 无锁：新建源码/测试文件被拒', async () => {
  checkout(repoMain, 'main');
  const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: path.join(repoMain, 'scripts', 'tests', 'reqirement', 'view-action.test.mjs') }, tmpNoLock);
  assert.equal(r.code, 2, `期望 2，得到 ${r.code}：${r.err}`);
});

// ---------- B03：dev 有有效锁沿用既有放行 ----------

t('B03 dev 有效锁：file 与 bash 改写均放行', async () => {
  checkout(repoMain, 'dev');
  fs.writeFileSync(lockFile, JSON.stringify({ owner: 't', at: new Date().toISOString() }));
  try {
    const w = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, boardProj);
    assert.equal(w.code, 0, `有效锁应放行 Write：${w.err}`);
    const b = await runGuardAt(guardAt(repoMain), 'bash', { command: `echo x > ${path.join(repoMain, 'commands', 'new-b03.md')}` }, boardProj);
    assert.equal(b.code, 0, `有效锁应放行 Bash 改写：${b.err}`);
  } finally {
    fs.rmSync(lockFile, { force: true });
  }
});

// ---------- B04–B06：特性分支无锁豁免（file / 受保护路径族） ----------

t('B04 codex/tdd-mock 无锁：修改既有源码放行', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
  assert.equal(r.code, 0, `特性分支修改既有源码应放行：${r.err}`);
});

t('B05 codex/tdd-mock 无锁：新建 scripts/tests/reqirement 测试放行', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: path.join(repoMain, 'scripts', 'tests', 'reqirement', 'view-action.test.mjs') }, tmpNoLock);
  assert.equal(r.code, 0, `特性分支新建测试应放行：${r.err}`);
});

t('B06 特性分支无锁：commands/skills/hooks/manifest 路径族均放行', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  const guardPath = guardAt(repoMain);
  const fileTargets = [
    path.join(repoMain, 'skills', 'agent-team-board', 'SKILL.md'),
    path.join(repoMain, 'hooks', 'hooks.json'),
    path.join(repoMain, '.zcode-plugin', 'plugin.json'),
  ];
  for (const file_path of fileTargets) {
    const r = await runGuardAt(guardPath, 'file', { file_path }, tmpNoLock);
    assert.equal(r.code, 0, `特性分支受保护路径应放行（${file_path}）：${r.err}`);
  }
  const b = await runGuardAt(guardPath, 'bash', { command: `echo x > ${path.join(repoMain, 'commands', 'new-cmd.md')}` }, tmpNoLock);
  assert.equal(b.code, 0, `特性分支 bash 写 commands/ 应放行：${b.err}`);
});

// ---------- B07/B08：Bash 改写形态按分支区分 ----------

const REWRITE_CMDS = [
  `sed -i '' 's/a/b/' ${APP}`,
  `echo x > ${path.join(repoMain, 'scripts', 'b07.tmp')}`,
  `cp /tmp/atb-b07src ${path.join(repoMain, 'scripts', 'b07b.tmp')}`,
  `mv /tmp/atb-b07src ${path.join(repoMain, 'scripts', 'b07c.tmp')}`,
  `tee ${path.join(repoMain, 'scripts', 'b07d.tmp')} < /dev/null`,
  `printf hi >> ${path.join(repoMain, 'scripts', 'b07e.tmp')}`,
];

t('B07 特性分支无锁：sed/重定向/cp/mv/tee 按实际写目标放行', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  for (const command of REWRITE_CMDS) {
    const r = await runGuardAt(guardAt(repoMain), 'bash', { command }, tmpNoLock);
    assert.equal(r.code, 0, `特性分支改写应放行（${command}）：${r.err}`);
  }
});

t('B08 dev 无锁：相同改写形态仍拒绝', async () => {
  checkout(repoMain, 'dev');
  for (const command of REWRITE_CMDS) {
    const r = await runGuardAt(guardAt(repoMain), 'bash', { command }, tmpNoLock);
    assert.equal(r.code, 2, `dev 分支改写应拒绝（${command}）`);
  }
});

// ---------- B09/B10：分支取自写目标所属工作区，不取调用方 cwd ----------

t('B09 cwd 在另一仓库特性分支，目标工作区 dev：无锁仍拒绝', async () => {
  checkout(repoMain, 'dev');
  const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, otherRepo);
  assert.equal(r.code, 2, `目标工作区分支（dev）应决定判定，不被调用方 cwd 分支借用：${r.err}`);
});

t('B10 cwd 在 dev 主仓，目标独立 worktree 在特性分支：按目标 worktree 放行', async () => {
  checkout(repoMain, 'dev');
  const guardPath = guardAt(wt);
  const w = await runGuardAt(guardPath, 'file', { file_path: path.join(wt, 'scripts', 'app.mjs') }, repoMain);
  assert.equal(w.code, 0, `worktree（wt-feature）写目标应豁免：${w.err}`);
  const b = await runGuardAt(guardPath, 'bash', { command: `echo x > ${path.join(wt, 'scripts', 'new-wt.tmp')}` }, repoMain);
  assert.equal(b.code, 0, `worktree 新建文件应豁免：${b.err}`);
});

// ---------- B11/B12：软链接与新建路径按实际落点定位工作区 ----------

t('B11 软链接：指向 dev 源码无锁拒绝，指向特性分支源码豁免', async () => {
  const alias = path.join(tmpRoot, 'alias-app.mjs');
  fs.symlinkSync(APP, alias, 'file');
  checkout(repoMain, 'dev');
  const denyFile = await runGuardAt(guardAt(repoMain), 'file', { file_path: alias }, tmpNoLock);
  assert.equal(denyFile.code, 2, `软链接指向 dev 源码应拒绝：${denyFile.err}`);
  const denyBash = await runGuardAt(guardAt(repoMain), 'bash', { command: `echo x > ${alias}` }, tmpNoLock);
  assert.equal(denyBash.code, 2, `软链接 bash 改写 dev 源码应拒绝`);
  checkout(repoMain, 'codex/tdd-mock');
  const allowFile = await runGuardAt(guardAt(repoMain), 'file', { file_path: alias }, tmpNoLock);
  assert.equal(allowFile.code, 0, `软链接指向特性分支源码应豁免：${allowFile.err}`);
});

t('B12 新建多层目录：经最近存在祖先定位工作区分支', async () => {
  const target = path.join(repoMain, 'scripts', 'new-dir', 'deep', 'x.tmp');
  assert.ok(!fs.existsSync(target), '用例目标应不存在');
  checkout(repoMain, 'dev');
  const deny = await runGuardAt(guardAt(repoMain), 'file', { file_path: target }, tmpNoLock);
  assert.equal(deny.code, 2, `dev 分支新建多层路径应拒绝：${deny.err}`);
  checkout(repoMain, 'codex/tdd-mock');
  const allow = await runGuardAt(guardAt(repoMain), 'file', { file_path: target }, tmpNoLock);
  assert.equal(allow.code, 0, `特性分支新建多层路径应豁免：${allow.err}`);
});

// ---------- B13：Bash 多写目标逐一判定，不因部分豁免放行受保护写入 ----------

t('B13 多目标：嵌套特性仓库与外层 dev 并存，受保护目标仍拦、全豁免目标放行', async () => {
  checkout(repoMain, 'dev');
  const guardPath = guardAt(repoMain);
  const r1 = await runGuardAt(guardPath, 'bash', { command: `cp ${path.join(nested, 'scripts', 'app.mjs')} ${path.join(repoMain, 'scripts', 'out.tmp')}` }, tmpNoLock);
  assert.equal(r1.code, 2, `cp 写目标在外层 dev 仓库应拒绝：${r1.err}`);
  const r2 = await runGuardAt(guardPath, 'bash', { command: `mv ${path.join(repoMain, 'scripts', 'src.tmp')} ${path.join(nested, 'scripts', 'dst.tmp')}` }, tmpNoLock);
  assert.equal(r2.code, 2, `mv 源操作数在外层 dev 仓库（移出即改写）应拒绝：${r2.err}`);
  const r3 = await runGuardAt(guardPath, 'bash', { command: `cp /tmp/atb-b13 ${path.join(nested, 'scripts', 'dst.tmp')}` }, tmpNoLock);
  assert.equal(r3.code, 0, `唯一写目标在嵌套特性仓库应放行：${r3.err}`);
  const r4 = await runGuardAt(guardPath, 'bash', { command: `mv ${path.join(nested, 'scripts', 'app.mjs')} ${path.join(nested, 'scripts', 'renamed.mjs')}` }, tmpNoLock);
  assert.equal(r4.code, 0, `全部写目标在嵌套特性仓库应放行：${r4.err}`);
});

// ---------- B14：非 Git / detached HEAD / 判定失败 fail-closed ----------

t('B14 非 Git、detached HEAD、HEAD 损坏与缺失均不获得豁免', async () => {
  // 非 Git 副本
  const ng = await runGuardAt(guardAt(fakeNG), 'file', { file_path: path.join(fakeNG, 'scripts', 'app.mjs') }, tmpNoLock);
  assert.equal(ng.code, 2, `非 Git 工作区应保持拦截：${ng.err}`);
  // detached HEAD（特性分支位上仍不豁免）
  checkout(repoMain, 'codex/tdd-mock');
  git(repoMain, 'checkout', '--detach');
  const detached = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
  assert.equal(detached.code, 2, `detached HEAD 应保持拦截：${detached.err}`);
  checkout(repoMain, 'codex/tdd-mock');
  // HEAD 内容损坏（无 ref: 行）
  const headPath = path.join(repoMain, '.git', 'HEAD');
  const headOrig = fs.readFileSync(headPath, 'utf8');
  fs.writeFileSync(headPath, 'garbage-no-ref\n');
  const broken = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
  assert.equal(broken.code, 2, `HEAD 损坏应保持拦截：${broken.err}`);
  // HEAD 缺失（读取失败）
  fs.renameSync(headPath, `${headPath}.bak`);
  try {
    const missing = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
    assert.equal(missing.code, 2, `HEAD 缺失应保持拦截：${missing.err}`);
  } finally {
    fs.renameSync(`${headPath}.bak`, headPath);
    fs.writeFileSync(headPath, headOrig);
  }
});

// ---------- B15：精确分支名匹配，不按名称包含判断 ----------

t('B15 codex/dev-tool、main-refactor、develop 均按其他分支豁免', async () => {
  for (const b of ['codex/dev-tool', 'main-refactor', 'develop']) {
    checkout(repoMain, b);
    const r = await runGuardAt(guardAt(repoMain), 'file', { file_path: APP }, tmpNoLock);
    assert.equal(r.code, 0, `分支 ${b} 不属于 dev/main 精确名，应豁免：${r.err}`);
  }
});

// ---------- B16：工具调用间切分支，无旧缓存放行 ----------

t('B16 特性分支放行后切回 dev，下一次无锁写入被拒', async () => {
  const target = path.join(repoMain, 'scripts', 'b16.tmp');
  checkout(repoMain, 'codex/tdd-mock');
  const allow = await runGuardAt(guardAt(repoMain), 'file', { file_path: target }, tmpNoLock);
  assert.equal(allow.code, 0, `特性分支应放行：${allow.err}`);
  checkout(repoMain, 'dev');
  const denyRun = await runGuardAt(guardAt(repoMain), 'file', { file_path: target }, tmpNoLock);
  assert.equal(denyRun.code, 2, `切回 dev 后应拒绝（无跨调用缓存）：${denyRun.err}`);
});

// ---------- B17：runtime/status 与人工状态操作不因分支豁免放宽 ----------

t('B17 特性分支：直写 runtime/status 与人工状态操作仍拒', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  const guardPath = guardAt(repoMain);
  const statusTarget = path.join(repoMain, 'agent-team-board', 'runtime', 'status', 'REQ-20261008-001.json');
  const fw = await runGuardAt(guardPath, 'file', { file_path: statusTarget }, tmpNoLock);
  assert.equal(fw.code, 2, `特性分支直写 runtime/status 应拒：${fw.err}`);
  const fb = await runGuardAt(guardPath, 'bash', { command: `echo '{"x":1}' > ${statusTarget}` }, tmpNoLock);
  assert.equal(fb.code, 2, `特性分支 Bash 改写 runtime/status 应拒`);
  const human = await runGuardAt(guardPath, 'bash', { command: `atb status REQ-20261008-001 accepted` }, tmpNoLock);
  assert.equal(human.code, 2, `人工专属状态操作应拒`);
});

// ---------- B18：git commit 门禁不因分支豁免放宽 ----------

t('B18 特性分支：Bash git commit 仍按现有门禁拒绝', async () => {
  checkout(repoMain, 'codex/tdd-mock');
  const r = await runGuardAt(
    guardAt(repoMain), 'bash',
    { command: `git -C ${repoMain} commit -m "feat: x REQ-20261008-001" scripts/app.mjs` },
    boardProj,
  );
  assert.equal(r.code, 2, `流程外提交（源码 pathspec）应拒：${r.err}`);
});

// ---------- B19：条目用户文档与发布文档豁免与分支无关，行为一致 ----------

t('B19 dev 与特性分支：docs/、看板数据、根层发布文档豁免一致放行', async () => {
  const guardPath = guardAt(repoMain);
  for (const branch of ['dev', 'codex/tdd-mock']) {
    checkout(repoMain, branch);
    for (const file_path of [
      path.join(repoMain, 'docs', 'note.md'),
      path.join(repoMain, 'agent-team-board', 'data', 'bugs', 'B-19', 'README.md'),
      path.join(repoMain, 'README.md'),
    ]) {
      const r = await runGuardAt(guardPath, 'file', { file_path }, tmpNoLock);
      assert.equal(r.code, 0, `${branch} 分支豁免文档应放行（${file_path}）：${r.err}`);
    }
  }
});

// ---------- B20：只读访问不新增限制 ----------

t('B20 只读回归：dev 与特性分支只读命令均放行', async () => {
  const guardPath = guardAt(repoMain);
  for (const branch of ['dev', 'codex/tdd-mock']) {
    checkout(repoMain, branch);
    for (const command of [`cat ${APP}`, `grep -rn sample ${repoMain}/scripts`]) {
      const r = await runGuardAt(guardPath, 'bash', { command }, tmpNoLock);
      assert.equal(r.code, 0, `只读命令应放行（${branch}：${command}）：${r.err}`);
    }
  }
});

// ---------- 汇总 ----------

checkout(repoMain, 'dev');
let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
try {
  git(repoMain, 'worktree', 'remove', '--force', wt);
} catch { /* 清理尽力而为 */ }
for (const dir of [tmpRoot, tmpNoLock, fakeNG]) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
