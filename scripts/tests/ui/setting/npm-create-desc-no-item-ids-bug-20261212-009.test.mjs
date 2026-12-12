// BUG-20261212-009 设置页代创建需求的描述不应出现需求/Bug 出处单号：真实页面与生产前后端，
// 在上架目标面板点选 NPM 并点「创建需求条目」，创建请求载荷（标题与描述正文）与落盘条目文档
// 均不得出现出处单号（除条目自身编号外，见预期 3 注），且描述仍直接写清要配置的字段与配好后的结果。
// 入口：ui 分区——经 i_openSettings 装配（spawn `atb serve` + 浏览器导航设置页），内存卷播种
// 项目 package.json；等待与断言分离，结果一律 node assert 断言——红灯即有效断言红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_RADIO = (page, value) => page.locator(`input[name="releaseTarget"][value="${value}"]`);
const f_REQUIREMENTS_DIR = `${i_BOARD_ROOT}/data/requirements`;
const f_STATUS_FILE = (id) => `${i_BOARD_ROOT}/runtime/status/${id}.json`;

// 播种：项目根 package.json 未配置 npm 发布（触发代创建提示）。
function f_seedUnconfiguredPackage(fs) {
  i_seedHomepageData(fs);
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '0.1.0' }));
}

// 可观察完成信号：上架目标面板离开「正在读取上架目标…」加载骨架。
function f_waitReleasePanelSettled(f) {
  return f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && !panel.textContent.includes('正在读取上架目标');
  }, null, { timeout: 20_000 });
}

// 可观察完成信号：面板出现包含指定文字的内容（代创建提示）。
function f_waitPanelText(f, fragment) {
  return f.page.waitForFunction((text) => {
    const panel = document.querySelector('.release-target');
    return !!panel && panel.textContent.includes(text);
  }, fragment, { timeout: 20_000 });
}

// 可观察完成信号 + 动态读取：代创建成功回执落定后，从面板捕获真实单号（生产单号按真实当天
// 日期生成，期望只能动态获取；再以该单号断言落盘事实）。
async function f_waitCreatedId(f) {
  await f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && /已创建需求条目 REQ-\d{8}-\d{3}/.test(panel.textContent);
  }, null, { timeout: 20_000 });
  const panelText = await f.page.locator('.release-target').textContent();
  return panelText.match(/已创建需求条目 (REQ-\d{8}-\d{3})/)[1];
}

// 私有：找出一篇文本里所有条目编号命中的行；无命中返回空数组。只认完整编号，不误伤占位写法。
function f_itemIdHits(text) {
  return String(text ?? '').split('\n')
    .map((line) => line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g))
    .filter(Boolean)
    .map((found) => found.join('、'));
}

/**
 * 场景：设置页确认代创建后，创建请求的描述正文与落盘条目文档不含条目编号（页面黑盒 + 请求账本 + 落盘独立观测）。
 * 输入：【文件】package.json 未配置 npm 发布；【界面】打开上架目标面板，点选 NPM 后点「创建需求条目」。
 * 预期：恰一次 POST /api/new；载荷描述直接写清要配置 package.json 的 name 与 publishConfig.registry
 *       （指引含义基线），且标题与描述全文搜不到出处单号；创建出的条目 README 除自身编号
 *       （创建模板首行 `# <自身编号> <标题>` 的固定格式，见预期 3 注）外不含出处单号。
 * 单号：BUG-20261212-009
 */
test('SC-01 设置页代创建需求描述全文没有条目编号且指引完整', async function testNpmCreateDescriptionHasNoItemIds(t) {
  // 输入：【文件】未配置 npm 发布的 package.json；【界面】打开上架目标面板
  const f = await i_openSettings(t, { seed: f_seedUnconfiguredPackage, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], '装配：需求目录初始应为空');

  // 输入：点选 NPM，等代创建提示出现后点「创建需求条目」，等成功回执落定并捕获真实单号
  await f_RADIO(f.page, 'npm').check();
  await f_waitPanelText(f, '需求条目');
  await f.page.getByRole('button', { name: '创建需求条目', exact: true }).click();
  const createdId = await f_waitCreatedId(f);

  // 预期 1：恰一次创建请求，载荷描述直接写清要配置的字段（指引含义基线）
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, `预期 1 前置：应恰好一次创建请求，实际 ${posts.length} 次`);
  const body = typeof posts[0].body === 'string' ? JSON.parse(posts[0].body) : posts[0].body;
  assert.equal(body.type, 'req', '预期 1 前置：创建类型应为需求');
  assert.ok(/name/.test(body.description) && /publishConfig\.registry/.test(body.description),
    `预期 1 前置：描述应直接写清要配置的字段，实际：${body.description}`);

  // 预期 2：载荷标题与描述全文搜不到完整单号（登记时描述含「参照 REQ-… 口径」，修复后应直接写要求）
  const hits = f_itemIdHits(`${body.title}\n${body.description}`);
  assert.deepEqual(hits, [], `预期 2：代创建需求的标题与描述不应出现条目编号，命中：\n${hits.join('\n')}`);

  // 预期 3（独立落盘事实）：创建出的条目 README 不含出处单号，状态文件真实创建。
  // 条目自身编号不算出处单号：它是创建模板首行 `# <自身编号> <标题>` 的固定格式
  // （首行必须带编号由 REQ-20261201-012 规定，与本单同一条 /api/new 创建通路，两者须同时成立），
  // 记录的是条目自己的身份而非「这段规则是哪张单做的」；断言前先剥除自身编号再扫描剩余全文。
  const readme = f.environment.fs.readTextFile(`${f_REQUIREMENTS_DIR}/${createdId}/README.md`);
  const readmeHits = f_itemIdHits(readme.split(createdId).join('<自身编号>'));
  assert.deepEqual(readmeHits, [], `预期 3：条目 README 除自身编号外不应出现出处单号，命中：\n${readmeHits.join('\n')}`);
  assert.ok(f.environment.fs.exists(f_STATUS_FILE(createdId)), '预期 3 前置：条目状态文件应真实创建');
});
