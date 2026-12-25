// REQ-20261216-016 清单对比左文件列表 + 右差异详情布局（页面契约）：真实页面与生产前后端的
// 黑盒用例，经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：右侧未选文件时显示提示、
// 点选文件后右栏用 diff-view.js 语义渲染差异（带行号、增删行着色、字符级高亮、+N/−N 统计，
// 不再是 git diff 原文，口径 1）、路径目录淡色文件名正常色（口径 2）、左栏窄右栏宽约 24%
//（限 200px～320px，口径 3）、文件行只带 A / M / D 徽标不跟行内文字、分组可折叠、
// 差异读取失败显示错误与「重试」恢复。界面形态以条目目录 ui-demo.html 为准（口径 4；
// 「添加文件」按钮与面板属于 REQ-20261216-018，不在本单范围，不在此断言）。
// 开发阶段新增用例（v2）：实现同步写出即绿，不要求红灯；实现前旧行为是「点一行在下方展开
// git diff 原文、文件名灰色等宽、图标后跟「修改 / 新增 / 删除」文字」，与下述预期相反。
// BUG-20261217-004：commands/ 随 REQ-20261216-018 SPEC-09 删除写死路径表不再默认归类（左栏
// 不再列出），SC-01 改用子包可执行目标文件承担带目录路径断言，commands/release.md 的断言改为
// 「不列入左栏」。BUG-20261225-007：REQ-20261221-004 把清单对比分组改为四组（SKILLS 文件 /
// 配置文件 / 产品使用文档 / 对外接口文件）且公开接口文件不再有默认规则行（不按技术栈内置规则
// 自动归类），SC-01 分组断言同步为四组，子包可执行目标文件改经「项目目录」catalog 手动目录
// 条目（api: subpkg）归对外接口文件组。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_DIFF_TAB = '[data-step="diff"]';

// 双分支共有基线：配置与产品文档各一枚（写入 seed，随基线提交进 main 与 dev）；另带子包清单
//（REQ-20261216-018 SPEC-02 多栈并存）与「项目目录」catalog 手动目录条目 api: subpkg
//（REQ-20261221-004 起对外接口文件没有默认规则行，子包可执行目标文件经手动条目归组，供带
// 目录路径断言使用；commands/ 新口径不再默认归类，左栏不再有带目录的旧路径）。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'release-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/commands`, { recursive: true });
  fs.mkdirSync(`${i_PROJECT_ROOT}/subpkg`, { recursive: true });
  const f_SWIFT_MANIFEST = '// swift-tools-version:5.9\nimport PackageDescription\n\nlet package = Package(\n    name: "subpkg",\n    targets: [\n        .executableTarget(name: "app")\n    ]\n)\n';
  fs.writeFileSync(`${i_PROJECT_ROOT}/subpkg/Package.swift`, f_SWIFT_MANIFEST);
  // REQ-20261221-004「项目目录」catalog：手动目录条目把子包归对外接口文件组（对外接口没有
  // 默认规则行）；migratedAt 置位避免首读触发迁移（同 project-dirs-release-diff 夹具口径）。
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
    manual: { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [{ path: 'subpkg', type: 'dir' }] },
  }));
}

// dev 相对 main 的变更：改 package.json（版本号一位数字改动，供字符级高亮配对）、改 README.md、
// 删 CHANGELOG.md、新增子包可执行目标文件 subpkg/Sources/app/main.swift（经 catalog 手动目录
// 条目归对外接口文件组，带目录路径）、新增 commands/release.md（新口径不再默认归类，不入左栏）。
async function f_seedDevChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', `${JSON.stringify({ name: 'release-demo', version: '2.0.2' }, null, 2)}\n`);
  w('subpkg/Sources/app/main.swift', 'print("v2")\n');
  w('commands/release.md', '# release 命令\n');
  w('README.md', '# demo\n\n新版说明\n');
  assert.equal(env.git.i_run(['rm', '--', 'CHANGELOG.md']).status, 0, '夹具应实际删除产品文档');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'commands', 'subpkg']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-016']).status, 0, '夹具应实际提交到 dev');
}

