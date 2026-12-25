// REQ-20261221-004 红灯用例：代码检视报告读取「项目目录」（SPEC-07 / SPEC-08 / SPEC-05）。
// 五检查项映射（测试代码 / SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件），未命中条目
// 的文件按现有规则归类、需求说明文档变更不受影响；设置保存后检视读到新条目；任务设置旧
// testing.testDirs 在 catalog 存在后不再作为测试目录来源。真实页面黑盒：内存 Git 关联提交 +
// 真实「代码检视」生成管线；catalog 以装配期初始条件预置或经设置面板写入。检视今天不读
// catalog，登记用例当前红灯是预期（首个失败点为 ERR_ASSERTION 断言，非加载或等待错误）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;

// 私有：在内存仓库写入文件并提交（主题含单号才进关联提交），返回短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  assert.equal(git.i_run(['add', '--', ...entries.map(([file]) => file)]).status, 0, '暂存应成功');
  assert.equal(git.i_run(['commit', '-m', subject]).status, 0, '提交应成功');
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

// 私有：读落盘 dev-changes.md。
function f_report(f, item) {
  return f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
}

// 私有：解析报告内的界面数据围栏（dev-changes-json）。
function f_payload(f, item) {
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(f_report(f, item))[1]);
}

// 私有：点基本信息「代码检视」，等生成结束且摘要区出现报告行。
async function f_generate(f) {
  const button = f.page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(f.page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（确认待测试档位 → 点开条目 → 生成）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f);
}

// 私有：项目基线（根清单）+ 预置 catalog（migratedAt 置位避免触发迁移）。
function f_seedBase(fs, manual) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"dirs-review-demo","version":"1.0.0"}');
  if (manual) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
    fs.writeFileSync(f_CATALOG_FILE, JSON.stringify({
      version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z', manual,
    }));
  }
}

/** 场景：五检查项映射——命中测试代码 / SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件
 * 条目的变更文件归入对应检查项；同时未命中条目的文件按现有规则归类、条目 README 仍归需求
 * 说明文档变更。
 * 输入：【数据】预置 catalog（tests 目录 my-tests、skills 目录 skills-ext、config 文件
 * cfg/extra.ini、docs 文件 docs/manual.md、api 文件 api/iface.json），条目关联一笔提交触碰
 * 上述文件与未命中条目的 scripts/lib/gen.mjs（新增导出）、条目 README；【界面】生成检视报告。
 * 预期：载荷新增 skills 数组且含 skills-ext/g.md（红灯：检视尚无 SKILLS 检查项）；my-tests/
 * a.test.mjs 在测试用例变更、cfg/extra.ini 在配置变更、docs/manual.md 在产品文档变更、
 * api/iface.json 在公开接口变更（手动条目优先于共享配置扩展名的配置归类）；落盘报告含
 * 「## SKILLS 文件变更」小节；scripts/lib/gen.mjs 按现有规则在公开接口变更、条目 README 在
 * 需求说明文档变更。
 * 单号：REQ-20261221-004（SPEC-07）
 */
