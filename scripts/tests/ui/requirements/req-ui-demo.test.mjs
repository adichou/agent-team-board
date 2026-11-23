// 条目 REQ-20260928-002 自带 ui-demo.html 演示页浏览器功能用例：真实浏览器按 file:// 打开
// 真实条目演示工件（单文件、localStorage 持久），覆盖浏览/编辑模式与拖拽、越界钳制、保存
// 成功与模拟失败、刷新恢复、恢复初始布局、四场景切换与未保存标记保持。用例注释格式：用例
// 上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import liteFs from 'litenvi-node/lite-fs.mjs';
const { readFileSync, statSync, existsSync } = liteFs;
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard } from '../../lib/lite-board.mjs';

const f_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_DEMO_FILE = path.join(f_REPO_ROOT, 'agent-team-board', 'data', 'requirements', 'REQ-20260928-002', 'ui-demo.html');
const f_demoUrl = () => pathToFileURL(f_DEMO_FILE).href;

// 画布元素以 data-id 标识（演示页 dataset.id 口径）；控件（#save/#reset 等）为真实 id
const f_posOf = (page, id) => page.locator(`[data-id="${id}"]`).evaluate((el) => ({ left: el.style.left, top: el.style.top }));

async function f_drag(page, id, dx, dy) {
  const box = await page.locator(`[data-id="${id}"]`).boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.mouse.up();
}

/** 场景：浏览模式只读与编辑模式拖拽——默认浏览徽标、元素不响应拖拽、保存禁用；开编辑后
 * 徽标与画布进入 editing 态、拖拽生效并记「有未保存调整」。真实浏览器真实指针事件。
 * 单号 REQ-20260928-002（来源 req-20260928-002.test.mjs）。 */
test('SC-REQ-DEMO-01 浏览只读与编辑拖拽', async function test_SC_REQ_DEMO_01_浏览只读与编辑拖拽(t) {
  // 输入：打开演示页（真实浏览器）
  const f = await i_openBoard(t);
  await f.page.goto(f_demoUrl());
  // 预期 1：默认浏览模式——徽标浏览态、无未保存标记、保存禁用
  await expect(f.page.locator('#modeBadge'), "默认浏览模式——徽标浏览态、无未保存标记、保存禁用：f.page.locator('#modeBadge')").toHaveText('浏览模式');
  await expect(f.page.locator('#dirtyBadge'), "默认浏览模式——徽标浏览态、无未保存标记、保存禁用：f.page.locator('#dirtyBadge')").toBeHidden();
  await expect(f.page.locator('#save'), "默认浏览模式——徽标浏览态、无未保存标记、保存禁用：f.page.locator('#save')").toBeDisabled();
  // 输入：浏览模式下拖拽 cardB
  const before = await f_posOf(f.page, 'cardB');
  await f_drag(f.page, 'cardB', 120, 60);
  // 预期 2：浏览模式拖拽被忽略（位置不变、标记不出现）
  assert.deepEqual(await f_posOf(f.page, 'cardB'), before, '浏览模式拖拽应被忽略');
  await expect(f.page.locator('#dirtyBadge'), "浏览模式拖拽被忽略（位置不变、标记不出现）：f.page.locator('#dirtyBadge')").toBeHidden();
  // 输入：开启编辑模式
  await f.page.locator('#editMode').check();
  // 预期 3：编辑徽标与画布 editing 态
  await expect(f.page.locator('#modeBadge'), "编辑徽标与画布 editing 态：f.page.locator('#modeBadge')").toContainText('编辑模式');
  await expect(f.page.locator('#canvas'), "编辑徽标与画布 editing 态：f.page.locator('#canvas')").toHaveClass(/editing/);
  // 输入：编辑模式拖拽 cardB
  await f_drag(f.page, 'cardB', 120, 60);
  // 预期 4：位置变化、反馈已移动、未保存标记出现、保存可用
  assert.notEqual((await f_posOf(f.page, 'cardB')).left, before.left, '编辑模式拖拽应改变位置');
  await expect(f.page.locator('#feedback'), "位置变化、反馈已移动、未保存标记出现、保存可用：f.page.locator('#feedback')").toContainText('已移动');
  await expect(f.page.locator('#dirtyBadge'), "位置变化、反馈已移动、未保存标记出现、保存可用：f.page.locator('#dirtyBadge')").toBeVisible();
  await expect(f.page.locator('#save'), "位置变化、反馈已移动、未保存标记出现、保存可用：f.page.locator('#save')").toBeEnabled();
});

