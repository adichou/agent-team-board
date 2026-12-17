// REQ-20261216-018 清单对比手动补充（页面契约）：真实页面与生产前后端的黑盒用例，经 lite 链
// 装配（spawn atb serve + 共享浏览器）。覆盖：页签右上「添加文件」与面板两步添加（SPEC-05）、
// 分组旁「＋」预选分类（SPEC-05）、补充标记与行上「移出」（SPEC-07）、未识别技术栈提示
//（SPEC-08）、面板空态与手填路径的「仓库中暂无此路径」标注（SPEC-05 / 异常流程）。
// 实现前红灯：清单对比页签没有「添加文件」入口、没有补充标记与移出按钮、没有未识别提示。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 读整个构建视图文本（页签与面板文案都在其中）。
async function f_viewText(f) {
  return f.page.locator('#buildView').innerText();
}

// 等视图文本包含指定片段（点击后的异步渲染与清单对比加载落定窗口）。
async function f_expectViewText(f, fragment, message) {
  await expect.poll(async () => (await f_viewText(f)).includes(fragment), { message }).toBe(true);
}

// 打开指定版本的清单对比页签（等「添加文件」入口出现，即清单对比数据已加载）。
async function f_openDiffTab(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await f.page.locator('[data-diff-addopen]').waitFor();
}

// 经生产接口把当前所有未归类候选补进指定分类：创建版本计划会自动创建「发布检查需求」，其
// 条目文档随系统提交进入 dev（REQ-20260927-001），默认未归类、如实出现在候选里；与本单无关
// 的场景先全部补充归类，避免候选清单被这些路径占满。
async function f_declareAllExtra(f, category = 'config') {
  const origin = new URL(f.page.url()).origin;
  const project = encodeURIComponent(i_PROJECT_ROOT);
  const state = await (await f.page.request.get(`${origin}/api/build/state?project=${project}`)).json();
  const found = (state.versions || []).find((v) => v.version === '2.0.2');
  const data = await (await f.page.request.get(`${origin}/api/build/release-diff?id=${encodeURIComponent(found.id)}&project=${project}`)).json();
  const paths = (data.extra || []).map((x) => x.path);
  if (paths.length) {
    const res = await f.page.request.post(`${origin}/api/build/release-diff/declare?project=${project}`, { data: { paths, category } });
    assert.equal(res.status(), 200, `候选归类应成功，实得：${res.status()}`);
  }
  return paths;
}

// JS 项目通用基线：根清单 + 产品文档（写入 seed，随基线提交进 main 与 dev）。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'add-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

/** 场景：页签右上「添加文件」打开面板，勾选未归类文件并指定分类后立即出现在对应分组（SPEC-05）。
 * 输入：【数据】JS 项目，dev 相对 main 新增 tools/gen-docs.mjs（默认规则未归类）；
 * 【操作】打开清单对比 → 点「添加文件」→ 勾选 tools/gen-docs.mjs → 选「产品文档变更」→ 点「添加」。
 * 预期 1：面板打开后列出未归类候选 tools/gen-docs.mjs，分类单选含三组。
 * 预期 2：添加后该文件出现在产品文档变更分组并带「补充」标记；面板收起。
 * 单号：REQ-20261216-018
 */
test('SC-14 添加文件面板勾选候选并添加到指定分组', async function testAddPanelAddsCheckedFile(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed: f_seedJsBase,
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen-docs.mjs`, 'export const gen = 2;\n');
        assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  await f_openDiffTab(f);
  // 预期 1：面板列出未归类候选与三组分类单选
  await f.page.locator('[data-diff-addopen]').click();
  const panel = f.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel, '点「添加文件」后应出现添加面板').toBeVisible();
  await expect(panel.locator('[data-diff-add-file="tools/gen-docs.mjs"]'), '候选列表应列出 tools/gen-docs.mjs').toHaveCount(1);
  assert.equal(await panel.locator('[name="bldDiffAddCat"]').count(), 3, '面板应提供三个分类单选');
  // 输入：勾选候选、选「产品文档变更」、点「添加」
  await panel.locator('[data-diff-add-file="tools/gen-docs.mjs"]').check();
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await panel.locator('[data-diff-add-go]').click();
  // 预期 2：添加后行进产品文档分组并带「补充」标记与「移出」按钮，面板收起
  await expect(f.page.locator('.bld-diff-manual'), '添加后左栏应出现「补充」标记').toHaveText('补充');
  assert.equal(await f.page.locator('[data-diff-remove]').count(), 1, '补充行应带「移出」按钮');
  await expect(panel, '添加成功后面板应收起').toHaveCount(0);
});

/** 场景：分组标题旁「＋」进入面板时分类预选为该组（SPEC-05）。
 * 输入：【数据】同上（有未归类候选）；【操作】点公开接口变更分组旁的「＋」读单选状态。
 * 预期：面板打开且「公开接口变更」单选已选中。
 * 单号：REQ-20261216-018
 */
test('SC-15 分组旁加号预选该组分类', async function testGroupPlusPreselectsCategory(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed: f_seedJsBase,
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen-docs.mjs`, 'export const gen = 2;\n');
        assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  await f_openDiffTab(f);
  await f.page.locator('[data-diff-addgroup="api"]').click();
  const panel = f.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel, '点分组旁「＋」后应出现添加面板').toBeVisible();
  await expect(panel.locator('[name="bldDiffAddCat"][value="api"]'), '分类应预选为该组').toBeChecked();
  await expect(panel.locator('[name="bldDiffAddCat"][value="config"]'), '其余分类不应被选中').not.toBeChecked();
});

