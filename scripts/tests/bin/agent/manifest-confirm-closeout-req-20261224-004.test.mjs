// REQ-20261224-004 package.json 改动内置转人工确认合回（红灯用例：现行收口把 package.json 当守卫
// 配置——合回前验证先暂换成合成版再跑 lint，验证通过后无人工确认直接自动合回）。本单预期：改动集
// 含 package.json（任意层级，basename 判定与 ESLint 配置一致）的条目在合回前验证之前整体转人工确认
// ——确认前不跑 lint 与登记用例、不向 dev 写入；确认详情受保护改动只列 package.json，锁文件
// （package-lock.json）随普通改动整体带入、不单独要求确认；人工确认合回后的「按工作区版清单验证并
// 合回」由看板用例覆盖（scripts/tests/ui/tasks/manifest-confirm-review-req-20261224-004.test.mjs）。
// 现场装配同 REQ-20261220-004 SC-01：模拟 Agent 经宿主终端工具执行完整 atb.mjs（claim → 工作区改
// 清单 → report 手动收口），内存卷 + 真 Git（lite-cmd-git）；npm 在外部命令边界承接——lint 替身只
// 记账返回通过（本单关注「验证是否被执行、执行时读到哪份清单」，不建模规则松紧；执行时点观测面由
// lintViews 承接），不模拟真实 ESLint。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyRoot, i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';

const f_REPOSITORY_URL = new URL('../../../../', import.meta.url);
const f_REPOSITORY = fileURLToPath(f_REPOSITORY_URL);
const f_ID = 'REQ-20261224-901'; // 夹具本地条目号（隔离假世界，不与真实条目相关）
const f_ID_LOCK = 'REQ-20261224-902';
const f_OWNER = 'manifest-confirm';
const f_LINT_DEV = 'eslint . --max-warnings 0'; // dev 版 scripts.lint（守卫基线）
const f_LINT_LOOSE = 'echo loose'; // 工作区把守卫改松后的 scripts.lint

