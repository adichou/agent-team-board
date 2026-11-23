// 站点模块导航与 CI 回退契约浏览器功能用例：真实看板页面渲染的模块导航收敛为
// 需求/发布/任务/命令 + 末位设置（讨论/文件/营销/发布入口暂态隐藏、全局入口移至顶栏），
// 且无 CI 模块残留页面面（REQ-20260908-004 回退 CI 看板）；CI 专属文件/源码/路由的
// absence 契约以 node 断言随附（同单静态回归，不经页面）。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import liteFs from 'litenvi-node/lite-fs.mjs';
const { existsSync, readFileSync } = liteFs;
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard } from '../../lib/lite-board.mjs';

const f_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_read = (...rel) => readFileSync(path.join(f_REPO_ROOT, ...rel), 'utf8');

/** 场景：真实页面模块导航结构——顶栏模块页签恰为 需求(status)/发布(build)/任务(runs)/命令(commands)
 * + 末位设置(settings)，无 CI 页签，逐页签切换均无 ci 视图容器。
 * 单号 REQ-20260908-004（来源 revert-ci-board.test.mjs）。 */
test('SC-SITE-11 模块导航结构与 CI 无残留', async function test_SC_SITE_11_模块导航结构与_CI_无残留(t) {
  // 输入：空看板打开真实页面
  const f = await i_openBoard(t);
  // 预期 1：模块页签按序恰为五项，且无 data-view="ci"
  const views = await f.page.locator('.module-nav [data-view]').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-view')));
  assert.deepEqual(views, ['status', 'build', 'runs', 'commands', 'settings'],
    '导航应为 需求/构建/任务 + 末位设置（CI 已回退，讨论/文件/营销/发布暂隐藏）');
  // 输入：逐页签切换
  for (const view of views) {
    await f.page.locator(`.module-nav [data-view="${view}"]`).click();
    // 预期 2：每个页签切换后页面无 ci 视图容器（#ciView 不存在）
    await expect(f.page.locator('#ciView'), "每个页签切换后页面无 ci 视图容器（#ciView 不存在）：f.page.locator('#ciView')").toHaveCount(0);
  }
});

/** 场景：CI 回退资产 absence 契约（T1/T3/T4/T5 静态面，浏览器不可见部分）——CI 专属文件
 * 不存在；app.js 无 ATBCi/ciView/ci 注册；server.mjs 无 CI 路由/自重启/端口持久化/绑定重试
 * 且端口解析保持 ATB_PORT || 8888；style.css 无 .ci- 残留。
 * 单号 REQ-20260908-004（来源 revert-ci-board.test.mjs）。 */
test('SC-SITE-12 CI 回退资产 absence 契约', async function test_SC_SITE_12_CI_回退资产_absence_契约(t) {
  // 输入：静态读取 server.mjs / app.js / style.css 与 CI 专属文件路径清单（无页面交互）
  // 预期 1：CI 专属文件已删除
  for (const rel of ['scripts/lib/ci-store.mjs', 'scripts/web/ci.js', 'scripts/tests/ci-board.test.mjs'])
    assert.equal(existsSync(path.join(f_REPO_ROOT, rel)), false, `${rel} 应删除`);
  // 预期 2：app.js 无 ci 视图注册与 ATBCi 引用
  const app = f_read('scripts', 'web', 'app.js');
  assert.doesNotMatch(app, /ATBCi/, '不应引用 window.ATBCi');
  assert.doesNotMatch(app, /ciView/, '不应引用 #ciView');
  assert.doesNotMatch(app, /['"]ci['"]/, 'VIEWS/MODULE_SUB 不应含 ci');
  // 预期 3：server.mjs 无 CI 路由/处理函数/端口持久化/绑定重试，端口解析保持 ATB_PORT || 8888
  const server = f_read('scripts', 'server.mjs');
  assert.doesNotMatch(server, /ci-store/, '不应 import ci-store');
  assert.doesNotMatch(server, /\/api\/ci\//, '不应保留 /api/ci/ 路由');
  assert.doesNotMatch(server, /handleCiApi|selfRestart|validatePortInput/, 'CI 处理函数应移除');
  assert.doesNotMatch(server, /ATB_SERVER_CONFIG|writeServerConfig|readServerConfig|resolveServerPort/, '端口持久化应移除');
  assert.doesNotMatch(server, /ATB_BIND_RETRY|bindRetriesLeft|BIND_RETRY_MAX/, 'EADDRINUSE 绑定重试应移除');
  assert.match(server, /const DEFAULT_PORT = 8888;/, '默认端口常量应保留 8888');
  assert.match(server, /const PORT = Number\(process\.env\.ATB_PORT\) \|\| DEFAULT_PORT;/, '端口解析应为 ATB_PORT || DEFAULT_PORT');
  // 预期 4：style.css 无 CI 样式与注释残留
  const css = f_read('scripts', 'web', 'style.css');
  assert.doesNotMatch(css, /\.ci-/, '不应残留 .ci-* 样式');
  assert.doesNotMatch(css, /CI 模块/, '不应残留 CI 模块注释');
});
