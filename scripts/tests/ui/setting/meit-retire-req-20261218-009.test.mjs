// REQ-20261218-009 废弃 MEIT（模拟环境）开关与技术栈白名单的黑盒用例（分析阶段红灯：
// MEIT 分区、校验链路与指南说明尚未删除）。真实页面与生产前后端，环境边界使用 litenvi-node
// （lite 链）。覆盖面：旧设置含 meit 字段读取忽略与保存后消失（SPEC-05 / SPEC-01）、保存请求
// 带 meit 字段整体忽略（SPEC-06 / SPEC-02）、托管规范文档不再生成 MEIT 行（SPEC-03 / SPEC-08）、
// 库选择核验接口撤销后 404（SPEC-07）、增栈指南不再引用 MEIT_STACKS（SPEC-08）。
// 路由级写操作经夹具 environment.http.request 直调面（既有 ui 用例同口径，如 loop-panel 系列）；
// 增栈指南读真实仓库文件（lite 卷对真实仓库根豁免回真实盘）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_SETTINGS_PATH = path.join(i_BOARD_ROOT, 'runtime', 'tasks', 'settings.json');
const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/ui/setting → 仓库根
const f_STACK_SUPPORT_PATH = path.join(f_REPO_ROOT, 'skills', 'references', 'stack-support.md');
const f_PROJECT_QUERY = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 开发测试规范保存请求体（旧版界面形态：皮下 TDD + MEIT 开启 + 库草稿；库地址留空）。
const f_MEIT_SAVE_BODY = {
  developmentTesting: {
    subcutaneousTdd: { enabled: true },
    meit: {
      enabled: true,
      stack: 'node-js',
      library: { name: 'litenvi-node', source: 'local', location: '', revision: '' },
    },
  },
};

/**
 * 场景：已保存设置里的 meit 字段按废弃字段忽略——读取不报错，页面保存一次后 meit 不再写回，
 * 皮下 TDD 与 quality 开关原样保留（SPEC-01 / SPEC-05）。
 * 输入：【文件】settings.json 预置 subcutaneousTdd 开启、meit 开启与库草稿、quality 开启；
 *       【界面】打开设置页（默认「任务流程」面板）点批量任务分区「保存」。
 * 预期：设置页正常加载（不因 meit 字段报错）；保存成功；落盘的 developmentTesting 只剩
 *       subcutaneousTdd（enabled=true），不再有 meit 键；quality.enforceChangedBranch100 原样保留。
 * 单号：REQ-20261218-009（SPEC-01 SPEC-05；现状红灯：归一与保存仍回写 meit 分区）。
 */
test('SC-MEIT-01 旧设置含 meit 字段保存后不再写回', async function testScMeit01SavedMeitDropped(t) {
  // 输入：种子含 meit 的旧设置并打开设置页
  const f = await i_openSettings(t, { seed(fs) {
    fs.mkdirSync(path.join(i_BOARD_ROOT, 'runtime', 'tasks'), { recursive: true });
    fs.writeFileSync(f_SETTINGS_PATH, JSON.stringify({
      version: 1,
      refine: { autoPlanAfterDone: false },
      quality: { enforceChangedBranch100: true },
      developmentTesting: {
        subcutaneousTdd: { enabled: true },
        meit: { enabled: true, stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: '/tmp/litenvi-node', revision: '1.0.0' } },
      },
    }));
  } });
  // 预期 1：设置页正常加载，不因 meit 字段读取报错
  await expect(f.page.locator('#tsStatus'), '设置页应正常加载，不因 meit 字段读取报错').toHaveText('已加载设置');
  // 输入：点批量任务分区「保存」（不带 meit 的常规保存）
  await f.page.locator('#tsSave').click();
  // 预期 2：保存成功反馈
  await expect(f.page.locator('#tsStatus'), '常规保存应成功').toContainText('已保存');
  // 预期 3：落盘设置不再含 meit，皮下 TDD 与 quality 原样保留
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_PATH));
  assert.equal(saved.developmentTesting && 'meit' in saved.developmentTesting, false, '保存后 developmentTesting 不应再写回 meit 分区');
  assert.deepEqual(saved.developmentTesting, { subcutaneousTdd: { enabled: true } }, 'developmentTesting 应只剩皮下 TDD 开关');
  assert.equal(saved.quality.enforceChangedBranch100, true, '页面保存不得丢弃 quality 独立开关');
});