// 私有：装配独立 Node 项目假世界——内存卷 + 真 Git + 命令边界。dev 基线清单声明 lint 与 test 脚本、
// 依赖 cron-parser 带 ^ 前缀；withLock 时基线一并提交 package-lock.json（锁文件用例的对照文件）。
// npm 替身对 `npm run lint` 读执行目录生效清单记进 lintViews（验证时点观测面，只读）并返回通过；
// test / install 等其余 npm 调用即时成功（合回轮次不拉真实进程）。无受保护路径清单：内置确认不依赖清单。
function f_world(t, { id, withLock = false } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-manifest-confirm-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  const f_BOARD = f_ROOT + '/agent-team-board';
  const lintViews = []; // npm run lint 替身每次收到的生效清单（验证时点观测面，只读）
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上（BUG-20261222-007 口径，
  // 链接须在 t_mock 前经 lite-fs 真实直通创建；链接目标取依赖实际所在的那份 node_modules）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_TEMP, 'node_modules'), 'dir');
  t.after(() => {
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_sourceExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      const cwd = typeof ctx?.cwd === 'function' ? String(ctx.cwd()) : '';
      if (argv[0] === 'run' && argv[1] === 'lint' && cwd) {
        let manifest = null;
        try { manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')); } catch { manifest = null; }
        lintViews.push({ cwd, manifest });
        return { status: 0, stdout: '', stderr: '' };
      }
      return { status: 0, stdout: '# tests 1\n# pass 1\n# fail 0\n', stderr: '' };
    },
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/src`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', f_REPOSITORY_URL).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/src/baseline.js`, 'export const base = 1;\n');
  // dev 基线清单：声明 lint / test 守卫键与依赖段；无本单改动的原始内容。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify(f_devManifest(), null, 2)}\n`);
  if (withLock) fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify(f_devLock(), null, 2)}\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: 'package.json 改动转人工确认', createdAt: '2026-12-24T09:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${id} package.json 改动转人工确认\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const added = git.i_run(['add', '--', '.gitignore', 'package.json', ...(withLock ? ['package-lock.json'] : []), 'hooks', 'scripts', 'src', 'agent-team-board/data']);
  assert.equal(added.status, 0, `前置：基线暂存应成功：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'chore: package.json 转人工确认测试基线']);
  assert.equal(committed.status, 0, `前置：基线提交应成功：${committed.stderr}`);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, lintViews, root: f_ROOT };
}

// 私有：dev 基线清单（与夹具种子同一事实源，工作区改动在其上派生便于计算差异行数）。
function f_devManifest() {
  return {
    name: 'demo-manifest-confirm',
    version: '1.0.0',
    type: 'module',
    scripts: { lint: f_LINT_DEV, test: 'node --test' },
    dependencies: { 'cron-parser': '^5.10.6' },
  };
}

// 私有：dev 基线锁文件（锁文件用例的对照文件；工作区改根与 packages 内两处版本号，+2 −2）。
function f_devLock() {
  return { name: 'demo-manifest-confirm', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'demo-manifest-confirm', version: '1.0.0' } } };
}

// 认领夹具条目，返回工作区绝对路径（前置准备，不藏断言基线）。
async function f_claimWorktree(agent, id) {
  const claim = await agent.run(['claim', id, '--by', f_OWNER]);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const show = await agent.json(['show', id]);
  assert.equal(typeof show.worktree?.path, 'string', `前置：认领应检出条目工作区：${JSON.stringify(show.worktree)}`);
  return show.worktree.path;
}

// 断言「待人工确认记录存在且详情点名 package.json」的共用段（SPEC-02 呈现口径）。
async function f_assertConfirmDetail(agent, { id, others = [] }) {
  const list = await agent.run(['confirm', 'list']);
  assert.equal(list.code, 0, `待人工确认清单应可读取：${list.err || list.out}`);
  assert.ok(list.out.includes(id), `待人工确认清单应列出本条目：${list.out}`);
  const detail = await agent.run(['confirm', 'show', id]);
  assert.equal(detail.code, 0, `挂起详情应可查看：${detail.code} ${detail.err || detail.out}`);
  const out = detail.out;
  assert.match(out, /原因：[^\n]*package\.json/, `挂起原因应点名 package.json：${out}`);
  assert.match(out, /受保护改动（package\.json/, `详情应按内置确认来源标注 package.json（不虚构清单路径）：${out}`);
  assert.doesNotMatch(out, /arch\/protected-paths\.json/, `内置确认不得虚构受保护清单路径：${out}`);
  const plainIdx = out.indexOf('普通改动');
  assert.ok(plainIdx > 0, `详情应列出普通改动分段：${out}`);
  const protectedSection = out.slice(0, plainIdx);
  const ordinarySection = out.slice(plainIdx);
  assert.ok(protectedSection.includes('package.json'), `受保护改动应列出 package.json：${protectedSection}`);
  for (const p of others.inProtected || []) {
    assert.ok(protectedSection.includes(p), `受保护改动应列出 ${p}：${protectedSection}`);
  }
  for (const p of others.inOrdinary || []) {
    assert.ok(ordinarySection.includes(p), `普通改动应列出 ${p}：${ordinarySection}`);
    assert.ok(!protectedSection.includes(p), `${p} 不得列入受保护改动（应随普通改动整体带入）：${protectedSection}`);
  }
  return out;
}

/**
 * 场景：SPEC-02 主场景——改动集含 package.json（根目录修改 + 子目录新增）的条目上报后不自动合回，
 * 整体转人工确认；确认详情列出 package.json 差异摘要，普通文件随整体一并确认。
 * 输入：【清单】dev 基线声明 lint / test 与依赖 cron-parser，无受保护路径清单；【工作区改动】根
 * package.json 加依赖 demo-lib 并改 scripts.test（+3 −2：scripts.test 与 cron-parser 补逗号两行
 * 改写各 +1 −1、新依赖行 +1）、新增子目录清单 tools/cli/package.json、
 * 普通新文件 src/feature.js；report 手动收口。
 * 预期：dev 无新提交、条目保持开发中、待人工确认记录列出根与子目录 package.json 及 +3 −2 摘要、
 * 普通改动列 src/feature.js、来源标注为 package.json 内置确认且不虚构清单路径（现状验证无任何拦截、
 * 条目被自动合回置为已合入 → 断言红灯）。
 * 单号：REQ-20261224-004（SPEC-02）。
 */
test('SC-01 改 package.json 的条目上报转人工确认且详情列出清单差异', async function test_SC01_ManifestChangeSuspendsForConfirm(t) {
  const { agent, git } = f_world(t, { id: f_ID });
  // 输入：认领出工作区，改根清单、新增子目录清单与普通文件，再上报
  const wt = await f_claimWorktree(agent, f_ID);
  const manifest = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  manifest.scripts.test = 'node --test "scripts/tests/**/*.test.mjs"'; // 非守卫键改动（−1 +1）
  manifest.dependencies['demo-lib'] = '1.0.0'; // 新增依赖声明（+1；追加新键使上一行 cron-parser 补逗号改写 +1 −1，合计 +3 −2）
  fs.writeFileSync(path.join(wt, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.mkdirSync(path.join(wt, 'tools/cli'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'tools/cli/package.json'), `${JSON.stringify({ name: 'demo-cli', version: '1.0.0', private: true }, null, 2)}\n`);
  fs.writeFileSync(path.join(wt, 'src/feature.js'), 'export const feature = 1;\n');
  const logBefore = git.i_log().length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '改清单上报', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成（收口被拦不等于上报失败）：${report.err || report.out}`);
  // 预期 1：不自动合回——dev 上不新增任何提交（现状验证自动合回 → 红灯）
  const logAfter = git.i_log();
  assert.equal(logAfter.length, logBefore, `改动集含 package.json 时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  // 预期 2：条目保持开发中（现状验证 report 后条目被置为已合入 → 红灯）
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  // 预期 3：待人工确认记录点名 package.json（根 + 子目录），差异摘要给出 +3 −2，普通文件整体带入
  const out = await f_assertConfirmDetail(agent, { id: f_ID, others: { inProtected: ['tools/cli/package.json'], inOrdinary: ['src/feature.js'] } });
  // 差异构成（真实 git numstat 复核同值）：scripts.test 与 cron-parser 补逗号两行改写各 +1 −1、新依赖行 +1
  assert.match(out, /\+3/, `根清单差异摘要应给出新增 3 行：${out}`);
  assert.match(out, /−2/, `根清单差异摘要应给出删除 2 行：${out}`);
  // 预期 4：工作区现场保留
  assert.ok(fs.existsSync(wt), `工作区目录应保留现场：${wt}`);
});

/**
 * 场景：SPEC-03 先确认后验证——package.json 改动的条目在合回前验证之前挂起，人工确认前收口 lint
 * 零执行（现状验证先按合成版清单跑完 lint、验证后才拦截 → lintViews 非空，断言红灯）。
 * 输入：同 SC-01 世界；【工作区改动】package.json 把 scripts.lint 改松并新增依赖；report 手动收口。
 * 预期：lintViews 为空（确认前不跑验证）、dev 无新提交、条目保持开发中、待确认清单列出本条目；
 * 工作区改松的 scripts.lint 在确认前没有任何执行机会。
 * 单号：REQ-20261224-004（SPEC-03）。
 */
test('SC-02 package.json 条目确认前不执行合回前验证', async function test_SC02_NoVerificationBeforeConfirm(t) {
  const { agent, git, lintViews } = f_world(t, { id: f_ID_LOCK });
  // 输入：工作区改松守卫键并新增依赖后上报（改松本身合规，放行关口是人工确认差异）
  const wt = await f_claimWorktree(agent, f_ID_LOCK);
  const manifest = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  manifest.scripts.lint = f_LINT_LOOSE;
  manifest.dependencies['demo-lib'] = '1.0.0';
  fs.writeFileSync(path.join(wt, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const logBefore = git.i_log().length;
  const report = await agent.run(['report', f_ID_LOCK, '--framework', 'node:test', '--summary', '改松守卫上报', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期 1（红灯来源）：确认前合回前验证零执行——现状验证先跑 lint 再拦截，lintViews 非空
  assert.equal(lintViews.length, 0, `人工确认前收口 lint 不应执行（实际执行 ${lintViews.length} 次，读到清单 ${JSON.stringify(lintViews[0]?.manifest?.scripts)})`);
  // 预期 2：挂起形态与 SC-01 一致——dev 无新提交、条目保持开发中、待确认清单列出本条目
  const logAfter = git.i_log();
  assert.equal(logAfter.length, logBefore, `确认前 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const show = await agent.json(['show', f_ID_LOCK]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  const list = await agent.run(['confirm', 'list']);
  assert.ok(list.out.includes(f_ID_LOCK), `待人工确认清单应列出本条目：${list.out}`);
  // 预期 3：工作区现场保留，改松的守卫键原样留待人工核对
  assert.ok(fs.existsSync(wt), `工作区目录应保留现场：${wt}`);
  const kept = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  assert.equal(kept.scripts.lint, f_LINT_LOOSE, `确认前工作区清单应原样保留（等待人工核对差异）：${kept.scripts.lint}`);
});