// 打开发布模块并进入清单对比页签，等左右分栏渲染落定（列表已加载、右栏空态提示出现）。
async function f_openDiffPane(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({ seed: f_seedBaseFiles, setup: f_seedDevChanges }),
  });
  await f.page.locator(f_DIFF_TAB).click();
  await f.page.locator('.bld-diff-split').waitFor();
  await f.page.locator('.bld-diff-dd-empty').waitFor();
  return f;
}

// 等右栏差异详情头部出现（点选文件后的异步读取落定窗口）。
async function f_expectDetailHead(f, path) {
  await expect.poll(async () => (await f.page.locator('.bld-diff-dd-head').innerText()).includes(path),
    { message: `右栏详情头部应显示所选文件 ${path}` }).toBe(true);
}

/** 场景：清单对比为左文件列表 + 右差异详情分栏，未选文件时右侧显示提示；文件行只带
 * A / M / D 徽标（不跟「新增 / 修改 / 删除」行内文字），路径目录部分淡色、文件名正常色；
 * 左栏窄右栏宽（约 24%，限 200px～320px）（口径 2 / 3，未选提示）。
 * 输入：【数据】dev 相对 main：改 package.json、改 README.md、删 CHANGELOG.md、新增子包
 * 可执行目标文件 subpkg/Sources/app/main.swift（经 catalog 手动目录条目归对外接口文件组）、新增
 * commands/release.md（REQ-20261216-018 SPEC-09 新口径不再默认归类）；【操作】打开清单对比
 * 页签，读分栏结构、文件行与右栏空态。
 * 预期：左右分栏两列，第一列宽在 200px～320px 之间且明显窄于第二列。
 * 预期 2：右栏显示「选择左侧文件查看差异」提示（没有选中任何文件时不显示差异）。
 * 预期 3：四组分组齐全（SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件，REQ-20261221-004）；
 * 左栏恰好列出 4 个文件（配置 1、产品文档 2、对外接口 1——subpkg/Sources/app/main.swift 经
 * catalog 手动目录条目归类），commands/release.md 未命中任何条目、不出现在左栏；文件按钮带
 * 状态徽标（aria-label 新增 / 修改 / 删除）但按钮文本不含「新增 / 修改 / 删除」行内文字；
 * 含目录的路径有淡色目录段，根目录文件没有。
 * 预期 4：英文界面下空态提示与分组标题翻译为英文（中英文同步）。
 * 单号：REQ-20261216-016（2026-12-17 经 BUG-20261217-004 按 REQ-20261216-018 SPEC-09 修订断言
 * 口径；2026-12-25 经 BUG-20261225-007 按 REQ-20261221-004 四组分组口径同步分组与归类断言）
 */