/**
 * 场景：旧版界面发来的保存请求带 meit 字段（含开启与库草稿）时忽略该字段，其余字段照常保存，
 * 不报错、不做 MEIT 开启校验（SPEC-02 / SPEC-06）。
 * 输入：【文件】空看板；【接口】POST /api/tasks/quality，body 含 meit 开启草稿
 *       （库地址留空，旧链路会因开启校验失败整体拒绝）。
 * 预期：响应 200 且 ok=true；返回设置与落盘设置的 developmentTesting 都只剩
 *       subcutaneousTdd（enabled=true），无 meit 键。
 * 单号：REQ-20261218-009（SPEC-02 SPEC-06；现状红灯：MEIT 开启校验拒绝保存）。
 */
test('SC-MEIT-02 保存请求带 meit 字段被忽略照常保存', async function testScMeit02MeitIgnoredOnSave(t) {
  // 输入：空看板打开设置页（项目与数据卷装配就绪）
  const f = await i_openSettings(t, {});
  // 输入：直发带 meit 字段的保存请求（旧版界面请求形态）
  const r = await f.environment.http.request('POST', `/api/tasks/quality${f_PROJECT_QUERY}`, f_MEIT_SAVE_BODY);
  // 预期 1：保存不报错（现状：MEIT 开启校验失败拒绝）
  assert.equal(r.status, 200, `带 meit 字段的保存请求应成功（实际 ${r.status}：${JSON.stringify(r.json)}）`);
  assert.equal(r.json && r.json.ok, true, '保存响应应为 ok=true');
  // 预期 2：返回设置的 developmentTesting 不含 meit、皮下 TDD 已保存
  const dt = r.json && r.json.settings && r.json.settings.developmentTesting;
  assert.equal(dt && 'meit' in dt, false, '返回设置不应再含 meit 分区');
  assert.deepEqual(dt, { subcutaneousTdd: { enabled: true } }, '返回设置的 developmentTesting 应只剩皮下 TDD');
  // 预期 3：落盘设置同样无 meit（独立落卷核对，不只信响应）
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_PATH));
  assert.deepEqual(saved.developmentTesting, { subcutaneousTdd: { enabled: true } }, '落盘设置的 developmentTesting 应只剩皮下 TDD');
});

/**
 * 场景：保存设置后同步的项目托管文档不再含 MEIT 行——docs/testing-policy.md 与 AGENTS.md
 * 托管区块都只保留皮下 TDD 与覆盖率两行开关说明（SPEC-03 / SPEC-08）。
 * 输入：【文件】空看板；【接口】POST /api/tasks/quality 保存皮下 TDD 开启（保存成功即同步托管文档）。
 * 预期：两份托管文档均不含「MEIT / 模拟环境」字样；皮下 TDD 行为「开启」、覆盖率行为「关闭」；
 *       AGENTS.md 托管区块照常生成（含托管标记）。
 * 单号：REQ-20261218-009（SPEC-03 SPEC-08；现状红灯：生成物仍含「模拟环境（MEIT）」行）。
 */