/**
 * 场景：SPEC-04 锁文件随清单带入——条目同时改 package.json 与 package-lock.json 时，确认详情的
 * 受保护改动只列 package.json（含差异摘要），锁文件列入普通改动、无单独确认要求（现状验证无拦截、
 * 无确认记录 → 断言红灯）。
 * 输入：基线一并提交 package-lock.json；【工作区改动】package.json 新增依赖 demo-lib（+2 −1：
 * 新依赖行 +1、上一行补逗号改写 +1 −1）、package-lock.json 根与 packages 内版本号收 1.0.1
 * （两行改写 +2 −2）；report 手动收口。
 * 预期：dev 无新提交、条目保持开发中；确认详情受保护改动列 package.json 而不含 package-lock.json，
 * 普通改动列 package-lock.json。
 * 单号：REQ-20261224-004（SPEC-04）。
 */
test('SC-03 锁文件随清单确认整体带入不单独确认', async function test_SC03_LockFileRidesWithManifestConfirm(t) {
  const { agent, git } = f_world(t, { id: 'REQ-20261224-903', withLock: true });
  // 输入：工作区同时改清单与锁文件后上报
  const wt = await f_claimWorktree(agent, 'REQ-20261224-903');
  const manifest = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  manifest.dependencies['demo-lib'] = '1.0.0';
  fs.writeFileSync(path.join(wt, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const lock = JSON.parse(fs.readFileSync(path.join(wt, 'package-lock.json'), 'utf8'));
  lock.version = '1.0.1';
  lock.packages[''].version = '1.0.1';
  fs.writeFileSync(path.join(wt, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  const logBefore = git.i_log().length;
  const report = await agent.run(['report', 'REQ-20261224-903', '--framework', 'node:test', '--summary', '改清单与锁文件上报', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期 1：不自动合回、条目保持开发中（现状验证自动合回 → 红灯）
  const logAfter = git.i_log();
  assert.equal(logAfter.length, logBefore, `同改清单与锁文件时 dev 不应有新提交（锁文件不得绕过确认）：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const show = await agent.json(['show', 'REQ-20261224-903']);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  // 预期 2：受保护改动只列 package.json，锁文件在普通改动分段（现状验证无确认记录 → 红灯）
  await f_assertConfirmDetail(agent, { id: 'REQ-20261224-903', others: { inProtected: [], inOrdinary: ['package-lock.json'] } });
});
