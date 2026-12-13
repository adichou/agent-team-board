// BUG-20261212-004 默认模式看板浏览器黑盒用例：真实页面与生产前后端（lite 骨架经安装形态 atb serve
// 启动 → 默认模式，浏览器进入首页后操作）。覆盖两条用户可见的泄漏通道（README 复现步骤通道一/二）：
// 经「管理项目」移出普通项目后，顶栏下拉框与管理面板列表不得回现 agent-team-board 项目（EXPECT-02，
// 红灯点：管理接口响应未过滤，前端写回切换器与面板共用状态）；「上次选择」记忆指向 agent-team-board
// 项目时启动定位不得落位该项目，页面正常加载（EXPECT-03，红灯点：resolveInitialProject 不校验记忆值，
// 落位后看板数据请求被模式闸门 400 拒绝、页面进入「服务离线」错误态并把记忆写回被拒项目）。
// 环境边界使用 litenvi-node（lite 链）；前置注册表混入 agent-team-board 项目与普通项目两类，
// 不使用只含单类项目的干净注册表。实现未开始（2026-12-13 分析轮）——两例当前预期红灯，
// 红灯点统一用立即取值断言快速失败。装配同构 project-scope-ui-bug-20261211-002.test.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData } from '../../lib/lite-board.mjs';

// agent-team-board 项目（仅供泄漏通道与启动定位场景使用）在测试世界里的项目根：
// f_isAtbProjectRoot 只读项目根 package.json 的 name 字段判定。
const f_ATB_ROOT = '/mock/atb-repo';

// 私有：播种 agent-team-board 项目根（只有 package.json，name 决定模式闸门与过滤判定）。
function f_seedAtbRoot(fs) {
  fs.writeFileSync(`${f_ATB_ROOT}/package.json`, JSON.stringify({ name: 'agent-team-board', version: '1.0.0', private: true }));
}

// 私有：播种第二个普通项目根（只有 package.json；移出场景的移出目标，目录存在即按在册项目处理）。
function f_seedPlainProject(fs, root, name) {
  fs.writeFileSync(`${root}/package.json`, JSON.stringify({ name, version: '1.0.0', private: true }));
}

// 私有：整表覆写 lite 口径注册表（f_resetVolume 播种后的用例内覆盖，口径同既有反馈渠道用例）。
function f_seedRegistry(fs, registry) {
  fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
}

// 私有：读项目下拉框全部选项值与选中值（装配读取，不含业务断言）。
async function f_readProjectOptions(page) {
  const values = await page.locator('#projectSel option').evaluateAll((opts) => opts.map((o) => o.value));
  const selected = await page.locator('#projectSel').inputValue();
  return { values, selected };
}

/**
 * 场景：SC-04 默认看板「管理项目」移出普通项目后，顶栏下拉框与管理面板列表不回现 agent-team-board
 *       项目（BUG-20261212-004 EXPECT-02；对应 README 复现步骤通道一）。
 * 输入：【文件】lite 世界注册表整表覆写为当前普通项目 /mock/project、待移出普通项目 /mock/notes-app
 *       与 agent-team-board 项目 /mock/atb-repo 三类混存；【页面】atb serve 默认看板首页
 *       /?project=/mock/project 打开后，经顶栏「管理项目」面板对 /mock/notes-app 执行真实移出
 *       （行内「移出」→ 确认弹层「确认移出」）。
 * 预期：1 移出请求回包且面板列表刷新（notes-app 行与选项消失，伴随）；2 下拉框选项不含 agent-team-board
 *       项目根（红灯点：当前移出响应原样下发注册表全量，前端写回后选项含 /mock/atb-repo）；3 管理面板
 *       行列表不出现指向 agent-team-board 项目的「切换」按钮（红灯点，同上）；4 当前项目保持普通项目
 *       且其选项保留（伴随）。
 * 单号：BUG-20261212-004（EXPECT-02）。
 */
test('SC-BUG-20261212-004-04 移出普通项目后列表不回现 agent-team-board 项目', async function testRemovePlainProjectDoesNotResurfaceAtbProject(t) {
  const notesApp = '/mock/notes-app';
  const f = await i_openBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRoot(fs);
    f_seedPlainProject(fs, notesApp, 'notes-app');
    // 输入：三类项目混存（普通项目在前，保持注册表顺序语义）
    f_seedRegistry(fs, { version: 1, projects: [i_PROJECT_ROOT, notesApp, f_ATB_ROOT] });
  } }));
  // 基线：打开管理项目面板（openProjectManagement：健康重拉 + 扫描后渲染行列表）
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible({ timeout: 10000 });
  const removeBtn = f.page.locator(`[data-pj-remove="${notesApp}"]`);
  await removeBtn.waitFor({ timeout: 10000 });
  // 输入：真实移出流程——行内「移出」→ 确认弹层「确认移出」
  await removeBtn.click();
  await expect(f.page.locator('#projConfirm'), '移出确认弹层应出现').toBeVisible({ timeout: 5000 });
  await f.page.locator('#projRemoveOk').click();
  // 预期 1：移出请求回包且前端列表已刷新（notes-app 选项消失）
  await expect.poll(() => f.requests('POST', '/api/project/remove').filter((r) => r.response).length, { timeout: 10000, message: '移出请求应已回包' }).toBe(1);
  await expect.poll(async () => (await f_readProjectOptions(f.page)).values.includes(notesApp), { timeout: 10000, message: '移出后下拉框应刷新（notes-app 选项消失）' }).toBe(false);
  // 预期 2：下拉框选项不含 agent-team-board 项目根（红灯点：当前移出响应未过滤，写回后选项回现）
  const { values } = await f_readProjectOptions(f.page);
  assert.ok(!values.includes(f_ATB_ROOT), `预期 2：下拉框不应回现 agent-team-board 项目（红灯点，实际 ${JSON.stringify(values)}）`);
  // 预期 3：管理面板行列表不出现指向 agent-team-board 项目的「切换」按钮（红灯点，同上）
  const switchTargets = await f.page.locator('#projList [data-pj-switch]').evaluateAll((els) => els.map((el) => el.getAttribute('data-pj-switch')));
  assert.ok(!switchTargets.includes(f_ATB_ROOT), `预期 3：管理面板不应出现 agent-team-board 项目的切换入口（红灯点，实际 ${JSON.stringify(switchTargets)}）`);
  // 预期 4：当前项目保持普通项目且选项保留（伴随；移出目标非当前项目，无自动落位）
  assert.ok(values.includes(i_PROJECT_ROOT), `预期 4：当前普通项目选项应保留，实际 ${JSON.stringify(values)}`);
  assert.equal((await f_readProjectOptions(f.page)).selected, i_PROJECT_ROOT, `预期 4：当前选中应保持普通项目，实际 ${(await f_readProjectOptions(f.page)).selected}`);
});

