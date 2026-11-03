// 【已退役】原 scripts/tests/bug-20260930-006.test.mjs —— 待迁移：性能面依赖真实 git 进程计数与 range log / --name-only 语义（lite-git 接口），页面可达面已由 blackbox/build/build-beta.test.mjs 隐式覆盖
#!/usr/bin/env node
// BUG-20260930-006 cam-media-man 的内测菜单加载出现的时间很长（publish-plan 慢）。
// 根因：内测页签数据源 GET /api/build/publish-plan（pf 未就绪前界面停留「正在读取内测记录…」）
// 串行装配中 analyzePublishIsolation 占绝大头——每个所选提交起一个 `git log main..commit`，
// 又为每个未选祖先提交再起一个 `git diff-tree --no-commit-id --name-only -r`（REQ-20260927-004
// 发布文档提交分类），git 进程数随未选祖先数线性膨胀（cam-media-man BLD-20260930-001：20 条目
// / 147 未选祖先 → 191 个进程 ≈ 1.1s，整接口 ≈ 1.3s，其余装配项均在毫秒级）。
// 修复：`git log` 同一调用附 `--name-only` 一次带回各祖先提交的变更文件，删除逐提交
// diff-tree 子进程；分类口径不变（仅根第一层发布文档 → docOnly=true；merge / 空提交无
// 文件清单 → docOnly=false；混合变更不分类）。
// 分层：P*（进程数回归：PATH shim 记录 git 调用——diff-tree=0、log=所选提交数、总数与
// 未选祖先数无关）；E*（行为等价：普通 / 纯文档 / 混合 / 多文件 / 主题含制表符 / merge
// 提交 / 语言变体与 customDocs 判定与既有口径一致）。
// 先红后绿：修复前 P1 / P2 对 diff-tree 计数断言失败。
// 用法：node scripts/tests/bug-20260930-006.test.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as buildGit from '../lib/build-git.mjs';

const GIT_ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: GIT_ENV, timeout: 20000 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
  return r.stdout.trim();
}
function tmpdir(prefix) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}
function mkRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.email', 't@e.co']);
  git(dir, ['config', 'user.name', 'T']);
  git(dir, ['config', 'commit.gpgsign', 'false']); // 防全局配置给场景提交挂签名
  return dir;
}
// 定向提交：只提交给定文件（不卷入其他工作区改动），返回新提交 hash
function commit(dir, files, subject) {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  git(dir, ['add', '--', ...Object.keys(files)]);
  git(dir, ['commit', '-m', subject]);
  return git(dir, ['rev-parse', 'HEAD']);
}

