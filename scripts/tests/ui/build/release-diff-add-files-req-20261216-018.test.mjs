// REQ-20261216-018 清单对比手动补充（页面契约）：真实页面与生产前后端的黑盒用例，经 lite 链
// 装配（spawn atb serve + 共享浏览器）。REQ-20261220-009 SPEC-02 反转了「只在清单对比页面
// 提供」：页签添加入口（「添加文件」/ 分组旁「＋」/ 面板）撤除、迁设置模块，本文件相应修订——
// SC-14 / SC-15 / SC-18（面板添加、分组「＋」预选、空态与未入库标注）已迁移删除，能力由
// REQ-20261220-009 的设置分区用例接替；本文件保留行为不变的补充标记与行上「移出」（SPEC-07）
// 与未识别技术栈页签提示（SPEC-08）。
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

// 打开指定版本的清单对比页签（等分组容器出现，即清单对比数据已加载；REQ-20261220-009 起页签
// 不再有「添加文件」按钮可作锚点）。
async function f_openDiffTab(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await expect(f.page.locator('.bld-diff-grp').first(), '清单对比分组应随数据加载渲染').toBeVisible();
}

// JS 项目通用基线：根清单 + 产品文档（写入 seed，随基线提交进 main 与 dev）。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'add-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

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
 * 【操作】打开清单对比读提示。
 * 预期：页签顶部提示未识别到项目清单文件（前缀断言；REQ-20261220-009 SPEC-02 起页签说明
 * 改为指向设置分区，后半句措辞由该单规格决定，不再整句断言）。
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
  // 预期：顶部提示（前缀；候选展示已随添加入口迁到设置分区，由 REQ-20261220-009 用例接替）
  await f_expectViewText(f, '未识别到项目清单文件', '未识别技术栈时应显示提示');
  assert.ok((await f_viewText(f)).includes('未识别到项目清单文件'), '未识别技术栈时页签顶部应显示未识别提示');
});
