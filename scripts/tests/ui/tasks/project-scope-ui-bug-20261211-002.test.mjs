// BUG-20261211-002 默认模式看板浏览器黑盒用例：真实页面与生产前后端（lite 骨架经 atb serve 启动、
// 浏览器进入首页后操作）。覆盖：下拉框不出现 agent-team-board 项目（EXPECT-03 前端呈现面）、注册表
// 只含 agent-team-board 项目时过滤后为空的空态引导与导入恢复（EXPECT-04）。环境边界使用
// litenvi-node（lite 链）；前置注册表混入另一类项目，不使用只含单类项目的干净注册表。实现未开始——
// 两例当前预期红灯（列表未过滤、空态引导不出现），红灯点统一用立即取值断言快速失败。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData } from '../../lib/lite-board.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

// agent-team-board 项目（仅供过滤判定与空态场景使用）在测试世界里的项目根：
// f_isAtbProjectRoot 只读项目根 package.json 的 name 字段判定。
const f_ATB_ROOT = '/mock/atb-repo';

// 私有：播种 agent-team-board 项目根（只有 package.json，name 决定模式闸门与过滤判定）。
function f_seedAtbRoot(fs) {
  fs.writeFileSync(`${f_ATB_ROOT}/package.json`, JSON.stringify({ name: 'agent-team-board', version: '1.0.0', private: true }));
}

// 私有：整表覆写 lite 口径注册表（f_resetVolume 播种后的用例内覆盖，口径同既有反馈渠道用例）。
function f_seedRegistry(fs, registry) {
  fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
}