/** 场景：越界钳制与保存/刷新恢复/还原初始——拖出边界被钳制在画布内；保存写入 localStorage
 * 并清未保存标记；刷新后恢复已存位置并提示来源；恢复初始布局清存储还原位置。
 * 单号 REQ-20260928-002（来源 req-20260928-002.test.mjs）。 */
test('SC-REQ-DEMO-02 钳制与保存刷新恢复', async function test_SC_REQ_DEMO_02_钳制与保存刷新恢复(t) {
  // 输入：打开演示页（大视口消除滚动条——钳制按拖拽时刻画布宽计算，滚动条出现会改变 clientWidth）、开编辑模式
  const f = await i_openBoard(t);
  await f.page.setViewportSize({ width: 1280, height: 1400 });
  await f.page.goto(f_demoUrl());
  await f.page.locator('#editMode').check();
  // 输入：拖前测量画布与元素模型宽（演示页按模型宽 e.w 钳制，对应 computed width 而非
  // 含 padding 的 offsetWidth），把宽元素 top 拖向画布右上方远处
  const geom = await f.page.evaluate(() => {
    const c = document.querySelector('#canvas'), el = document.querySelector('[data-id="top"]');
    return { cw: c.clientWidth, w: parseFloat(getComputedStyle(el).width) };
  });
  await f_drag(f.page, 'top', 4000, -2000);
  // 预期 1：位置被钳制在画布内（左 ≥2、右 ≤ 拖拽时刻画布宽-元素宽-2、上 ≥2）
  const pos = await f.page.evaluate(() => {
    const el = document.querySelector('[data-id="top"]');
    return { left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
  });
  assert.ok(pos.left >= 2 && pos.left <= geom.cw - geom.w - 2 + 1,
    `横向应钳制在画布内：left=${pos.left} 界限 2..${geom.cw - geom.w - 2}`);
  assert.ok(pos.top >= 2, `纵向应钳制在画布内：top=${pos.top}`);
  // 输入：恢复初始布局清场，再拖 cardA 后保存
  await f.page.locator('#reset').click();
  await expect(f.page.locator('#feedback'), "位置被钳制在画布内（左 ≥2、右 ≤ 拖拽时刻画布宽-元素宽-2、上 ≥2）：f.page.locator('#feedback')").toContainText('已恢复初始布局');
  await f_drag(f.page, 'cardA', 160, 90);
  await f.page.locator('#save').click();
  // 预期 2：保存成功反馈、未保存标记清除、localStorage 写入布局
  await expect(f.page.locator('#feedback'), "保存成功反馈、未保存标记清除、localStorage 写入布局：f.page.locator('#feedback')").toContainText('已保存');
  await expect(f.page.locator('#dirtyBadge'), "保存成功反馈、未保存标记清除、localStorage 写入布局：f.page.locator('#dirtyBadge')").toBeHidden();
  const stored = await f.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), 'atb-req-20260928-002-layout');
  assert.ok(stored && stored.pos && stored.pos.cardA && Number.isFinite(stored.pos.cardA.x), 'localStorage 应记录 cardA 新位置');
  const saved = await f_posOf(f.page, 'cardA');
  assert.equal(stored.pos.cardA.x, parseFloat(saved.left), '存储 x 应与页面位置一致');
  // 输入：刷新页面
  await f.page.reload();
  // 预期 3：启动恢复已保存位置并提示来源
  await expect(f.page.locator('#feedback'), "启动恢复已保存位置并提示来源：f.page.locator('#feedback')").toContainText('已恢复上次保存的布局');
  assert.deepEqual(await f_posOf(f.page, 'cardA'), saved, '刷新后应恢复已保存位置');
  // 输入：点击恢复初始布局
  await f.page.locator('#editMode').check();
  await f.page.locator('#reset').click();
  // 预期 4：还原初始位置（cardA x=20 y=80）且存储清除
  assert.deepEqual(await f_posOf(f.page, 'cardA'), { left: '20px', top: '80px' }, '应还原初始布局');
  const raw = await f.page.evaluate((key) => localStorage.getItem(key), 'atb-req-20260928-002-layout');
  assert.equal(raw, null, '恢复初始布局应清除存储');
});