test('SC-01 左列表右详情布局、徽标去行内文字与目录淡色', async function testDiffSplitLayoutAndBadges(t) {
  const f = await f_openDiffPane(t);
  // 预期 1：两列布局，左栏 200px～320px、右栏更宽
  const cols = await f.page.locator('.bld-diff-split').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  const widths = cols.split(' ').map((px) => Number.parseFloat(px));
  assert.equal(widths.length, 2, `分栏应为两列，实得：${cols}`);
  assert.ok(widths[0] >= 200 && widths[0] <= 320, `左栏宽度应在 200px～320px 之间，实得：${widths[0]}px`);
  assert.ok(widths[1] > widths[0] * 2, `右栏应明显宽于左栏，实得：左 ${widths[0]}px 右 ${widths[1]}px`);
  // 预期 2：未选文件时右栏显示提示
  const emptyText = await f.page.locator('.bld-diff-dd-empty').innerText();
  assert.ok(emptyText.includes('选择左侧文件查看差异'), `右栏空态应显示提示，实得：${emptyText}`);
  // 预期 3：四组分组与文件行徽标（REQ-20261221-004 四组口径：SKILLS 文件 / 配置文件 /
  // 产品使用文档 / 对外接口文件）
  const groupTitles = await f.page.locator('.bld-diff-grp-h span').allInnerTexts();
  assert.deepEqual(groupTitles.filter((s) => !/^（\d+）$/.test(s)), ['SKILLS 文件', '配置文件', '产品使用文档', '对外接口文件'],
    `分组标题应为四组，实得：${JSON.stringify(groupTitles)}`);
  // 新口径（REQ-20261216-018 SPEC-09 + REQ-20261221-004）：左栏恰好列出 4 个文件，commands/
  // 未命中任何条目不再列入
  assert.equal(await f.page.locator('.bld-diff-file').count(), 4, '配置、产品文档与对外接口（手动条目）变更应共列出 4 个文件');
  assert.equal(await f.page.locator('[data-diff-file="commands/release.md"]').count(), 0,
    'commands/ 随写死路径表删除不再默认归类，左栏不得列出 commands/release.md');
  const listed = await f.page.locator('.bld-diff-file').evaluateAll((list) => list.map((el) => el.dataset.diffFile).sort());
  assert.deepEqual(listed, ['CHANGELOG.md', 'README.md', 'package.json', 'subpkg/Sources/app/main.swift'],
    `左栏应恰好列出配置、产品文档与对外接口（手动条目）的 4 个文件，实得：${JSON.stringify(listed)}`);
  const labels = await f.page.locator('.bld-diff-file').evaluateAll((list) => list.map((el) => ({
    path: el.dataset.diffFile,
    label: el.querySelector('.bld-diff-badge')?.getAttribute('aria-label'),
    text: el.innerText,
    hasDir: !!el.querySelector('.bld-diff-dir'),
  })));
  const byPath = Object.fromEntries(labels.map((l) => [l.path, l]));
  assert.equal(byPath['package.json'].label, '修改', 'package.json 徽标 aria-label 应为「修改」');
  assert.equal(byPath['subpkg/Sources/app/main.swift'].label, '新增', 'subpkg/Sources/app/main.swift 徽标 aria-label 应为「新增」');
  assert.equal(byPath['README.md'].label, '修改', 'README.md 徽标 aria-label 应为「修改」');
  assert.equal(byPath['CHANGELOG.md'].label, '删除', 'CHANGELOG.md 徽标 aria-label 应为「删除」');
  for (const l of labels) {
    assert.ok(!l.text.includes('新增') && !l.text.includes('修改') && !l.text.includes('删除'),
      `文件行 ${l.path} 只应带徽标字母，不得跟行内「新增 / 修改 / 删除」文字，实得：${l.text}`);
  }
  assert.equal(byPath['subpkg/Sources/app/main.swift'].hasDir, true, '含目录的路径应有淡色目录段');
  assert.equal(byPath['package.json'].hasDir, false, '根目录文件不应有目录段');
  // 目录段颜色应与文件名颜色不同（目录淡色、文件名正常前景色）
  const colors = await f.page.locator('[data-diff-file="subpkg/Sources/app/main.swift"]').evaluate((el) => ({
    dir: getComputedStyle(el.querySelector('.bld-diff-dir')).color,
    name: getComputedStyle(el.querySelector('.bld-diff-path')).color,
  }));
  assert.notEqual(colors.dir, colors.name, `目录段颜色应淡于文件名颜色，实得：目录 ${colors.dir} 文件名 ${colors.name}`);
  // 预期 4：英文界面下空态提示翻译
  await f.page.locator('#btnLang').click();
  await expect.poll(async () => (await f.page.locator('.bld-diff-dd-empty').innerText()).includes('Select a file on the left'),
    { message: '英文界面下空态提示应翻译为英文' }).toBe(true);
});

/** 场景：点选文件后右栏用语义渲染展示该文件差异：头部带徽标 / 路径 / +N −N 统计，
 * 正文带行号、增删行着色与字符级高亮，不再是 git diff 原文（口径 1）。
 * 输入：【数据】package.json 版本号 1.0.0 → 2.0.2（lite 虚拟 git 的单文件差异按整文件
 * 改写返回，统计与高亮按实际渲染行自洽断言）；【操作】点选左栏 package.json。
 * 预期：右栏头部显示文件路径与 +N −N 统计，N 与正文增 / 删行数一致。
 * 预期 2：正文有增 / 删行（dv-add / dv-del，符号 + / -）且带行号；配对改动行（版本号行）
 * 有字符级高亮（dv-ch），高亮内容含改动后的版本号。
 * 预期 3：差异不再是纯文本 pre（旧形态），正文由 dv-row 结构化行组成。
 * 单号：REQ-20261216-016
 */