test('SC-MEIT-03 托管规范文档不再生成 MEIT 行', async function testScMeit03PolicyDocNoMeit(t) {
  // 输入：空看板打开设置页，直发皮下 TDD 开启的保存请求
  const f = await i_openSettings(t, {});
  const r = await f.environment.http.request('POST', `/api/tasks/quality${f_PROJECT_QUERY}`, { developmentTesting: { subcutaneousTdd: { enabled: true } } });
  assert.equal(r.status, 200, `保存应成功（实际 ${r.status}：${JSON.stringify(r.json)}）`);
  // 预期 1：规范文档正文不再含 MEIT 行，开关行保留
  const doc = f.environment.fs.readTextFile(path.join(i_PROJECT_ROOT, 'docs', 'testing-policy.md'));
  assert.equal(doc.includes('MEIT') || doc.includes('模拟环境'), false, '规范文档不应再含 MEIT / 模拟环境字样');
  assert.ok(doc.includes('皮下测试驱动开发（Subcutaneous TDD）：开启'), '皮下 TDD 行应保持开启描述');
  assert.ok(doc.includes('项目分支覆盖率 100% 门槛：关闭'), '覆盖率门槛行应保持关闭描述');
  // 预期 2：AGENTS.md 托管区块同样不含 MEIT，且托管标记照常
  const agents = f.environment.fs.readTextFile(path.join(i_PROJECT_ROOT, 'AGENTS.md'));
  assert.equal(agents.includes('MEIT') || agents.includes('模拟环境'), false, 'AGENTS.md 托管区块不应再含 MEIT 字样');
  assert.ok(agents.includes('<!-- agent-team-board:testing-policy:start -->'), 'AGENTS.md 托管区块应照常生成');
  assert.ok(agents.includes('皮下测试驱动开发（Subcutaneous TDD）：开启'), 'AGENTS.md 托管区块应保留皮下 TDD 行');
});

/**
 * 场景：库选择核验接口随本单撤销——POST /api/development-testing/validate 返回标准 404，
 * 不再有兼容响应（SPEC-07）。
 * 输入：【文件】空看板；【接口】POST 旧校验路径（旧界面的请求形态）。
 * 预期：响应状态 404，错误为未知接口，无核验结果字段。
 * 单号：REQ-20261218-009（SPEC-07；现状红灯：路由仍在，核验返回 200）。
 */
test('SC-MEIT-04 库选择核验接口撤销后返回 404', async function testScMeit04ValidateRouteRemoved(t) {
  // 输入：空看板打开设置页，直发旧校验请求
  const f = await i_openSettings(t, {});
  const r = await f.environment.http.request('POST', `/api/development-testing/validate${f_PROJECT_QUERY}`, { selection: { stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: '/tmp/litenvi-node', revision: '1.0.0' } } });
  // 预期 1：旧路径落入未匹配分支，返回标准 404
  assert.equal(r.status, 404, `撤销后旧校验路径应返回 404（实际 ${r.status}：${JSON.stringify(r.json)}）`);
  // 预期 2：无核验结果字段（不做兼容响应）
  assert.equal(r.json && r.json.ok, undefined, '404 响应不应携带核验结果字段');
});

/**
 * 场景：增栈指南不再引用 MEIT_STACKS 白名单——指南里的技术栈说明改由自动识别承接，
 * 不再教人扩展一个已删除的白名单（SPEC-08）。
 * 输入：【文件】读取仓库真实指南 skills/references/stack-support.md（lite 卷对真实仓库根豁免）。
 * 预期：全文不含「MEIT_STACKS」与「MEIT」字样。
 * 单号：REQ-20261218-009（SPEC-08；现状红灯：指南仍引用 MEIT_STACKS 白名单句）。
 */
test('SC-MEIT-05 增栈指南不再引用 MEIT 白名单', async function testScMeit05GuideNoMeitStacks(t) {
  // 输入：空看板打开设置页（文件读经本例装配的 lite 卷，真实仓库根豁免回真实盘）
  const f = await i_openSettings(t, {});
  const doc = f.environment.fs.readTextFile(f_STACK_SUPPORT_PATH);
  // 预期 1：全文不含 MEIT_STACKS 与 MEIT 字样
  assert.equal(doc.includes('MEIT_STACKS'), false, '增栈指南不应再引用 MEIT_STACKS 白名单');
  assert.equal(doc.includes('MEIT'), false, '增栈指南不应再含 MEIT 字样');
});
