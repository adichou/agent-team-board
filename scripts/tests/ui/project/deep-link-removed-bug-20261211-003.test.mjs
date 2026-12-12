// BUG-20261211-003 已移出项目深链统一拒绝与恢复：真实前后端 + lite 四门面内存卷。
// 覆盖面：宽口径看板数据接口对 removed 项目拒绝（SC-01）、严口径检视/用例/演示嵌入接口拒绝且
// 文案统一（SC-02）、页面提示卡替代半可用看板（SC-03）、提示卡入口重新导入后刷新恢复（SC-04）、
// 宽严口径拒绝行为一致（SC-05）、默认项目解析不受影响且深链拒绝不回播注册表（SC-06）。
// 注册表走 lite 口径 i_REGISTRY_FILE（lite-os 假主目录，与生产 REGISTRY_PATH 同源；不改
// ATB_REGISTRY——server.mjs 模块加载期固化路径，三个 lib 模块逐请求读，同写一份文件才一致）。
// HTTP 面经 fixture.environment.http.request 直打真实 server.mjs 挂载点；UI 面经 i_openBoard
// 页面深链驱动（?project=/mock/project 深链由装配自动携带）。修复前六例全部红灯（验收红灯）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT, i_REGISTRY_FILE } from '../../lib/lite-board.mjs';

const f_REMOVED_ITEM = 'REQ-20261107-003';

// 夹具：把当前项目移出（projects 清空、removed 记录，保留默认的真实根回播闸门标记）
function f_seedRemovedRegistry(seed) {
  const registry = JSON.parse(seed.readTextFile(i_REGISTRY_FILE));
  registry.projects = [];
  registry.removed = [...new Set([...(registry.removed || []), i_PROJECT_ROOT])];
  seed.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
}

// 夹具：播种条目（目录文档 + 状态文件 + ui-demo.html，供 demo-embed 路由命中前先过项目解析）
function f_seedItemDoc(seed) {
  seed.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${f_REMOVED_ITEM}/README.md`, `# ${f_REMOVED_ITEM} 条目\n`);
  seed.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${f_REMOVED_ITEM}.json`, JSON.stringify({
    id: f_REMOVED_ITEM, type: 'requirement', title: f_REMOVED_ITEM, status: 'planned',
    parent: null, owner: null, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
  seed.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${f_REMOVED_ITEM}/ui-demo.html`, '<!doctype html><html><body>演示</body></html>');
}

// 组合夹具：移出注册表 + 条目播种
function f_seedRemovedWorld(seed) {
  f_seedItemDoc(seed);
  f_seedRemovedRegistry(seed);
}

// HTTP 面：GET /api/board?project=<removed>（宽口径看板数据接口）
function f_boardRequest(f, project) {
  return f.environment.http.request('GET', `/api/board?project=${encodeURIComponent(project)}`);
}

// HTTP 面：严口径三模块各抽一个端点（testing-routes / case-routes / demo-embed-routes）
function f_evidenceRequest(f, project) {
  return f.environment.http.request('GET', `/api/testing/evidence?project=${encodeURIComponent(project)}&item=${f_REMOVED_ITEM}`);
}
function f_caseRunRequest(f, project) {
  return f.environment.http.request('POST', `/api/testing/case-run?project=${encodeURIComponent(project)}`,
    { path: 'scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs', method: 'testX' });
}
function f_demoEmbedRequest(f, project) {
  return f.environment.http.request('GET', `/api/item/${f_REMOVED_ITEM}/demo-embed/ui-demo.html?project=${encodeURIComponent(project)}`,
    undefined, { accept: '*/*' });
}

// 统一断言：拒绝响应 400 且错误文案含「移出」与「重新导入」（验收口径关键词）
function f_assertRejectedWithRemovedMessage(res, label) {
  assert.equal(res.status, 400, `${label}：对已移出项目的数据接口应统一拒绝（HTTP 400）`);
  const error = String(res.json?.error || '');
  assert.ok(error.includes('移出'), `${label}：错误文案应说明项目已被移出，得到：${error}`);
  assert.ok(error.includes('重新导入'), `${label}：错误文案应指引到「管理项目」重新导入，得到：${error}`);
}