test('SC-02 点选文件右栏语义渲染差异', async function testDiffDetailSemanticRender(t) {
  const f = await f_openDiffPane(t);
  // 输入：点选 package.json
  await f.page.locator('[data-diff-file="package.json"]').click();
  await f_expectDetailHead(f, 'package.json');
  await expect.poll(async () => f.page.locator('.bld-diff-dd-body .dv-row').count(),
    { message: '右栏正文应渲染语义差异行' }).toBeGreaterThan(0);
  // 预期 1：头部统计与正文增删行数一致（+N −N）
  const addCount = await f.page.locator('.bld-diff-dd-body .dv-row.dv-add').count();
  const delCount = await f.page.locator('.bld-diff-dd-body .dv-row.dv-del').count();
  assert.ok(addCount > 0 && delCount > 0, `正文应有增删行，实得：增 ${addCount} 删 ${delCount}`);
  const stat = await f.page.locator('.bld-diff-dd-stat').innerText();
  assert.ok(stat.includes(`+${addCount}`) && stat.includes(`−${delCount}`),
    `头部统计应与正文增删行数一致（+${addCount} −${delCount}），实得：${stat}`);
  // 预期 2：增删行着色、行号与字符级高亮（标记列 + / -，两列行号为数字）
  const addSigns = await f.page.locator('.bld-diff-dd-body .dv-row.dv-add .dv-sign').allInnerTexts();
  const delSigns = await f.page.locator('.bld-diff-dd-body .dv-row.dv-del .dv-sign').allInnerTexts();
  for (const s of addSigns) assert.equal(s, '+', `新增行标记应为 +，实得：${s}`);
  for (const s of delSigns) assert.equal(s, '-', `删除行标记应为 -，实得：${s}`);
  // 新增行只有新行号（旧侧为空）、删除行只有旧行号（新侧为空）：每行至少一个数字行号
  const rowNos = await f.page.locator('.bld-diff-dd-body .dv-row.dv-add, .bld-diff-dd-body .dv-row.dv-del')
    .evaluateAll((list) => list.map((el) => Array.from(el.querySelectorAll('.dv-no')).map((cell) => cell.textContent)));
  assert.equal(rowNos.length, addCount + delCount, `增删行数与统计应一致，实得：${JSON.stringify(rowNos)}`);
  for (const cells of rowNos) {
    assert.ok(cells.length === 2, `增删行应有两列行号单元格，实得：${JSON.stringify(cells)}`);
    assert.ok(cells.some((n) => /^\d+$/.test(n)), `每条增删行至少应有一个数字行号，实得：${JSON.stringify(cells)}`);
  }
  assert.equal(await f.page.locator('.bld-diff-dd-body .dv-add .dv-ch').count(), 1, '改动版本号所在新增行应有字符级高亮');
  assert.equal(await f.page.locator('.bld-diff-dd-body .dv-del .dv-ch').count(), 1, '改动版本号所在删除行应有字符级高亮');
  const chText = await f.page.locator('.bld-diff-dd-body .dv-add .dv-ch').innerText();
  assert.ok(chText.includes('2.0.2'), `新增行高亮应含改动后的版本号，实得：${chText}`);
  // 预期 3：不再是 git diff 原文纯文本
  assert.equal(await f.page.locator('.bld-diff-detail pre').count(), 0, '右栏差异不得再以纯文本 pre 展示');
  // 选中态：点过的文件按钮 aria-selected=true
  assert.equal(await f.page.locator('[data-diff-file="package.json"]').getAttribute('aria-selected'), 'true',
    '点选后的文件应处于选中态');
});

