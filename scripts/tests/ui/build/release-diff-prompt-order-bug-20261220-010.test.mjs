// BUG-20261220-010 清单对比页首按钮顺序：真实页面与生产前后端的黑盒用例，经 lite 链装配
// （spawn atb serve + 共享浏览器）。覆盖：清单对比数据就绪后，页首一行「复制分析提示词」
// 按钮应在「添加文件」按钮左边（README EXPECT-01）——比较两按钮的水平几何位置
// （提示词按钮可点击区域右边缘不越过添加文件左边缘）。按钮功能、禁用态与只读锁等既有
// 行为由 release-diff-prompt-ui-req-20261216-017 等既有用例守护，本文件不重复登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = { ...i_VERSION, id: 'BLD-20261216-001', version: '2.0.3', name: '示例版本', items: [{ itemId: 'REQ-20261210-001', title: '示例需求条目' }] };
// 双分支共有基线（与 release-diff-prompt-ui 夹具同形）。公开接口经 package.json 的
// bin / exports 声明参与识别（REQ-20261216-018 SPEC-03 口径），保证三类不全为空。
const f_PKG_FIELDS = { name: 'release-demo', bin: { cli: 'bin/cli' }, exports: { '.': './dist/index.js' } };
function f_pkg(fields) {
  return `${JSON.stringify({ ...f_PKG_FIELDS, ...fields }, null, 2)}\n`;
}
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_pkg({ version: '1.0.0' }));
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/bin/cli`, '#!/usr/bin/env node\nconsole.log("v1");\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
}

// dev 相对 main 的发布相关变更（配置 / 接口 / 文档各一枚以上，三类不全空）。
async function f_setupShippedChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', f_pkg({ version: '2.0.3' }));
  w('bin/cli', '#!/usr/bin/env node\nconsole.log("v2");\n');
  w('dist/index.js', 'export default 2;\n');
  w('README.md', '# demo\n\n新版说明\n');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'bin', 'dist']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261220-010']).status, 0, '夹具应实际提交到 dev');
}

// 打开发布模块并切到清单对比页签，等对比数据就绪（「添加文件」按钮随就绪态渲染，结构性
// 就绪信号）后返回两个按钮的定位器。
async function f_openDiffTab(t) {
  const f = await i_openBuild(t, {
    versions: [f_VERSION],
    ...i_boardData({ seed: f_seedBaseFiles, setup: f_setupShippedChanges }),
  });
  await f.page.locator('#buildView .rel-detail').waitFor(); // 详情区就绪（等 loading 态结束，避免竞态）
  await f.page.locator('[data-step="diff"]').click();
  await f.page.locator('[data-diff-addopen]').waitFor({ timeout: 15_000 });
  return {
    ...f,
    promptBtn: f.page.locator('[data-diff-prompt]'),
    addBtn: f.page.locator('[data-diff-addopen]'),
  };
}

/** 场景：清单对比数据就绪且三类不全空时，页首「复制分析提示词」按钮在「添加文件」按钮左边（EXPECT-01）。
 * 输入：【数据】dev 相对 main 有配置 / 接口 / 文档三类变更；【操作】打开清单对比页签，等对比数据就绪后读两个按钮的水平位置。
 * 预期：「复制分析提示词」按钮的可点击区域右边缘不越过「添加文件」按钮左边缘（含间隙不重叠）。
 * 实现前红灯：现状页首拼接顺序是「添加文件 → 复制分析提示词」，位置断言不成立。
 * 单号：BUG-20261220-010
 */
test('SC-01 复制分析提示词按钮在添加文件按钮左边', async function testDiffPromptButtonSitsLeftOfAddFiles(t) {
  const f = await f_openDiffTab(t);
  // 预期 0（基线）：两按钮都存在且提示词按钮可用（三类不全空）
  assert.equal(await f.promptBtn.count(), 1, '清单对比页签应有「复制分析提示词」按钮');
  assert.equal(await f.addBtn.count(), 1, '清单对比页签就绪后应有「添加文件」按钮');
  // 输入：读取两按钮几何位置
  const promptBox = await f.promptBtn.boundingBox();
  const addBox = await f.addBtn.boundingBox();
  // 预期：提示词按钮右边缘不越过添加文件左边缘
  assert.ok(
    promptBox && addBox && promptBox.x + promptBox.width <= addBox.x,
    `「复制分析提示词」应整体位于「添加文件」左侧：提示词右边缘 ${promptBox ? promptBox.x + promptBox.width : '未知'} 应不超过添加文件左边缘 ${addBox ? addBox.x : '未知'}`,
  );
});