/** 场景：已移出项目经宽口径看板数据接口读取应统一拒绝（从公开 HTTP 接口验证）。
 * 输入：注册表 projects 空、removed 含 /mock/project（目录与看板数据保留、1 条需求播种）；
 * 依次请求 GET /api/board 与 GET /api/search，均带 ?project=/mock/project。
 * 预期：两请求 400，错误文案含「移出」与「重新导入」；/api/board 不返回条目载荷且带
 * projectRemoved 标记；注册表文件前后逐字节一致（被拒不写回）。
 * 单号：BUG-20261211-003。 */
test('SC-01 宽口径数据接口对已移出项目拒绝', async function test_SC_01_宽口径数据接口对已移出项目拒绝(t) {
  // 输入：移出注册表 + 播种条目（真实接口入口）
  const f = await i_openBoard(t, { seed: f_seedRemovedWorld });
  const registryBefore = f.environment.fs.readTextFile(i_REGISTRY_FILE);
  // 预期 1：/api/board 对已移出项目拒绝且文案含「移出」「重新导入」
  const board = await f_boardRequest(f, i_PROJECT_ROOT);
  f_assertRejectedWithRemovedMessage(board, '/api/board');
  // 预期 2：拒绝回包不携带条目载荷，并带 projectRemoved 标记（前端提示卡识别依据）
  assert.equal(Array.isArray(board.json?.items), false, '拒绝回包不应携带 items 条目载荷');
  assert.equal(board.json?.projectRemoved, true, '拒绝回包应携带 projectRemoved 标记');
  // 输入：宽口径搜索接口同一深链
  const search = await f.environment.http.request('GET', `/api/search?q=${encodeURIComponent('需求')}&project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  // 预期 3：/api/search 同样拒绝且文案一致
  f_assertRejectedWithRemovedMessage(search, '/api/search');
  // 预期 4：注册表文件前后逐字节一致（读取被拒不把项目写回注册表）
  assert.equal(f.environment.fs.readTextFile(i_REGISTRY_FILE), registryBefore, '被拒读取不得改写注册表');
});

/** 场景：已移出项目经严口径检视/用例/演示嵌入接口读取应拒绝且三处文案统一（从公开 HTTP 接口验证）。
 * 输入：注册表 removed 含 /mock/project；依次请求 GET /api/testing/evidence（testing-routes）、
 * POST /api/testing/case-run（case-routes）、GET /api/item/:id/demo-embed/ui-demo.html（demo-embed-routes）。
 * 预期：三请求 400，文案均含「移出」与「重新导入」，不再出现「项目未注册」。
 * 单号：BUG-20261211-003。 */
test('SC-02 严口径接口拒绝且文案统一', async function test_SC_02_严口径接口拒绝且文案统一(t) {
  // 输入：移出注册表 + 播种条目（真实接口入口）
  const f = await i_openBoard(t, { seed: f_seedRemovedWorld });
  // 预期 1：testing-routes 模块端点拒绝且文案统一
  f_assertRejectedWithRemovedMessage(await f_evidenceRequest(f, i_PROJECT_ROOT), '/api/testing/evidence');
  // 预期 2：case-routes 模块端点拒绝且文案统一
  f_assertRejectedWithRemovedMessage(await f_caseRunRequest(f, i_PROJECT_ROOT), '/api/testing/case-run');
  // 预期 3：demo-embed-routes 模块端点拒绝且文案统一
  f_assertRejectedWithRemovedMessage(await f_demoEmbedRequest(f, i_PROJECT_ROOT), 'demo-embed');
  // 预期 4：三处均不再报「项目未注册」（旧分裂文案退场）
  for (const res of [await f_evidenceRequest(f, i_PROJECT_ROOT), await f_caseRunRequest(f, i_PROJECT_ROOT), await f_demoEmbedRequest(f, i_PROJECT_ROOT)]) {
    assert.equal(String(res.json?.error || '').includes('项目未注册'), false, `严口径拒绝文案不应再是「项目未注册」，得到：${res.json?.error}`);
  }
});

/** 场景：已移出项目深链打开页面应显示提示卡而非半可用看板（从真实页面入口验证）。
 * 输入：注册表 removed 含 /mock/project；带 ?project=/mock/project 深链打开看板页。
 * 预期：提示卡 #projectRemovedCard 可见且文案含「移出」「重新导入」；入口按钮 #btnProjReimport
 * 可见；条目列表零行——不再渲染半可用看板内容。
 * 单号：BUG-20261211-003。 */
test('SC-03 深链提示卡替代半可用看板', async function test_SC_03_深链提示卡替代半可用看板(t) {
  // 输入：移出注册表 + 播种条目；深链打开真实页面
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], seed: f_seedRemovedRegistry }));
  // 等待提示卡出现（纯等待原语：修复后首轮渲染落地；未出现按断言失败报红灯）
  const card = f.page.locator('#projectRemovedCard');
  await card.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  // 预期 1：提示卡可见，文案说明已移出并指引重新导入
  assert.equal(await card.isVisible(), true, '已移出项目深链应显示提示卡 #projectRemovedCard');
  const cardText = String(await card.textContent());
  assert.ok(cardText.includes('移出'), `提示卡文案应说明项目已被移出，得到：${cardText.slice(0, 120)}`);
  assert.ok(cardText.includes('重新导入'), `提示卡文案应指引重新导入，得到：${cardText.slice(0, 120)}`);
  // 预期 2：「管理项目」入口按钮可见（打开管理面板引导恢复）
  const entry = f.page.locator('#btnProjReimport');
  assert.equal(await entry.isVisible(), true, '提示卡应提供「管理项目」入口按钮 #btnProjReimport');
  // 预期 3：条目列表不渲染半可用内容（播种的条目不再显示）
  assert.equal(await f.page.locator('#reqList .req-row').count(), 0, '已移出项目深链不应渲染条目列表');
});

/** 场景：从提示卡入口重新导入项目后刷新页面恢复正常（从真实页面入口验证）。
 * 输入：同 SC-03 世界；点提示卡「管理项目」→ 面板导入模式且路径预填 /mock/project → 提交导入 → 刷新。
 * 预期：导入后面板关闭、注册表 projects 恢复包含该项目且 removed 不再记录；刷新后条目列表恢复
 * 播种的 1 行、提示卡不存在——数据与移出前一致。
 * 单号：BUG-20261211-003。 */
test('SC-04 重新导入后刷新恢复', async function test_SC_04_重新导入后刷新恢复(t) {
  // 输入：移出注册表 + 播种条目；深链打开真实页面
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], seed: f_seedRemovedRegistry }));
  // 等待提示卡出现（纯等待原语），断言入口存在后再点击（红灯落在断言，不落在操作超时）
  const card = f.page.locator('#projectRemovedCard');
  await card.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  assert.equal(await card.isVisible(), true, '已移出项目深链应显示提示卡 #projectRemovedCard');
  const entry = f.page.locator('#btnProjReimport');
  assert.equal(await entry.isVisible(), true, '提示卡应提供「管理项目」入口按钮 #btnProjReimport');
  // 输入：点提示卡「管理项目」入口
  await entry.click();
  // 预期 1：管理面板打开，进入导入模式且路径预填当前深链项目
  const modal = f.page.locator('#projModalWrap');
  await modal.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  assert.equal(await modal.isVisible(), true, '提示卡入口应打开管理项目面板');
  assert.equal(await f.page.locator('#projMode').inputValue(), 'import', '面板应进入导入模式');
  assert.equal(await f.page.locator('#projPath').inputValue(), i_PROJECT_ROOT, '导入路径应预填当前深链项目');
  // 输入：提交导入并等待面板关闭（导入成功落位）
  await f.page.locator('#projSubmit').click();
  await modal.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
  assert.equal(await modal.isVisible(), false, '导入成功后面板应关闭');
  // 预期 2：注册表恢复——projects 包含该项目、removed 不再记录
  const registry = JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE));
  assert.ok(registry.projects.includes(i_PROJECT_ROOT), '重新导入后注册表 projects 应恢复包含该项目');
  assert.equal((registry.removed || []).includes(i_PROJECT_ROOT), false, '重新导入后 removed 不应再记录该项目');
  // 输入：刷新页面（预期文字口径：刷新即恢复正常）
  await f.page.reload();
  // 预期 3：条目列表恢复播种的 1 行，提示卡不存在（数据与移出前一致）
  await f.page.locator(`#reqList .req-row[data-id="${i_item(1).id}"]`).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  assert.equal(await f.page.locator('#reqList .req-row').count(), 1, '刷新后应恢复显示原有条目');
  assert.equal(await card.count(), 0, '恢复后提示卡应消失');
});

/** 场景：宽口径与严口径对同一已移出项目的拒绝行为一致（黑盒口径证明判定收敛为一份实现）。
 * 输入：注册表 removed 含 /mock/project；对同一深链依次请求宽口径 GET /api/board、严口径
 * GET /api/testing/evidence 与 GET /api/item/:id/demo-embed/ui-demo.html。
 * 预期：三者状态码相同（均 400）且 error 文案完全相同，文案含「移出」与「重新导入」——
 * 不再一处放行一处拒绝。
 * 单号：BUG-20261211-003。 */
test('SC-05 宽严口径拒绝行为一致', async function test_SC_05_宽严口径拒绝行为一致(t) {
  // 输入：移出注册表 + 播种条目；同一深链打三类接口
  const f = await i_openBoard(t, { seed: f_seedRemovedWorld });
  const board = await f_boardRequest(f, i_PROJECT_ROOT);
  const evidence = await f_evidenceRequest(f, i_PROJECT_ROOT);
  const demoEmbed = await f_demoEmbedRequest(f, i_PROJECT_ROOT);
  // 预期 1：三者状态码一致且均为 400（宽口径不再放行）
  assert.equal(board.status, evidence.status, '宽口径与严口径对已移出项目的状态码应一致');
  assert.equal(evidence.status, demoEmbed.status, '严口径两类端点对已移出项目的状态码应一致');
  assert.equal(board.status, 400, '一致的状态码应为 400 拒绝');
  // 预期 2：三者错误文案完全相同且含「移出」「重新导入」（同一份判定生成的同一句文案）
  const message = String(board.json?.error || '');
  f_assertRejectedWithRemovedMessage(board, '口径一致性');
  assert.equal(String(evidence.json?.error || ''), message, '严口径错误文案应与宽口径完全相同');
  assert.equal(String(demoEmbed.json?.error || ''), message, 'demo-embed 错误文案应与宽口径完全相同');
});

/** 场景：默认项目解析不受影响，已移出项目深链被拒不回播注册表（从公开 HTTP 接口验证）。
 * 输入：注册表 projects=[/mock/project, /mock/second]、removed=[真实根, /mock/gone]（目录存在、
 * 无看板数据）；先 GET /api/board（不带 project），后 GET /api/board?project=/mock/gone。
 * 预期：第一请求 200 且 items 含播种条目（默认项目取第一项，现有行为不变）；第二请求 400 文案
 * 含「移出」「重新导入」；两次读取的注册表文件逐字节一致（不把被拒项目写回注册表）。
 * 单号：BUG-20261211-003。 */
test('SC-06 默认项目正常且深链拒绝不回播', async function test_SC_06_默认项目正常且深链拒绝不回播(t) {
  // 输入：两个在册项目（第一个播种条目）+ 一个目录存在但被移出的项目
  const gone = '/mock/gone';
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], seed(seed) {
    seed.mkdirSync(gone);
    const registry = JSON.parse(seed.readTextFile(i_REGISTRY_FILE));
    registry.projects = [i_PROJECT_ROOT, '/mock/second'];
    registry.removed = [...new Set([...(registry.removed || []), gone])];
    seed.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
  } }));
  const registryBefore = f.environment.fs.readTextFile(i_REGISTRY_FILE);
  // 预期 1：不带 ?project= 的默认项目解析仍取第一项，播种条目正常返回（现有行为不变）
  const def = await f.environment.http.request('GET', '/api/board');
  assert.equal(def.status, 200, '注册表非空时默认项目应正常返回看板数据');
  assert.ok((def.json?.items || []).some((it) => it.id === i_item(1).id), '默认项目载荷应包含第一项项目的条目');
  // 输入：带已移出项目的深链读取
  const removed = await f_boardRequest(f, gone);
  // 预期 2：深链被拒且文案含「移出」「重新导入」
  f_assertRejectedWithRemovedMessage(removed, '已移出项目深链');
  // 预期 3：注册表文件前后逐字节一致（不自动回播、不写回注册表）
  assert.equal(f.environment.fs.readTextFile(i_REGISTRY_FILE), registryBefore, '深链被拒后注册表不得改写');
});