test('SC-12 检视五检查项按条目映射且未命中走现有规则', async function testReviewFiveCategoryMapping(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed: (fs) => f_seedBase(fs, {
      allCode: [], build: [], ui: [],
      tests: [{ path: 'my-tests', type: 'dir' }],
      skills: [{ path: 'skills-ext', type: 'dir' }],
      config: [{ path: 'cfg/extra.ini', type: 'file' }],
      docs: [{ path: 'docs/manual.md', type: 'file' }],
      api: [{ path: 'api/iface.json', type: 'file' }],
    }),
  }));
  const short = f_commit(f, `feat: 项目目录映射夹具 ${a.id}`, {
    'my-tests/a.test.mjs': "import { test } from 'node:test';\ntest('x', () => {});\n",
    'skills-ext/g.md': '# 技能\n',
    'cfg/extra.ini': 'k=1\n',
    'docs/manual.md': '# 手册\n',
    'api/iface.json': '{ "openapi": "3.0" }\n',
    'scripts/lib/gen.mjs': 'export const gen = 1;\n',
    [`agent-team-board/data/requirements/${a.id}/README.md`]: `# ${a.id}\n\n映射夹具说明\n`,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：目标文件确实进了本单关联提交。
  assert.equal(f.environment.git.i_isCommitted('skills-ext/g.md'), true, '输入事实：skills-ext/g.md 应已在提交树中');
  const payload = f_payload(f, a);
  // 预期 1（红灯门）：载荷应有 skills 数组承载 SKILLS 文件变更检查项
  assert.ok(Array.isArray(payload.skills), `检视载荷应有 skills 数组（SKILLS 文件变更检查项，红灯：尚未实现），实得键：${JSON.stringify(Object.keys(payload))}`);
  assert.ok(payload.skills.some((c) => c.path === 'skills-ext/g.md'), `SKILLS 文件变更应含 skills-ext/g.md，实得：${JSON.stringify(payload.skills.map((c) => c.path))}`);
  // 预期 2：其余四类条目命中的文件各归其检查项
  assert.ok(payload.tests.some((c) => c.path === 'my-tests/a.test.mjs'), `测试用例变更应含 my-tests/a.test.mjs，实得：${JSON.stringify(payload.tests.map((c) => c.path))}`);
  assert.ok(payload.config.some((c) => c.path === 'cfg/extra.ini'), `配置变更应含 cfg/extra.ini，实得：${JSON.stringify(payload.config.map((c) => c.path))}`);
  assert.ok(payload.productDocs.some((c) => c.path === 'docs/manual.md'), `产品文档变更应含 docs/manual.md，实得：${JSON.stringify(payload.productDocs.map((c) => c.path))}`);
  assert.ok(payload.api.some((c) => c.path === 'api/iface.json'), `公开接口变更应含 api/iface.json（手动条目优先于配置扩展名），实得：${JSON.stringify(payload.api.map((c) => c.path))}`);
  // 预期 3：未命中条目的文件按现有规则、需求说明文档变更不受影响
  assert.ok(payload.api.some((c) => c.path === 'scripts/lib/gen.mjs'), `未命中的新增导出文件应按现有规则归公开接口变更，实得：${JSON.stringify(payload.api.map((c) => c.path))}`);
  assert.ok(payload.docs.some((c) => c.path.endsWith(`${a.id}/README.md`)), `条目 README 应归需求说明文档变更（该笔提交 ${short}），实得：${JSON.stringify(payload.docs.map((c) => c.path))}`);
  // 预期 4：落盘报告含 SKILLS 文件变更小节
  assert.ok(/## SKILLS 文件变更\n/.test(f_report(f, a)), '落盘报告应有「## SKILLS 文件变更」小节');
});

/** 场景：SPEC-08 设置 → 检视方向——设置面板添加手动条目保存后，随后生成的检视报告按新条目
 * 分类（catalog 存在时旧声明存储不再参与）。
 * 输入：【数据】条目开发中，dev 一笔提交新增 tools/gen2.mjs（未命中任何条目，按现有规则归
 * 其它代码）；【界面】设置 → 项目目录按文件把 tools/gen2.mjs 添加为对外接口文件并保存 →
 * 回需求视图生成检视报告。
 * 预期：保存后 catalog 手动条目落盘；检视载荷公开接口变更含 tools/gen2.mjs（保存即生效）。
 * 单号：REQ-20261221-004（SPEC-07 / SPEC-08）
 */
test('SC-13 设置保存后检视按新条目分类', async function testReviewReadsSavedEntries(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed: (fs) => f_seedBase(fs, null),
  }));
  f_commit(f, `feat: 新增脚本 ${a.id}`, { 'tools/gen2.mjs': 'export const gen2 = 2;\n' });
  // 输入：设置面板把 tools/gen2.mjs 添加为对外接口文件（红灯口径：面板未实现，导航即时断言先失败）
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '任务流程', exact: true }), '设置左栏应渲染就绪').toBeVisible();
  const navDirs = nav.getByRole('button', { name: '项目目录', exact: true });
  assert.equal(await navDirs.count(), 1, '设置左栏应出现「项目目录」导航（REQ-20261221-004 SPEC-01，红灯）');
  await navDirs.click();
  const panel = f.page.locator('#settings-dirs');
  assert.equal(await panel.count(), 1, '应存在「项目目录」面板容器（红灯）');
  await panel.locator('[data-pd-row="api"] [data-pd-add="api"]').click();
  const dialog = panel.locator('[role="dialog"]');
  await dialog.locator('#pdAddInput').fill('tools/gen2.mjs');
  await dialog.locator('[data-pd-add-confirm]').click();
  await panel.locator('#pdSave').click();
  await expect(panel.locator('#pdStatus'), '保存应成功').toHaveText('已保存');
  const stored = JSON.parse(f.environment.fs.readTextFile(f_CATALOG_FILE));
  assert.deepEqual(stored.manual.api, [{ path: 'tools/gen2.mjs', type: 'file' }], 'catalog 应落盘对外接口手动条目');
  // 预期：回需求视图生成检视报告，公开接口变更按新条目包含该文件
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f_review(f, a);
  const payload = f_payload(f, a);
  assert.ok(payload.api.some((c) => c.path === 'tools/gen2.mjs'), `保存后检视公开接口变更应含 tools/gen2.mjs，实得：${JSON.stringify(payload.api.map((c) => c.path))}`);
});

