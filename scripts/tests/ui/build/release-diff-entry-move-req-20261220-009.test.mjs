// REQ-20261220-009 红灯用例：清单对比页签撤掉添加入口（页签右上「添加文件」与分组旁「＋」），
// 保留只读展示（补充标记）与行上「移出」。真实页面黑盒：lite 装配 + 内存 Git；声明以装配期
// 初始条件预置（不是业务结果预置）。页签添加入口今天仍存在，登记用例当前红灯是预期。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_DECLARES_FILE = `${i_BOARD_ROOT}/runtime/builds/release-diff-declares.json`;

// JS 项目基线 + dev 侧一个未归类文件；声明以装配期初始条件预置为公开接口变更。
async function f_openDiffWithDeclare(t) {
  return i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(fs) {
        fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"entry-move-demo","version":"1.0.0"}');
        fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
        fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds`, { recursive: true });
        fs.writeFileSync(f_DECLARES_FILE, JSON.stringify({ updatedAt: '2026-12-20T00:00:00.000Z', files: { 'tools/gen.mjs': { category: 'api', addedAt: '2026-12-20T00:00:00.000Z' } } }));
      },
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen.mjs`, 'export const gen = 1;\n');
        assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布变更 REQ-20261220-009']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
}

// 独立读取声明存储；未落盘返回 null。
function f_readDeclares(f) {
  try { return JSON.parse(f.environment.fs.readTextFile(f_DECLARES_FILE)); } catch { return null; }
}

/** 场景：清单对比页签不再提供任何添加入口，只保留只读展示与行上「移出」。
 * 输入：【数据】JS 项目，dev 相对 main 新增 tools/gen.mjs 且已预置为公开接口变更的声明；
 * 【操作】打开发布 → 版本 → 清单对比页签，清点添加入口并点行上「移出」。
 * 预期 1：页签内无「添加文件」按钮、无分组旁「＋」、无添加面板。
 * 预期 2：补充行保留「补充」标记与「移出」按钮；点移出后行回到默认归类（补充标记消失），
 *         声明存储中该路径被删除（独立事实）。
 * 单号：REQ-20261220-009（SPEC-02）
 */
test('SC-06 页签撤掉添加入口且移出保留', async function testDiffTabEntriesRemoved(t) {
  const f = await f_openDiffWithDeclare(t);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await expect(f.page.locator('.bld-diff-grp').first(), '清单对比分组应随数据加载渲染').toBeVisible();
  // 预期 1：添加入口全部撤掉（设置模块成为唯一添加入口）
  assert.equal(await f.page.locator('[data-diff-addopen]').count(), 0, '页签不应再有「添加文件」按钮');
  assert.equal(await f.page.locator('[data-diff-addgroup]').count(), 0, '分组旁不应再有「＋」入口');
  assert.equal(await f.page.locator('[aria-label="添加文件到清单"]').count(), 0, '页签不应再有添加面板');
  // 预期 2：只读展示与移出保留，移出后声明删除
  await expect(f.page.locator('.bld-diff-manual'), '补充行应保留「补充」标记').toHaveText('补充');
  assert.equal(await f.page.locator('[data-diff-remove]').count(), 1, '补充行应保留「移出」按钮');
  assert.equal(f_readDeclares(f).files['tools/gen.mjs']?.category, 'api', '移出前声明应仍在存储中');
  await f.page.locator('[data-diff-remove]').click();
  await expect(f.page.locator('.bld-diff-manual'), '移出后补充标记应消失').toHaveCount(0);
  const stored = f_readDeclares(f);
  const leftover = stored ? Object.keys(stored.files || {}) : [];
  assert.ok(!leftover.includes('tools/gen.mjs'), `移出后声明存储不应再含 tools/gen.mjs，实得：${JSON.stringify(leftover)}`);
});
