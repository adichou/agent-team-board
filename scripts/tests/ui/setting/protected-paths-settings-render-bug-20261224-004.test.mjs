// BUG-20261224-004 红灯用例：设置页「受保护路径」分区按接口结果渲染，不再停留占位语。
// 真实页面黑盒：lite 装配（内存卷 + 真实服务端），打开设置页后观察 #protectedPathsBlock
// 的回填结果。当前缺陷：f_loadProtectedPathsView 调用 fetchProtectedPaths() 漏传
// components，调用瞬间同步抛错，而分区此时还没进页面，catch 里取不到分区，错误被丢弃
// ——占位语「正在读取受保护路径清单…」永不消失。
// 红灯口径：等待回填的 poll 超时由用例捕获后以 assert 失败收口（ERR_ASSERTION），
// 不让等待超时本身充当失败形态。
// 单号：REQ-20261224-003（分区随「项目目录」面板迁入，打开面板与定位选择器由「任务流程 /
// #settings-flow」同步修订为「项目目录 / #settings-dirs」，四种形态的展示行为断言原样保留）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 占位语（渲染壳的初始文案）。
const f_PLACEHOLDER = '正在读取受保护路径清单…';
// 受保护路径分区与其回填块（REQ-20261224-003：分区迁入「项目目录」面板）。
const f_SECTION_SEL = '#settings-dirs section[aria-label="受保护路径"]';

// 准备：打开设置页「项目目录」面板，返回受保护路径分区与回填块。分区壳随面板同步渲染，
// 这里只断言壳可见（就绪信号，与接口结果无关）。
async function f_openProtectedPathsSection(t, options = {}) {
  const f = await i_openSettings(t, { panel: '项目目录', ...options });
  const section = f.page.locator(f_SECTION_SEL);
  await expect(section, '受保护路径分区应随任务流程面板同步渲染').toBeVisible();
  return { f, section, block: section.locator('#protectedPathsBlock') };
}

// 观测：等待回填块离开占位语（真实完成信号是接口结果渲染完成）。修复后毫秒级完成；
// 未修复时占位语永不消失、poll 超时——由调用方捕获后以 assert 收口，不把超时当红灯形态。
async function f_waitBlockFilled(block) {
  try {
    await expect.poll(async () => !(await block.innerText()).includes(f_PLACEHOLDER),
      { timeout: 5_000, message: '受保护路径分区应按接口结果回填、离开占位语' }).toBe(true);
    return true;
  } catch {
    return false;
  }
}

/** 场景：清单存在且有模式时，分区显示清单文件位置与生效模式列表。
 * 输入：【文件】仓库根 arch/protected-paths.json 声明 paths: ["hooks/**", "arch/**"]；【界面】打开设置 → 项目目录面板。
 * 预期：分区离开占位语，显示清单文件 arch/protected-paths.json、生效模式 2 条及两条模式本身。
 * 单号：BUG-20261224-004（EXPECT-01）；单号：REQ-20261224-003（打开面板与分区定位随迁移修订，展示断言原样保留）
 */