/** 场景：分组头可折叠 / 展开；点选另一文件切换右栏详情；再点已选中文件保持选中不收起。
 * 输入：【数据】同前四文件变更；【操作】折叠 / 展开产品文档分组，切换点选 README.md，
 * 再重复点选 README.md。
 * 预期：折叠后分组 aria-expanded=false 且组内文件不再展示；展开后恢复。
 * 预期 2：右栏详情切到 README.md，原选中文件取消选中。
 * 预期 3：重复点选已选中文件仍保持选中（右栏不回到空态提示）。
 * 单号：REQ-20261216-016
 */
test('SC-03 分组折叠与切换选中文件', async function testDiffGroupCollapseAndSelection(t) {
  const f = await f_openDiffPane(t);
  // 预期 1：折叠产品文档分组
  await f.page.locator('[data-diff-grp="docs"]').click();
  const grp = f.page.locator('[data-diff-grp="docs"]').locator('..');
  assert.equal(await grp.getAttribute('aria-expanded'), 'false', '折叠后分组应为收起态');
  assert.equal(await f.page.locator('[data-diff-file="README.md"]').count(), 0, '折叠后组内文件应不再展示');
  await f.page.locator('[data-diff-grp="docs"]').click();
  assert.equal(await grp.getAttribute('aria-expanded'), 'true', '再点后分组应展开');
  assert.equal(await f.page.locator('[data-diff-file="README.md"]').count(), 1, '展开后组内文件恢复展示');
  // 预期 2：切换选中到 README.md
  await f.page.locator('[data-diff-file="README.md"]').click();
  await f_expectDetailHead(f, 'README.md');
  assert.equal(await f.page.locator('[data-diff-file="README.md"]').getAttribute('aria-selected'), 'true', '新选文件应为选中态');
  assert.equal(await f.page.locator('[data-diff-file="package.json"]').getAttribute('aria-selected'), 'false', '原选中文件应取消选中');
  // 预期 3：重复点选已选中文件保持选中
  await f.page.locator('[data-diff-file="README.md"]').click();
  assert.equal(await f.page.locator('[data-diff-file="README.md"]').getAttribute('aria-selected'), 'true', '重复点选应保持选中');
  assert.equal(await f.page.locator('.bld-diff-dd-empty').count(), 0, '右栏不应回到空态提示');
});

/** 场景：右栏差异读取失败时显示错误与「重试」，恢复后重试成功渲染差异。
 * 输入：【数据】同前四文件变更；【操作】先正常进入清单对比，再对单文件差异接口注入 500
 * 故障后点选 package.json，观察错误态；移除故障后点「重试」。
 * 预期：故障期间右栏显示「差异读取失败」与重试按钮（不冒充无差异、不白屏）。
 * 预期 2：移除故障点「重试」后右栏正常渲染该文件差异。
 * 单号：REQ-20261216-016
 */
test('SC-04 差异读取失败显示错误与重试恢复', async function testDiffDetailErrorAndRetry(t) {
  const f = await f_openDiffPane(t);
  // 输入：注入 500 故障后点选 package.json
  const remove = f.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', status: 500, body: { error: '注入的差异读取失败' } });
  t.after(remove);
  await f.page.locator('[data-diff-file="package.json"]').click();
  await f.page.locator('.bld-diff-dd-err').waitFor();
  // 预期 1：错误态带原因与重试按钮
  const err = await f.page.locator('.bld-diff-dd-err').innerText();
  assert.ok(err.includes('差异读取失败') && err.includes('注入的差异读取失败'), `右栏应显示读取失败原因，实得：${err}`);
  assert.equal(await f.page.locator('[data-diff-retry-file]').count(), 1, '错误态应有「重试」按钮');
  // 输入：移除故障后点「重试」
  remove();
  await f.page.locator('[data-diff-retry-file]').click();
  await f_expectDetailHead(f, 'package.json');
  // 预期 2：重试后正常渲染差异
  await expect.poll(async () => f.page.locator('.bld-diff-dd-body .dv-row').count(),
    { message: '重试成功后右栏应渲染语义差异行' }).toBeGreaterThan(0);
  assert.equal(await f.page.locator('.bld-diff-dd-err').count(), 0, '重试成功后错误条应消失');
});