// ---- PATH shim：记录每次 git 调用的子命令并转发真 git（测 analyzePublishIsolation 进程数） ----
// build-git 的 gitRaw 以 spawnSync('git', …) 走 PATH 解析且未显式传 env（继承当前
// process.env），故在调用前把 shim 目录插到 PATH 头部即可捕获。
function realGitPath() {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const p = path.join(dir, 'git');
    try {
      fs.accessSync(p, fs.constants.X_OK);
      if (fs.realpathSync(p) === process.argv[1]) continue; // 跳过自身（node 入口不会叫 git，稳妥防御）
      return fs.realpathSync(p);
    } catch { /* 继续找 */ }
  }
  throw new Error('PATH 中找不到可执行 git');
}
// 统计 fn 执行期间经 shim 发起的 git 子命令（返回 Map<子命令, 次数>）
function spyGitCalls(fn) {
  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug20260930-006-shim-'));
  const logFile = path.join(shimDir, 'git-calls.log');
  const shim = path.join(shimDir, 'git');
  fs.writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$1" >> ${JSON.stringify(logFile)}\nexec ${JSON.stringify(realGitPath())} "$@"\n`);
  fs.chmodSync(shim, 0o755);
  const prevPath = process.env.PATH;
  process.env.PATH = `${shimDir}${path.delimiter}${prevPath}`;
  try {
    fn();
  } finally {
    process.env.PATH = prevPath;
  }
  const counts = new Map();
  for (const line of fs.readFileSync(logFile, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    counts.set(line, (counts.get(line) || 0) + 1);
  }
  fs.rmSync(shimDir, { recursive: true, force: true });
  return counts;
}

// 场景仓库：main(init: base.txt) → dev 上依次提交 commits（[[files, subject], ...]），返回各提交 hash
function scenario(commits) {
  const dir = mkRepo(tmpdir('atb-bug20260930-006-'));
  commit(dir, { 'base.txt': 'base\n' }, 'init');
  git(dir, ['switch', '-c', 'dev']);
  const hashes = commits.map(([files, subject]) => commit(dir, files, subject));
  return { dir, hashes };
}

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ================= P*：进程数回归（先红） ================= */

t('P1 隔离分析不再为未选祖先逐个起 git diff-tree：变更文件随 git log --name-only 一并带回', () => {
  // 5 个未选祖先 + 2 个所选提交（两条目）：修复前 2(rev-parse) + 2(log) + 5(diff-tree) = 9 个进程
  const { dir, hashes } = scenario([
    [{ 'README.md': '# R\n' }, 'docs: 文档提交'],
    [{ 'CHANGELOG.md': '# C\n' }, 'docs: 又一文档提交'],
    [{ 'a.txt': 'a\n' }, 'feat: 源码 A'],
    [{ 'b.txt': 'b\n', 'c.txt': 'c\n' }, 'feat: 多文件'],
    [{ 'd.txt': 'd\n' }, 'feat: D'],
    [{ 'sel1.txt': 's1\n' }, 'feat: 所选一 REQ-20260930-006'],
    [{ 'sel2.txt': 's2\n' }, 'feat: 所选二 REQ-20260930-007'],
  ]);
  const [doc1, doc2, , , , sel1, sel2] = hashes;
  const items = [
    { itemId: 'REQ-20260930-006', commits: [sel1] },
    { itemId: 'REQ-20260930-007', commits: [sel2] },
  ];
  const counts = spyGitCalls(() => {
    const an = buildGit.analyzePublishIsolation(dir, items);
    // 行为同时成立：5 个未选祖先、前两个为发布文档提交
    const per = an.perItem.find((x) => x.itemId === 'REQ-20260930-006');
    assert.equal(per.intermediates.length, 5, '未选祖先如实列出');
    assert.equal(an.docAncestors.length, 2, '两个纯文档提交单列');
    assert.ok(an.docAncestors.some((d) => d.hash === doc1) && an.docAncestors.some((d) => d.hash === doc2));
  });
  assert.equal(counts.get('diff-tree') || 0, 0, '不得再为祖先分类单独起 git diff-tree 进程');
  assert.equal(counts.get('log') || 0, 2, '每个所选提交一次 git log（带 --name-only）');
  // 进程总数与未选祖先数无关：固定开销 rev-parse×2（isGitRepo + resolveMainBranch）+ log×2
  const total = [...counts.values()].reduce((n, x) => n + x, 0);
  assert.equal(total, 4, `总 git 进程数固定为 2+所选提交数（实际：${JSON.stringify([...counts.entries()])}）`);
});

t('P2 未选祖先数量增加不增加 git 进程数（仅 log 结果变长）', () => {
  const many = [];
  for (let i = 0; i < 12; i += 1) many.push([[`mid${i}.txt`, `m${i}\n`], `feat: 中间提交 ${i}`]);
  many.push([{ 'sel.txt': 's\n' }, 'feat: 所选 REQ-20260930-006']);
  const { dir, hashes } = scenario(many);
  const sel = hashes[hashes.length - 1];
  const counts = spyGitCalls(() => {
    const an = buildGit.analyzePublishIsolation(dir, [{ itemId: 'REQ-20260930-006', commits: [sel] }]);
    assert.equal(an.perItem[0].intermediates.length, 12, '12 个未选祖先');
    assert.equal(an.docAncestors.length, 0, '无纯文档提交');
  });
  assert.equal(counts.get('diff-tree') || 0, 0, '无 diff-tree 子进程');
  assert.equal(counts.get('log') || 0, 1, '单所选提交单次 log');
  const total = [...counts.values()].reduce((n, x) => n + x, 0);
  assert.equal(total, 3, '2 固定开销 + 1 log，与 12 个祖先无关');
});

/* ================= E*：分类行为等价（先绿，防回归） ================= */

t('E1 批量解析与逐提交 diff-tree 分类等价：普通 / 多文件 / 纯文档 / 混合 / 主题含制表符 / merge 提交', () => {
  const dir = mkRepo(tmpdir('atb-bug20260930-006-e1-'));
  commit(dir, { 'base.txt': 'base\n' }, 'init');
  git(dir, ['switch', '-c', 'dev']);
  const cDoc = commit(dir, { 'README.md': '# R\n' }, 'docs: 文档提交');
  const cMixed = commit(dir, { 'README_en.md': '# R en\n', 'src.txt': 's\n' }, 'feat: 混合提交');
  const cTab = commit(dir, { 'x.txt': 'x\n' }, `feat: 主题含\t制表符\tREQ-20260930-006`);
  // side 分支只改 README.md，经 merge 提交并入 dev：merge 提交本身无文件清单（不分类）
  git(dir, ['switch', '-c', 'side']);
  commit(dir, { 'side.txt': 'side\n' }, 'feat: side 改动');
  git(dir, ['switch', 'dev']);
  git(dir, ['merge', '--no-ff', '-m', 'merge: 并入 side', 'side']);
  const cMerge = git(dir, ['rev-parse', 'HEAD']);
  const cSel = commit(dir, { 'sel.txt': 's\n' }, 'feat: 所选 REQ-20260930-006');
  const an = buildGit.analyzePublishIsolation(
    dir,
    [{ itemId: 'REQ-20260930-006', commits: [cSel] }],
    { langs: ['cn', 'en'], customDocs: [] },
  );
  const per = an.perItem[0];
  const byHash = new Map(per.intermediates.map((i) => [i.hash, i]));
  assert.equal(per.intermediates.length, 5, '5 个未选祖先（doc/mixed/tab/side/merge）');
  assert.equal(byHash.get(cDoc).docOnly, true, '仅 README.md → 发布文档提交');
  assert.equal(byHash.get(cMixed).docOnly, false, 'README_en.md + src.txt 混合变更不分类');
  assert.equal(byHash.get(cTab).docOnly, false, '源码提交不分类');
  assert.equal(byHash.get(cTab).subject, 'feat: 主题含\t制表符\tREQ-20260930-006', '主题含制表符按原样解析');
  assert.ok(byHash.get(cTab).date, '祖先附提交时间 %cI');
  assert.equal(byHash.get(cMerge).docOnly, false, 'merge 提交无文件清单 → 不分类（与 diff-tree 口径一致）');
  assert.equal(an.docAncestors.length, 1, '只有纯文档提交进 docAncestors');
  assert.equal(an.docAncestors[0].hash, cDoc);
  // subject 按首个制表符后全部归并（与既有 line.split("\\t") 口径一致）
  assert.equal(byHash.get(cDoc).subject, 'docs: 文档提交');
});

t('E2 多提交条目 + 跨条目共享提交：批次内 seen 去重与 docAncestors 归属不变', () => {
  const dir = mkRepo(tmpdir('atb-bug20260930-006-e2-'));
  commit(dir, { 'base.txt': 'base\n' }, 'init');
  git(dir, ['switch', '-c', 'dev']);
  const cShared = commit(dir, { 'README.md': '# R\n' }, 'docs: 共享文档提交');
  const c1 = commit(dir, { 'a.txt': 'a\n' }, 'feat: A REQ-20260930-006');
  const c2 = commit(dir, { 'b.txt': 'b\n' }, 'feat: B REQ-20260930-007');
  const c3 = commit(dir, { 'c.txt': 'c\n' }, 'feat: A2 REQ-20260930-006');
  const an = buildGit.analyzePublishIsolation(dir, [
    { itemId: 'REQ-20260930-006', commits: [c1, c3] },
    { itemId: 'REQ-20260930-007', commits: [c2, c1] }, // c1 为两条目共享提交
  ]);
  const pA = an.perItem.find((x) => x.itemId === 'REQ-20260930-006');
  const pB = an.perItem.find((x) => x.itemId === 'REQ-20260930-007');
  assert.equal(pA.intermediates.length, 1, '条目 A 未选祖先仅共享文档提交');
  assert.equal(pA.intermediates[0].docOnly, true);
  assert.equal(pB.intermediates.length, 1, '条目 B 同一祖先（各自 seen 去重）');
  assert.equal(pB.intermediates[0].hash, cShared);
  assert.equal(an.shared.length, 1, 'c1 为共享提交');
  assert.equal(an.shared[0].commit, c1);
  assert.deepEqual(an.docAncestors[0].itemIds.sort(), ['REQ-20260930-006', 'REQ-20260930-007'], '文档祖先附全部归属条目');
});

t('E3 重命名提交与 diff-tree 口径一致：--no-renames 展开为删除 + 新增两个路径（不折叠）', () => {
  const dir = mkRepo(tmpdir('atb-bug20260930-006-e3-'));
  commit(dir, { 'base.txt': 'base\n' }, 'init');
  git(dir, ['switch', '-c', 'dev']);
  const cPrep = commit(dir, { 'NOTES.md': 'notes\n' }, 'docs: 预置非发布文档');
  // 重命名 NOTES.md → README.md（内容不动）：diff-tree（不带 -M）列出两个路径 → 不分类
  git(dir, ['mv', 'NOTES.md', 'README.md']);
  git(dir, ['commit', '-m', 'refactor: 重命名为 README']);
  const cRename = git(dir, ['rev-parse', 'HEAD']);
  const cSel = commit(dir, { 'sel.txt': 's\n' }, 'feat: 所选 REQ-20260930-006');
  const an = buildGit.analyzePublishIsolation(dir, [{ itemId: 'REQ-20260930-006', commits: [cSel] }]);
  const byHash = new Map(an.perItem[0].intermediates.map((i) => [i.hash, i]));
  assert.equal(byHash.get(cRename).docOnly, false, '重命名展开为 NOTES.md + README.md 两路径 → 不全在发布文档集合 → 不分类（与 diff-tree 口径一致，porcelain 默认 rename 折叠须以 --no-renames 关闭）');
  assert.equal(byHash.get(cPrep).docOnly, false, 'NOTES.md 非发布文档');
  assert.equal(an.docAncestors.length, 0);
});

/* ================= 运行 ================= */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✕ ${name}\n  ${e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n  ') : e}`);
  }
}
if (failed) {
  console.error(`\n${failed}/${cases.length} 用例失败`);
  process.exit(1);
}
console.log(`\n全部 ${cases.length} 用例通过`);