/** 场景：模拟保存失败不谎报——勾选「模拟保存失败」后保存报错（error 样式）、不写存储、
 * 可重试；取消模拟后重试保存成功。 单号 REQ-20260928-002（来源 req-20260928-002.test.mjs）。 */
test('SC-REQ-DEMO-03 模拟保存失败不谎报', async function test_SC_REQ_DEMO_03_模拟保存失败不谎报(t) {
  // 输入：打开演示页、开编辑、拖动 cardB、勾选模拟失败
  const f = await i_openBoard(t);
  await f.page.goto(f_demoUrl());
  await f.page.locator('#editMode').check();
  await f_drag(f.page, 'cardB', 100, 40);
  await f.page.locator('#failSave').check();
  await f.page.locator('#save').click();
  // 预期 1：失败如实提示（错误样式）、不写存储、保存可重试、未保存标记保持
  await expect(f.page.locator('#feedback'), "失败如实提示（错误样式）、不写存储、保存可重试、未保存标记保持：f.page.locator('#feedback')").toContainText('保存失败');
  await expect(f.page.locator('#feedback'), "失败如实提示（错误样式）、不写存储、保存可重试、未保存标记保持：f.page.locator('#feedback')").toHaveClass(/error/);
  const raw = await f.page.evaluate((key) => localStorage.getItem(key), 'atb-req-20260928-002-layout');
  assert.equal(raw, null, '失败不得写存储');
  await expect(f.page.locator('#save'), "失败如实提示（错误样式）、不写存储、保存可重试、未保存标记保持：f.page.locator('#save')").toBeEnabled();
  await expect(f.page.locator('#dirtyBadge'), "失败如实提示（错误样式）、不写存储、保存可重试、未保存标记保持：f.page.locator('#dirtyBadge')").toBeVisible();
  // 输入：取消模拟失败再保存
  await f.page.locator('#failSave').uncheck();
  await f.page.locator('#save').click();
  // 预期 2：重试保存成功
  await expect(f.page.locator('#feedback'), "重试保存成功：f.page.locator('#feedback')").toContainText('已保存');
});

/** 场景：四场景状态切换——空态无元素且保存禁用；加载态可模拟完成回正常；失败态可重试；
 * 拖出未保存调整后场景往返标记不丢失、仍可保存。
 * 单号 REQ-20260928-002（来源 req-20260928-002.test.mjs）。 */
