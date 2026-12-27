// 对分析技能扩展（skills/atb-refine-ext/）的配置守护：测试夹具的仓库依赖定位约定。
// BUG-20261227-004：34 个测试文件的夹具用「相对测试文件向上数四级」定位仓库 node_modules，
// 而条目工作区布局自 BUG-20261212-011 起把依赖链接建在工作区存放根（工作区内没有
// node_modules）——夹具在工作区内运行时链进假世界的是悬空链接，ESLint 无法启动、用例批量误报失败。
// 本文件守护三件事：①模拟工作区布局下夹具的依赖定位应能解析到 eslint（主仓布局命中作为基线）；
// ②scripts/tests/ 下不再存在「相对定位仓库 node_modules」的夹具写法；③测试约定（test-writing.md）
// 写明夹具定位仓库依赖须经共享 helper i_dependencyRoot()。技能文件是随产品打包、交给 Agent 阅读
// 的配置，这些用例只读取原文并断言文字要求、不驱动任何 atb 命令，所以放在 config 分区（按技能
// 目录名命名的约定守护文件，BUG-20261224-002 起允许带后缀段），写法与同目录 atb-dev.test.mjs 一致。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { i_dependencyRoot, i_dependencyExcludeRoots } from '../lib/installed-atb.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// 私有：lite 卷的标准装配——排除仓库根与工作区布局下的存放根依赖链接（BUG-20261222-007 同一口径），
// 技能原文与测试源码树读真实盘，内存卷不遮蔽；i_dependencyExcludeRoots 须在 t_mock 前求值（此时
// lite-fs 未 mock，沿真实盘逐级向上命中存放根链接）。
function f_mockWorld(extra = []) {
  fs.t_mock({ exclude: [REAL_ROOT, ...i_dependencyExcludeRoots(), ...extra] });
}

// 私有：受检夹具的依赖定位机制——登记时此处内联复刻「从测试文件目录向上数四级取 node_modules」
// 的现行写法（new URL 相对段形态，与本文件上方结构守护模式同一形态，故原注释不写原样字符串）。
// BUG-20261227-004 修复后，受影响夹具与本用例的定位统一改经 i_dependencyRoot()（修订依据见条目
// test-cases.md 的用例影响表）：实现换成布局无关解析，两种布局都命中依赖实际所在的那份
// node_modules；函数名与调用形态保持登记时不变（用例保护核对以认领快照为准，用例正文零改动），
// 入参 testsDir 仅为兼容既有调用点保留，定位不再依赖它。
function f_legacyFixtureResolve() {
  return i_dependencyRoot();
}

// 私有：在真实盘临时目录搭一个布局，返回 { store, testsDir }。testsDir 是模拟测试文件所在目录
//（scripts/tests/bin/tasks，与受影响文件同深度）。worktree=true 模拟条目工作区布局：依赖链接在
// 工作区存放根（store/node_modules，指向依赖实际所在的那份），「仓库内容」检出在下一级 store/wt，
// 工作区内没有 node_modules；worktree=false 模拟主仓布局：仓库根自己就有 node_modules。
// 须在 fs.t_mock 之前调用：未 mock 的 lite-fs 原生透传真实盘，软链与目录真实存在；调用方把返回的
// store 加入 t_mock 排除清单后，mock 状态下的读取继续透传真实盘（被测行为就是真实 Node 解析）。
function f_mockLayout({ worktree }) {
  const store = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-fixture-dep-root-')));
  fs.symlinkSync(i_dependencyRoot(), path.join(store, 'node_modules'), 'dir');
  const repoRoot = worktree ? path.join(store, 'wt') : store;
  const testsDir = path.join(repoRoot, 'scripts', 'tests', 'bin', 'tasks');
  fs.mkdirSync(testsDir, { recursive: true });
  return { store, testsDir };
}

// 私有：递归收集 scripts/tests/ 下的测试文件绝对路径（.test.mjs 命名口径）。
function f_collectTestFiles(directory) {
  const found = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...f_collectTestFiles(full));
    else if (entry.name.endsWith('.test.mjs')) found.push(full);
  }
  return found;
}