// 私有：回到无深链首页（先经同源健康接口清会话存储——上次选择会劫持项目定位，过滤口径要在
// 「URL 无深链、无上次选择、仅服务端默认项目」的真实入口下验证），并等待页面引导到稳定终态。
async function f_gotoHome(page) {
  const origin = new URL(page.url()).origin;
  await page.goto(`${origin}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`${origin}/`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  await page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 15000 });
}

// 私有：读项目下拉框全部选项值与选中值（装配读取，不含业务断言）。
async function f_readProjectOptions(page) {
  const values = await page.locator('#projectSel option').evaluateAll((opts) => opts.map((o) => o.value));
  const selected = await page.locator('#projectSel').inputValue();
  return { values, selected };
}

/**
 * 场景：SC-03 默认看板页面——混存注册表下顶栏项目下拉框只列普通项目，不出现 agent-team-board
 *       项目（BUG-20261211-002 EXPECT-03 前端呈现面）。
 * 输入：【文件】lite 世界注册表整表覆写为普通项目 /mock/project（当前项目）与 agent-team-board
 *       项目 /mock/atb-repo 混存；【页面】atb serve 默认看板首页 /?project=/mock/project。
 * 预期：1 下拉框选项含普通项目根（伴随）；2 不含 agent-team-board 项目根（红灯点：当前实现原样
 *       下发，选项含两者）；3 选中值为当前普通项目（伴随）。
 * 单号：BUG-20261211-002（EXPECT-03）。
 */
test('SC-BUG-20261211-002-03 默认看板下拉框不出现 agent-team-board 项目', async function testDefaultProjectSelectExcludesAtbProject(t) {
  const f = await i_openBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRoot(fs);
    // 输入：两类项目混存（普通项目在前，保持注册表顺序语义）
    f_seedRegistry(fs, { version: 1, projects: [i_PROJECT_ROOT, f_ATB_ROOT] });
  } }));
  // 基线：看板列表加载完成（i_openBoard 已等待 #reqView 与首轮轮询落定）
  const { values, selected } = await f_readProjectOptions(f.page);
  // 预期 1：下拉框选项含普通项目根（伴随约束，过滤不误伤普通项目）
  assert.ok(values.includes(i_PROJECT_ROOT), `预期 1：下拉框应含普通项目根，实际 ${JSON.stringify(values)}`);
  // 预期 2：下拉框不含 agent-team-board 项目根（红灯点：当前实现原样下发注册表全量）
  assert.ok(!values.includes(f_ATB_ROOT), `预期 2：下拉框不应出现 agent-team-board 项目（红灯点，实际 ${JSON.stringify(values)}）`);
  // 预期 3：当前选中值为普通项目根（伴随）
  assert.equal(selected, i_PROJECT_ROOT, `预期 3：下拉框应选中当前普通项目，实际 ${selected}`);
});

/**
 * 场景：SC-04 默认看板空态引导——注册表只含 agent-team-board 项目（过滤后列表为空）时，打开看板
 *       显示既有「暂无项目」引导卡与下拉框禁用占位，不报错不崩溃；导入普通项目后下拉框恢复且不
 *       回现 agent-team-board 项目（BUG-20261211-002 EXPECT-04，兼 EXPECT-03 的 defaultProject
 *       同口径约束）。
 * 输入：【文件】lite 世界注册表整表覆写为只含 /mock/atb-repo（name 为 agent-team-board）、removed
 *       预标 /mock/project（深链打开不隐式登记，保持「过滤后为空」前置）；【页面】先经深链打开普通
 *       项目看板（装配等待基线），再回到无深链首页触发「服务端默认项目」的真实入口路径；随后
 *       POST /api/register 导入普通项目并再次回首页。
 * 预期：1 首页空态：「暂无项目」引导卡可见、初始化卡隐藏、下拉框为「暂无项目」禁用占位（红灯点：
 *       当前服务端默认项目指向 agent-team-board，页面停留错误态）；2 导入普通项目 200；3 回首页后
 *       下拉框含普通项目且不回现 agent-team-board 项目（红灯点）；4 空态卡隐藏（伴随）。
 * 单号：BUG-20261211-002（EXPECT-04 / EXPECT-03）。
 */
test('SC-BUG-20261211-002-04 默认看板过滤后空态引导与导入恢复', async function testDefaultEmptyAfterFilterShowsGuide(t) {
  const f = await i_openBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRoot(fs);
    // 输入：注册表只含 agent-team-board 项目；removed 预标普通项目——深链打开跳过隐式登记
    f_seedRegistry(fs, { version: 1, projects: [f_ATB_ROOT], removed: [i_PROJECT_ROOT] });
  } }));
  // 输入：回到无深链首页（清会话存储，项目定位走「服务端默认项目」真实入口）
  await f_gotoHome(f.page);
  // 预期 1：过滤后列表为空 → 既有「暂无项目」引导卡可见、初始化卡隐藏（红灯点：当前页面停留错误态）
  const noProjectHidden = await f.page.locator('#noProjectCard').evaluate((el) => el.classList.contains('hidden'));
  assert.equal(noProjectHidden, false, `预期 1：应显示「暂无项目」引导卡（红灯点：当前 ${noProjectHidden ? '隐藏' : '可见'}，页面停留错误态）`);
  const initHidden = await f.page.locator('#initCard').evaluate((el) => el.classList.contains('hidden'));
  assert.equal(initHidden, true, `预期 1：初始化卡应隐藏（当前 ${initHidden ? '隐藏' : '可见'}）`);
  const selDisabled = await f.page.locator('#projectSel').evaluate((el) => el.disabled);
  const selText = (await f.page.locator('#projectSel').textContent()).trim();
  assert.equal(selDisabled, true, `预期 1：下拉框应为「暂无项目」禁用占位（红灯点，当前 disabled=${selDisabled}）`);
  assert.ok(selText.includes('暂无项目'), `预期 1：下拉框占位应为「暂无项目」引导（红灯点，当前：${selText}）`);
  // 输入：POST /api/register 导入普通项目（管理入口导入的服务端通道）
  const registered = await f.environment.http.request('POST', '/api/register', { path: i_PROJECT_ROOT });
  assert.equal(registered.status, 200, `预期 2：导入普通项目应返回 200：${JSON.stringify(registered.json)}`);
  // 输入：再次回到无深链首页（清会话存储，验证列表恢复与过滤口径）
  await f_gotoHome(f.page);
  const { values } = await f_readProjectOptions(f.page);
  // 预期 3：下拉框含导入的普通项目且不回现 agent-team-board 项目（红灯点：当前实现原样下发含两者）
  assert.ok(values.includes(i_PROJECT_ROOT), `预期 3：导入后下拉框应含普通项目，实际 ${JSON.stringify(values)}`);
  assert.ok(!values.includes(f_ATB_ROOT), `预期 3：导入后下拉框不应回现 agent-team-board 项目（红灯点，实际 ${JSON.stringify(values)}）`);
  // 预期 4：普通项目看板正常打开，空态卡隐藏（伴随；liteFs 独立核对注册表导入语义不展开）
  await expect(f.page.locator('#noProjectCard'), '预期 4：普通项目看板打开后空态卡应隐藏').toBeHidden({ timeout: 5000 });
  assert.ok(liteFs.existsSync(i_REGISTRY_FILE), '预期 4：注册表文件应存在（导入写入正常）');
});