/** 场景：手动补充的行带「补充」标记与所属分类悬停说明，行上「移出」后回到默认归类（SPEC-07）。
 * 输入：【数据】JS 项目，dev 相对 main 新增 tools/gen.mjs；【操作】先经接口把 tools/gen.mjs
 * 补充为公开接口，打开清单对比读标记，再点行上「移出」。
 * 预期 1：该行在公开接口变更分组里带「补充」标记，悬停说明为「手动添加 · 公开接口变更」。
 * 预期 2：点「移出」后该行消失（不再出现在任何分组）。
 * 单号：REQ-20261216-018
 */
test('SC-16 补充标记悬停说明与行上移出', async function testManualMarkAndRemove(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed: f_seedJsBase,
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen.mjs`, 'export const gen = 2;\n');
        assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  // 输入：先把 tools/gen.mjs 补充为公开接口（走生产接口，等价页面添加的落盘结果）
  const origin = new URL(f.page.url()).origin;
  const project = encodeURIComponent(i_PROJECT_ROOT);
  const declared = await f.page.request.post(`${origin}/api/build/release-diff/declare?project=${project}`, { data: { paths: ['tools/gen.mjs'], category: 'api' } });
  assert.equal(declared.status(), 200, `补充声明应成功，实得：${declared.status()}`);
  await f_openDiffTab(f);
  // 预期 1：补充行带标记与悬停说明
  const mark = f.page.locator('.bld-diff-manual');
  await expect(mark, '补充行应带「补充」标记').toHaveText('补充');
  await expect(mark, '悬停说明应为 手动添加 · 所属分类').toHaveAttribute('title', '手动添加 · 公开接口变更');
  // 输入：点行上「移出」
  await f.page.locator('[data-diff-remove]').click();
  // 预期 2：移出后行消失（回默认归类，不再列出）
  await expect(f.page.locator('.bld-diff-manual'), '移出后「补充」标记应消失').toHaveCount(0);
  await expect(f.page.locator('[data-diff-remove]'), '移出后行上不应再有「移出」按钮').toHaveCount(0);
});

/** 场景：识别不到项目配置文件时页签顶部如实提示（SPEC-08）。
 * 输入：【数据】项目里没有 package.json 与 Package.swift，dev 相对 main 改 README.md；
 * 【操作】打开清单对比读提示与面板候选。
 * 预期 1：页签顶部出现「未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件
 * 只列出你手动添加的。」（BUG-20261217-024 修订后文案）。
 * 预期 2：面板候选列出 README.md（默认规则未归类，等待手动补充）。
 * 单号：REQ-20261216-018
 */
test('SC-17 未识别技术栈时页签顶部提示', async function testUnknownStackHintShown(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(fs) {
        fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
      },
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n新版说明\n');
        assert.equal(env.git.i_run(['add', '--', 'README.md']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'docs: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  await f_openDiffTab(f);
  // 预期 1：顶部提示
  await f_expectViewText(f, '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。', '未识别技术栈时应显示提示（BUG-20261217-024 修订后口径）');
  // 预期 2：面板候选列出未归类的 README.md
  await f.page.locator('[data-diff-addopen]').click();
  const panel = f.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel.locator('[data-diff-add-file="README.md"]'), '候选应列出未归类的 README').toHaveCount(1);
});

/** 场景：没有未归类文件时面板显示空态，手填路径添加后进历史并标注仓库中暂无此路径（SPEC-05 / 异常流程）。
 * 输入：【数据】JS 项目，dev 相对 main 只改 package.json（默认规则已归类）；
 * 【操作】打开面板 → 手填 docs/manual.md 选「产品文档变更」添加 → 再次打开面板读历史。
 * 预期 1：面板列表位置显示「本次变更的文件都已归类」，保留手填输入框。
 * 预期 2：添加后面板收起、三组不出现 docs/manual.md（本次没有该文件变更）；再开面板时历史里
 * 有 docs/manual.md（产品文档变更）并标注「仓库中暂无此路径」。
 * 单号：REQ-20261216-018
 */
test('SC-18 面板空态与手填路径的未入库标注', async function testEmptyStateAndManualInput(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed: f_seedJsBase,
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'add-demo', version: '2.0.2' }, null, 2)}\n`);
        assert.equal(env.git.i_run(['add', '--', 'package.json']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  // 输入：先把自动创建的发布检查需求文档等无关候选归类（见 f_declareAllExtra），让面板进入空态；
  // 归类须在打开页签前完成——页签首次加载才会带上最新候选
  await f_declareAllExtra(f);
  await f_openDiffTab(f);
  await f.page.locator('[data-diff-addopen]').click();
  const panel = f.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel, '点「添加文件」后应出现添加面板').toBeVisible();
  await expect(panel.locator('[data-diff-add-file]'), '无未归类文件时候选列表应为空').toHaveCount(0);
  await f_expectViewText(f, '本次变更的文件都已归类', '无未归类文件时应显示空态文案');
  // 输入：手填路径并添加
  await panel.locator('#bldDiffAddManual').fill('docs/manual.md');
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await panel.locator('[data-diff-add-go]').click();
  await expect(panel, '添加成功后面板应收起').toHaveCount(0);
  assert.ok(!(await f_viewText(f)).includes('docs/manual.md'), '本次无变更的手填路径不得出现在三组里');
  // 预期 2：再开面板时历史带分类与「仓库中暂无此路径」标注
  await f.page.locator('[data-diff-addopen]').click();
  await f_expectViewText(f, 'docs/manual.md', '历史列表应显示补充过的路径');
  await f_expectViewText(f, '仓库中暂无此路径', '仓库里不存在的补充路径应如实标注');
  await f_expectViewText(f, '已添加（跨版本沿用）：', '历史列表应有跨版本沿用说明');
});