// 私有：本单消除的「相对定位仓库 node_modules」夹具写法模式（BUG-20261227-004 结构守护）。
// 逐条对应登记时核实过的真实变体；未来出现经共享 helper 的合法新形态被误报时，应扩展本清单，
// 不放宽断言。
const f_LEGACY_FIXTURE_PATTERNS = [
  { pattern: /new URL\('(?:\.\.\/)+node_modules'/, label: 'new URL 相对段定位 node_modules' },
  { pattern: /new URL\('node_modules', /, label: 'new URL 以仓库根常量再取 node_modules' },
  { pattern: /path\.join\(f_REPOSITORY_ROOT, 'node_modules'\)/, label: '仓库根常量拼接 node_modules（逐包镜像）' },
];

/** 场景：夹具的仓库依赖定位在条目工作区布局下应能解析到 eslint，主仓布局命中作为基线（读真实
 * 盘模拟布局验证，技能入口原文作守护证据）。
 * 输入：【文件】skills/atb-refine-ext/SKILL.md 真实原文；真实盘临时目录搭出的两种布局——模拟主仓
 * 布局（仓库根直接含 node_modules 软链）与模拟工作区布局（依赖链接在工作区存放根、仓库内容检出
 * 在下一级，工作区内没有 node_modules），软链目标都取 i_dependencyRoot() 实际所在的那份依赖。
 * 预期：1. 技能入口路由到 test-writing.md（守护证据）；2. 主仓布局下按夹具现行「向上数四级」写法
 * 解析出含 eslint 的 node_modules（基线保持）；3. 工作区布局下同一夹具定位同样命中（当前解析出
 * 悬空链接——BUG-20261227-004 红灯）。
 * 单号：BUG-20261227-004 */
test('SC-01 工作区布局下夹具依赖定位应解析到 eslint', function testFixtureDepResolveHitsEslintInWorktreeLayout(t) {
  // 输入：先在真实盘搭两种模拟布局（未 mock 的 lite-fs 原生透传），再装配 lite 卷并把两个
  // 临时布局目录加入排除清单，使 mock 状态下的布局读取继续透传真实盘。
  const main = f_mockLayout({ worktree: false });
  const wt = f_mockLayout({ worktree: true });
  f_mockWorld([main.store, wt.store]);
  t.after(() => {
    fs.t_unmock();
    fs.rmSync(main.store, { recursive: true, force: true });
    fs.rmSync(wt.store, { recursive: true, force: true });
  });
  // 输入：读取真实技能入口原文。
  const skill = fs.readFileSync(new URL('../../../skills/atb-refine-ext/SKILL.md', import.meta.url), 'utf8');

  // 预期 1（守护证据）：分析技能扩展入口路由到 test-writing.md，夹具约定在该文档承载。
  assert.match(skill, /test-writing\.md/, '分析技能扩展入口应路由到 test-writing.md（夹具依赖定位约定由它承载）');

  // 预期 2（基线）：主仓布局——node_modules 在仓库根内，现行「向上数四级」写法命中含 eslint 的依赖。
  const mainResolved = f_legacyFixtureResolve(main.testsDir);
  assert.ok(
    fs.existsSync(path.join(mainResolved, 'eslint', 'package.json')),
    `主仓布局下夹具按现行写法应解析到含 eslint 的 node_modules，实得 ${mainResolved}（基线不应被本单破坏）`,
  );

  // 预期 3（红灯断言）：工作区布局——依赖链接在工作区存放根，同一夹具定位同样应命中。
  const wtResolved = f_legacyFixtureResolve(wt.testsDir);
  assert.ok(
    fs.existsSync(path.join(wtResolved, 'eslint', 'package.json')),
    `工作区布局下夹具依赖定位应命中含 eslint 的 node_modules，实得 ${wtResolved}——「向上数四级」写出悬空链接，假世界内 ESLint 无法启动（BUG-20261227-004）；修复后夹具与本用例统一改经 i_dependencyRoot()`,
  );
});

/** 场景：scripts/tests/ 下的测试文件不再包含「相对定位仓库 node_modules」的夹具写法（结构守护，
 * 技能入口原文作守护证据）。
 * 输入：【文件】skills/atb-refine-ext/SKILL.md 真实原文；仓库 scripts/tests/ 测试源码树全文。
 * 预期：1. 技能入口路由到 test-writing.md（守护证据）；2. 逐文件扫描后违规清单为空——登记时
 * 34 个文件命中（BUG-20261227-004 红灯），修复后零命中。
 * 单号：BUG-20261227-004 */
test('SC-02 测试夹具不再相对定位仓库 node_modules', function testNoRelativeRepoNodeModulesFixture() {
  f_mockWorld();
  try {
    // 输入：读取真实技能入口原文，并逐文件扫描测试源码树。
    const skill = fs.readFileSync(new URL('../../../skills/atb-refine-ext/SKILL.md', import.meta.url), 'utf8');

    // 预期 1（守护证据）：分析技能扩展入口路由到 test-writing.md，夹具约定在该文档承载。
    assert.match(skill, /test-writing\.md/, '分析技能扩展入口应路由到 test-writing.md（夹具依赖定位约定由它承载）');

    const offenders = [];
    for (const file of f_collectTestFiles(path.join(REAL_ROOT, 'scripts', 'tests'))) {
      const text = fs.readFileSync(file, 'utf8');
      const hits = f_LEGACY_FIXTURE_PATTERNS.filter(item => item.pattern.test(text));
      if (hits.length) offenders.push(`${path.relative(REAL_ROOT, file)}（${hits.map(item => item.label).join('、')}）`);
    }

    // 预期 2（红灯断言）：违规清单为空——夹具定位仓库依赖统一经 i_dependencyRoot()。
    assert.equal(
      offenders.length,
      0,
      `scripts/tests/ 下不应再有「相对测试文件向上数级数」定位仓库 node_modules 的夹具写法，统一改经 i_dependencyRoot()（BUG-20261227-004）；仍违规 ${offenders.length} 个文件：\n${offenders.join('\n')}`,
    );
  } finally {
    fs.t_unmock();
  }
});

/** 场景：测试约定写明夹具定位仓库依赖的统一做法与原因（读真实技能原文）。
 * 输入：【文件】skills/atb-refine-ext/SKILL.md 与 skills/atb-refine-ext/test-writing.md 真实原文。
 * 预期：1. 技能入口路由到 test-writing.md（守护证据）；2. test-writing.md 写明夹具定位仓库依赖
 * 须经 i_dependencyRoot()；3. 写明不得从测试文件位置相对向上数级数；4. 写明工作区布局的依赖链接
 * 在工作区存放根这一原因（当前三条约定均未成文——BUG-20261227-004 红灯）。
 * 单号：BUG-20261227-004 */
test('SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot', function testWritingDocRequiresDependencyRootFixture() {
  f_mockWorld();
  try {
    // 输入：读取真实技能入口与测试约定原文。
    const skill = fs.readFileSync(new URL('../../../skills/atb-refine-ext/SKILL.md', import.meta.url), 'utf8');
    const writing = fs.readFileSync(new URL('../../../skills/atb-refine-ext/test-writing.md', import.meta.url), 'utf8');

    // 预期 1（守护证据）：分析技能扩展入口路由到 test-writing.md，夹具约定在该文档承载。
    assert.match(skill, /test-writing\.md/, '分析技能扩展入口应路由到 test-writing.md（夹具依赖定位约定由它承载）');

    // 预期 2（红灯断言）：写明夹具定位仓库依赖须经 i_dependencyRoot()。
    assert.match(writing, /i_dependencyRoot/, '测试约定应写明夹具定位仓库依赖须经 scripts/tests/lib/installed-atb.mjs 的 i_dependencyRoot()（BUG-20261227-004）');

    // 预期 3（红灯断言）：写明不得从测试文件位置相对向上数级数定位仓库 node_modules。
    assert.match(writing, /向上/, '测试约定应写明不得从测试文件位置相对向上数级数定位仓库 node_modules（BUG-20261227-004）');

    // 预期 4（红灯断言）：写明原因——条目工作区布局的依赖链接在工作区存放根（BUG-20261212-011 起）。
    assert.match(writing, /存放根/, '测试约定应写明条目工作区布局的依赖链接在工作区存放根、工作区内没有 node_modules（BUG-20261212-011 / BUG-20261227-004）');
  } finally {
    fs.t_unmock();
  }
});