test('SC-REQ-DEMO-04 场景切换与未保存保持', async function test_SC_REQ_DEMO_04_场景切换与未保存保持(t) {
  // 输入：打开演示页、开编辑模式
  const f = await i_openBoard(t);
  await f.page.goto(f_demoUrl());
  await f.page.locator('#editMode').check();
  // 输入：切空态
  await f.page.locator('#scenario').selectOption('empty');
  // 预期 1：空态画布无元素提示、保存禁用、无 editing 态（不可拖拽）
  await expect(f.page.locator('#canvas'), "空态画布无元素提示、保存禁用、无 editing 态（不可拖拽）：f.page.locator('#canvas')").toContainText('空态');
  await expect(f.page.locator('#save'), "空态画布无元素提示、保存禁用、无 editing 态（不可拖拽）：f.page.locator('#save')").toBeDisabled();
  assert.equal(await f.page.locator('#canvas').evaluate((el) => el.className.trim()), '', '空态不应有 editing 态');
  // 输入：切加载态并点「模拟加载完成」
  await f.page.locator('#scenario').selectOption('loading');
  await expect(f.page.locator('#canvas'), "空态画布无元素提示、保存禁用、无 editing 态（不可拖拽）：f.page.locator('#canvas')").toContainText('布局加载中');
  await f.page.locator('#loaded').click();
  // 预期 2：回到正常场景，元素恢复
  await expect(f.page.locator('#feedback'), "回到正常场景，元素恢复：f.page.locator('#feedback')").toContainText('布局加载完成');
  await expect(f.page.locator('#scenario'), "回到正常场景，元素恢复：f.page.locator('#scenario')").toHaveValue('normal');
  // 输入：切失败态并点重试
  await f.page.locator('#scenario').selectOption('error');
  await expect(f.page.locator('#canvas'), "回到正常场景，元素恢复：f.page.locator('#canvas')").toContainText('布局加载失败');
  await f.page.locator('#retry').click();
  // 预期 3：重试成功回到正常
  await expect(f.page.locator('#feedback'), "重试成功回到正常：f.page.locator('#feedback')").toContainText('重试成功');
  await expect(f.page.locator('#scenario'), "重试成功回到正常：f.page.locator('#scenario')").toHaveValue('normal');
  // 输入：拖出未保存调整后场景往返（empty → normal）
  await f_drag(f.page, 'actions', 60, 50);
  await expect(f.page.locator('#dirtyBadge'), "重试成功回到正常：f.page.locator('#dirtyBadge')").toBeVisible();
  await f.page.locator('#scenario').selectOption('empty');
  await f.page.locator('#scenario').selectOption('normal');
  // 预期 4：未保存标记不丢失、保存仍可用且成功
  await expect(f.page.locator('#dirtyBadge'), "未保存标记不丢失、保存仍可用且成功：f.page.locator('#dirtyBadge')").toBeVisible();
  await f.page.locator('#save').click();
  await expect(f.page.locator('#feedback'), "未保存标记不丢失、保存仍可用且成功：f.page.locator('#feedback')").toContainText('已保存');
});

/** 场景：演示工件单文件契约（S1/S3 静态面，浏览器不可见部分）——无外链资源与模块依赖、
 * 含条目编号锚点、README 相对链接演示文件且大小合理。真实页面零 http(s) 外链请求由
 * SC-REQ-DEMO-01 的资源账本另证。 单号 REQ-20260928-002（来源 req-20260928-002.test.mjs）。 */
test('SC-REQ-DEMO-05 演示工件单文件契约', async function test_SC_REQ_DEMO_05_演示工件单文件契约(t) {
  // 输入：读入真实演示页源码与条目 README
  const demo = readFileSync(f_DEMO_FILE, 'utf8');
  // 预期 1：单文件——内联 style/script、无外链与模块依赖
  assert.match(demo, /^<!doctype html>/i, 'doctype 开头');
  assert.ok(demo.includes('<style>') && demo.includes('<script>'), '内联 style 与 script');
  assert.doesNotMatch(demo, /<script\s+src=/i, '无 script src 外链');
  assert.doesNotMatch(demo, /<link\b/i, '无 link 外链样式');
  assert.doesNotMatch(demo, /https?:\/\//, '整文件无 http(s) URL');
  assert.doesNotMatch(demo, /import\s|require\(/, '无模块依赖与构建痕迹');
  assert.ok(demo.includes('REQ-20260928-002'), '含条目编号锚点');
  // 预期 2：README 相对链接演示文件，文件在条目目录内且大小合理
  const itemDir = path.dirname(f_DEMO_FILE);
  const readme = readFileSync(path.join(itemDir, 'README.md'), 'utf8');
  assert.match(readme, /\[打开可交互界面演示\]\(\.\/ui-demo\.html\)/, 'README 相对链接演示');
  assert.ok(existsSync(f_DEMO_FILE), '演示文件存在');
  const size = statSync(f_DEMO_FILE).size;
  assert.ok(size > 1000 && size < 2 * 1024 * 1024, `演示文件大小合理（${size} 字节）`);
});