test('SC-01 清单正常返回时分区显示文件位置与模式列表', async function testProtectedPathsListRendered(t) {
  // 输入：种子一份合法清单并打开设置页
  const { f, block } = await f_openProtectedPathsSection(t, { seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`,
      JSON.stringify({ version: 1, paths: ['hooks/**', 'arch/**'] }));
  } });
  // 预期 1：分区按接口结果回填，不停留占位语（红灯：读取调用同步抛错、占位语永不消失）
  const filled = await f_waitBlockFilled(block);
  assert.ok(filled, '打开设置页后分区应按接口结果回填，不得一直停留在「正在读取受保护路径清单…」占位语（BUG-20261224-004：读取漏传 components 同步抛错且错误被丢弃）');
  // 预期 2：显示清单文件位置与生效模式列表
  await expect(block, '分区应显示清单文件位置').toContainText('清单文件：');
  await expect(block, '分区应显示清单文件 arch/protected-paths.json').toContainText('arch/protected-paths.json');
  await expect(block, '分区应显示生效模式条数').toContainText('当前生效 2 条模式');
  await expect(block, '分区应列出模式 hooks/**').toContainText('hooks/**');
  await expect(block, '分区应列出模式 arch/**').toContainText('arch/**');
  // 预期 3：读取请求恰好发出一次（只读展示不重复拉取）
  assert.equal(f.requests('GET', '/api/protected-paths').length, 1, '打开设置页应恰好发起一次受保护路径读取请求');
});

/** 场景：仓库根没有清单文件时，分区显示未配置提示与行为说明。
 * 输入：【文件】不放置 arch/protected-paths.json；【界面】打开设置 → 项目目录面板。
 * 预期：分区离开占位语，显示「未配置（仓库根没有 arch/protected-paths.json）」与「所有上报照常自动合回」说明。
 * 单号：BUG-20261224-004（EXPECT-02）；单号：REQ-20261224-003（打开面板与分区定位随迁移修订，展示断言原样保留）
 */
test('SC-02 清单未配置时分区显示未配置提示', async function testProtectedPathsMissingNotice(t) {
  // 输入：无清单项目，直接打开设置页
  const { block } = await f_openProtectedPathsSection(t);
  // 预期：分区按接口结果回填为未配置提示（红灯：占位语永不消失）
  const filled = await f_waitBlockFilled(block);
  assert.ok(filled, '无清单时分区应显示未配置提示，不得一直停留在「正在读取受保护路径清单…」占位语（BUG-20261224-004）');
  await expect(block, '分区应显示未配置提示').toContainText('未配置（仓库根没有 arch/protected-paths.json）');
  await expect(block, '未配置提示应说明上报行为不变').toContainText('所有上报照常自动合回');
});

/** 场景：清单存在但 JSON 损坏时，分区显示解析错误与修复指引。
 * 输入：【文件】arch/protected-paths.json 内容为半截 JSON；【界面】打开设置 → 项目目录面板。
 * 预期：分区离开占位语，显示「清单无法解析」与「请修复 arch/protected-paths.json」指引，不做增删改。
 * 单号：BUG-20261224-004（EXPECT-03）；单号：REQ-20261224-003（打开面板与分区定位随迁移修订，展示断言原样保留）
 */
test('SC-03 清单损坏时分区显示解析错误与修复指引', async function testProtectedPathsBrokenNotice(t) {
  // 输入：种子一份 JSON 损坏的清单并打开设置页
  const { block } = await f_openProtectedPathsSection(t, { seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`, '{ "version": 1, "paths": ');
  } });
  // 预期：分区按接口结果回填为解析错误（红灯：占位语永不消失）
  const filled = await f_waitBlockFilled(block);
  assert.ok(filled, '清单损坏时分区应显示解析错误，不得一直停留在「正在读取受保护路径清单…」占位语（BUG-20261224-004）');
  await expect(block, '分区应显示清单无法解析').toContainText('清单无法解析');
  await expect(block, '分区应给出修复指引').toContainText('请修复 arch/protected-paths.json 后再看板重试');
});

/** 场景：清单读取接口失败时，分区在分区内显示「读取失败：原因」。
 * 输入：【网络】GET /api/protected-paths 注入 503（body.error=受保护路径清单暂不可读）；【界面】打开设置 → 项目目录面板。
 * 预期：分区离开占位语，显示「读取失败：受保护路径清单暂不可读」，请求真实发出恰好一次。
 * 单号：BUG-20261224-004（EXPECT-04）；单号：REQ-20261224-003（打开面板与分区定位随迁移修订，展示断言原样保留）
 */
test('SC-04 读取失败时分区内显示失败原因', async function testProtectedPathsFetchErrorShown(t) {
  // 输入：注入读取失败并打开设置页
  const { f, block } = await f_openProtectedPathsSection(t, {
    faults: [{ method: 'GET', path: '/api/protected-paths', status: 503, body: { error: '受保护路径清单暂不可读' } }],
  });
  // 预期：分区按接口结果回填为失败提示（红灯：读取调用在发请求前就同步抛错，请求也不会发出）
  const filled = await f_waitBlockFilled(block);
  assert.ok(filled, '读取失败时分区应显示「读取失败：原因」，不得一直停留在「正在读取受保护路径清单…」占位语（BUG-20261224-004）');
  await expect(block, '分区应显示失败原因').toContainText('读取失败：受保护路径清单暂不可读');
  // 预期 2：请求真实发出恰好一次（红灯佐证：缺陷下请求从未发出）
  assert.equal(f.requests('GET', '/api/protected-paths').length, 1, '读取失败场景也应恰好发起一次受保护路径读取请求');
});