/**
 * 场景：SC-05 默认看板启动定位——「上次选择」记忆指向 agent-team-board 项目时，打开首页不落位该项目，
 *       回退服务端默认项目正常加载，记忆更新为回退值（BUG-20261212-004 EXPECT-03；对应 README 复现
 *       步骤通道二）。
 * 输入：【文件】lite 世界注册表整表覆写为普通项目 /mock/project（服务端默认项目）与 agent-team-board
 *       项目 /mock/atb-repo 混存；【页面】先经深链 /?project=/mock/project 打开（建立「记忆为普通项目」
 *       基线），再把 localStorage atb.project 改写为 /mock/atb-repo（历史残留 / 修复前遗留形态），随后
 *       无深链回首页触发启动定位的真实入口路径。
 * 预期：1 基线：深链打开后记忆为当前普通项目（伴随）；2 启动后记忆不再指向 agent-team-board 项目——
 *       更新为回退后的默认项目（红灯点：当前启动落位被拒项目并把记忆原样写回）；3 看板数据请求不指向
 *       agent-team-board 项目（红灯点：当前启动即发被拒请求）；4 页面为实时连接（看板数据 200）而非
 *       「服务离线」错误态（红灯点：当前 /api/board 400 触发离线标记）；5 下拉框选中服务端默认项目
 *       （伴随）。
 * 单号：BUG-20261212-004（EXPECT-03）。
 */
test('SC-BUG-20261212-004-05 记忆指向 agent-team-board 项目时启动回退默认项目', async function testBootSkipsAtbRememberedChoice(t) {
  const f = await i_openBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRoot(fs);
    // 输入：两类项目混存（普通项目在前，作为服务端默认项目）
    f_seedRegistry(fs, { version: 1, projects: [i_PROJECT_ROOT, f_ATB_ROOT] });
  } }));
  // 预期 1（基线）：深链打开后「上次选择」记忆为当前普通项目
  const remembered = await f.page.evaluate(() => localStorage.getItem('atb.project'));
  assert.equal(remembered, i_PROJECT_ROOT, `预期 1：深链打开后记忆应为当前普通项目，实际 ${remembered}`);
  // 输入：把记忆改写为 agent-team-board 项目（历史残留形态），无深链回首页（同源存储保留）
  await f.page.evaluate((atb) => localStorage.setItem('atb.project', atb), f_ATB_ROOT);
  const origin = new URL(f.page.url()).origin;
  await f.page.goto(`${origin}/`);
  await f.page.locator('#reqView').waitFor({ timeout: 15000 });
  await f.page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 15000 });
  // 预期 2（红灯点）：启动定位不落位 agent-team-board 项目——记忆更新为回退后的默认项目
  const afterBoot = await f.page.evaluate(() => localStorage.getItem('atb.project'));
  assert.ok(afterBoot !== f_ATB_ROOT, `预期 2：启动后记忆不应仍指向 agent-team-board 项目（红灯点：当前启动落位被拒项目并写回 ${afterBoot}）`);
  // 预期 3（红灯点）：无指向 agent-team-board 项目的看板数据请求
  const atbBoardRequests = f.requests('GET', '/api/board').filter((r) => new URLSearchParams(r.query).get('project') === f_ATB_ROOT);
  assert.equal(atbBoardRequests.length, 0, `预期 3：不应发起指向 agent-team-board 项目的看板数据请求（红灯点：当前 ${atbBoardRequests.length} 次）`);
  // 预期 4（红灯点）：页面实时连接（看板数据 200），非「服务离线」错误态
  const pollTitle = await f.page.locator('#pollState').getAttribute('title');
  assert.ok(String(pollTitle).includes('实时连接'), `预期 4：页面应为实时连接（红灯点：当前「${pollTitle}」，启动落位被拒项目致看板数据 400）`);
  // 预期 5（伴随）：下拉框选中服务端默认项目（回退落位）
  const { selected } = await f_readProjectOptions(f.page);
  assert.equal(selected, i_PROJECT_ROOT, `预期 5：下拉框应选中服务端默认项目，实际 ${selected}`);
});