/** 场景：SPEC-05 测试目录来源切换——catalog 存在后（迁移完成形态），任务设置旧 testing.testDirs
 * 不再作为测试目录来源，找测试只认「测试代码」目录条目。
 * 输入：【数据】catalog 存在且测试代码含 seeded/tests 目录条目；任务设置 testing.testDirs 仍留
 * 旧值 custom/tests；条目关联一笔提交同时新增 seeded/tests/x.test.mjs 与 custom/tests/y.test.mjs；
 * 【界面】生成检视报告。
 * 预期：seeded/tests/x.test.mjs 归测试用例变更（catalog 条目生效）；custom/tests/y.test.mjs 不再
 * 归测试用例变更（旧设置字段失效，落其它代码变更）。
 * 单号：REQ-20261221-004（SPEC-05 / SPEC-08）
 */
test('SC-14 旧任务设置测试目录不再是来源', async function testLegacyTestDirsNotASource(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(fs) {
      f_seedBase(fs, {
        allCode: [], build: [], ui: [], skills: [], config: [], docs: [], api: [],
        tests: [{ path: 'seeded/tests', type: 'dir' }],
      });
      fs.mkdirSync(`${i_BOARD_ROOT}/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/tasks/settings.json`, JSON.stringify({ testing: { testDirs: ['custom/tests'] } }));
    },
  }));
  f_commit(f, `feat: 测试目录来源夹具 ${a.id}`, {
    'seeded/tests/x.test.mjs': "import { test } from 'node:test';\ntest('x', () => {});\n",
    'custom/tests/y.test.mjs': "import { test } from 'node:test';\ntest('y', () => {});\n",
  });
  await f_review(f, a);
  const payload = f_payload(f, a);
  // 预期 1：catalog 测试代码条目生效（红灯：检视/测试目录解析今天仍读任务设置）
  assert.ok(payload.tests.some((c) => c.path === 'seeded/tests/x.test.mjs'), `测试用例变更应含 catalog 条目下的 seeded/tests/x.test.mjs，实得：${JSON.stringify(payload.tests.map((c) => c.path))}`);
  // 预期 2：旧任务设置字段失效——custom/tests/y.test.mjs 不再归测试用例变更（未命中条目且非
  // 生产源码，按现行「其它代码变更不出现在检视报告」口径整笔不进载荷）
  assert.ok(!payload.tests.some((c) => c.path === 'custom/tests/y.test.mjs'), `旧 testing.testDirs 不应再作为来源（custom/tests/y.test.mjs 不应进测试用例变更），实得：${JSON.stringify(payload.tests.map((c) => c.path))}`);
});
