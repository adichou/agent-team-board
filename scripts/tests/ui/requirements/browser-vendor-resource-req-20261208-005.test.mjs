// REQ-20261208-005 同源依赖资源服务扩展的黑盒用例：看板页按包名加载剪贴板与事件观察门面
// （import map 映射 + 资源服务原样回源），白名单不暴露表外依赖，依赖缺失按模块给出可诊断
// 服务错误且恢复后回源完整。风格对齐 ui/tasks/browser-timer.test.mjs 的既有资源用例。
// BUG-20261213-005：REQ-20261208-006 退役 lite-browser-timer（依赖包内模块文件已删）后，本文件
// 不再读取该模块文件——顶层读取已退役依赖文件会让整个文件在加载期 ENOENT 崩溃（全量测试中断
// 本文件，守护断言全部失效）；故障注入也不再写回定时器模块（页面轮询已改原生 setInterval，周期
// gate 清理配对随退役删除），换卷窗口改经 pageClock 统一入口冻结页面轮询；已退役资源地址并入
// SC-RES-02 的白名单表外路径检查（404）。
// 环境边界：真实 atb serve + 真实浏览器共享页；资源服务读 litenvi-node 依赖文件（exclude 白名单
// 内真实盘），业务数据全落内存卷；故障形态经 lite-fs 卷替换构造（仓库根下除 node_modules 外留真实盘，
// 依赖包目录落进空卷）。缺失的造法与依赖包的安装位置无关：npm 装在仓库内或本地链接到仓库外，
// 包文件都不在真实磁盘范围内。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
const { readFileSync } = liteFs;
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { i_openReqBoard, i_boardData } from '../../lib/lite-board.mjs';

const f_CLIPBOARD_PATH = '/vendor/litenvi-node/lite-browser-clipboard.mjs';
const f_EVENTS_PATH = '/vendor/litenvi-node/lite-browser-events.mjs';
const f_CLIPBOARD_SPECIFIER = 'litenvi-node/lite-browser-clipboard.mjs';
const f_EVENTS_SPECIFIER = 'litenvi-node/lite-browser-events.mjs';
const f_CLIPBOARD_FILE = fileURLToPath(import.meta.resolve(f_CLIPBOARD_SPECIFIER));
const f_EVENTS_FILE = fileURLToPath(import.meta.resolve(f_EVENTS_SPECIFIER));
const f_CLIPBOARD_SOURCE = readFileSync(f_CLIPBOARD_FILE, 'utf8');
const f_EVENTS_SOURCE = readFileSync(f_EVENTS_FILE, 'utf8');

/**
 * 场景：看板页按包名动态导入剪贴板与事件观察两个页面端模块成功（import map 映射 + 同源资源
 * 服务按白名单回源），资源响应是依赖的完整源码、JS MIME 且禁止缓存。
 * 输入：【文件】空看板；【界面】打开看板首页后在页面内按包名动态导入两模块；
 * 【网络】经页面同源请求通道读取两个 /vendor 模块地址（带查询串验证路径匹配）。
 * 预期：两模块均可解析出默认导出；资源 200、内容与依赖包内文件逐字节一致、
 * content-type 为 JavaScript、观测账本记录到 no-store 缓存头。
 * 单号：REQ-20261208-005（SPEC-02 页面接线：import map + 资源服务）
 */
test('SC-RES-01 页面按包名加载剪贴板与事件观察门面且资源原样回源', async function test_SC_RES_01_页面按包名加载剪贴板与事件观察门面且资源原样回源(t) {
  // 输入：空看板，打开看板首页
  const f = await i_openReqBoard(t, i_boardData());
  const origin = new URL(f.page.url()).origin;
  // 预期 1：页面能按包名加载两个页面端模块（接线前该断言红灯：模块解析不到）
  const loaded = await f.page.evaluate(async (moduleNames) => {
    const results = {};
    for (const name of moduleNames) {
      try {
        const imported = await import(name);
        results[name] = Boolean(imported?.default);
      } catch {
        results[name] = false; // 模块解析失败：由用例本体的断言给出结论
      }
    }
    return results;
  }, [f_CLIPBOARD_SPECIFIER, f_EVENTS_SPECIFIER]);
  assert.equal(loaded[f_CLIPBOARD_SPECIFIER], true, `页面应能按包名加载 ${f_CLIPBOARD_SPECIFIER}（需要 import map 映射与同源资源服务提供该模块）`);
  assert.equal(loaded[f_EVENTS_SPECIFIER], true, `页面应能按包名加载 ${f_EVENTS_SPECIFIER}（需要 import map 映射与同源资源服务提供该模块）`);
  // 预期 2：资源服务原样回源两个模块（完整源码、JS MIME、no-store）
  for (const [modulePath, moduleSource] of [[f_CLIPBOARD_PATH, f_CLIPBOARD_SOURCE], [f_EVENTS_PATH, f_EVENTS_SOURCE]]) {
    const response = await f.page.request.get(`${origin}${modulePath}?v=1`);
    assert.equal(response.status(), 200, `${modulePath} 应可读取`);
    assert.equal(await response.text(), moduleSource, `${modulePath} 响应必须是依赖的完整源码`);
    assert.match(response.headers()['content-type'], /javascript/, `${modulePath} 必须使用 JavaScript MIME`);
    assert.equal(f.requests('GET', modulePath).at(-1).response.headers['cache-control'], 'no-store', `${modulePath} 生产处理器应禁止缓存模块`);
  }
});

/**
 * 场景：资源白名单只开放剪贴板与事件观察两个页面端模块——表外依赖文件、已退役地址、依赖目录
 * 与目录穿越形态一律 404，模块地址不接受写请求（POST 405）。
 * 输入：【文件】空看板；【网络】经页面同源请求通道访问非白名单 /vendor 路径与 POST 模块地址。
 * 预期：非白名单路径全部 404 不泄露依赖目录（含 REQ-20261208-006 已退役的 lite-browser-timer
 * 地址——BUG-20261213-005 起并入本组检查）；POST 模块地址返回 405。
 * 单号：REQ-20261208-005（SPEC-02 页面接线：白名单安全约束）；BUG-20261213-005（已退役地址并入）
 */
test('SC-RES-02 资源白名单不暴露表外依赖且模块地址不接受写请求', async function test_SC_RES_02_资源白名单不暴露表外依赖且模块地址不接受写请求(t) {
  // 输入：空看板，打开看板首页
  const f = await i_openReqBoard(t, i_boardData());
  const origin = new URL(f.page.url()).origin;
  // 预期 1：非白名单资源 404（含目录穿越形态与已退役的定时器模块地址），不暴露依赖目录其他文件
  for (const pathname of ['/vendor/litenvi-node/', '/vendor/litenvi-node/package.json', '/vendor/litenvi-node/lite-fs.mjs', '/vendor/litenvi-node/lite-http.mjs', '/vendor/litenvi-node/lite-browser-timer.mjs', '/vendor/litenvi-node/%2e%2e/package.json']) {
    const missing = await f.page.request.get(`${origin}${pathname}`);
    assert.equal(missing.status(), 404, `${pathname} 不得暴露其他依赖资源`);
  }
  // 预期 2：模块地址不接受写请求
  const post = await f.page.request.post(`${origin}${f_CLIPBOARD_PATH}`);
  assert.equal(post.status(), 405, '模块地址不能接受写请求');
});

/**
 * 场景：两个新模块的依赖文件缺失返回按模块可定位的服务错误（不泄露磁盘路径），
 * 依赖恢复后原样回源。故障口径对齐 ui/tasks/browser-timer.test.mjs 的既有「模块故障」用例：
 * lite-fs 换成不含依赖模块的内存卷（仓库根留真实盘），缺失即真实世界的「依赖不可读」。
 * 输入：【文件】空看板；【环境】经 pageClock 统一入口打开（页面时钟预装并暂停——轮询已改
 * 原生 setInterval，BUG-20261213-005 起用冻结时钟保证换卷窗口内不产生页面轮询读写，替代退役
 * 前的定时器模块写回装配）；页面留在看板首页（import map 在位）后 lite-fs 卷替换，两个模块
 * 保持缺失，恢复阶段写回剪贴板模块源码。
 * 预期：缺失期间 500 且文案按模块可定位（browser clipboard/events unavailable）；恢复后 200
 * 且内容与依赖包内文件一致。
 * 单号：REQ-20261208-005（SPEC-02 页面接线：故障可诊断）；BUG-20261213-005（装配去 timer 化）
 */
test('SC-RES-03 模块缺失返回可诊断服务错误且恢复后原样回源', async function test_SC_RES_03_模块缺失返回可诊断服务错误且恢复后原样回源(t) {
  // 输入：pageClock 冻结页面轮询后打开看板首页，再把内存卷换成不含依赖模块的新卷，本例结束
  // 卸载。仓库根下除 node_modules 以外的条目留真实盘；node_modules 不留——依赖包经 npm 装在
  // 仓库内时在其中，经本地链接装在仓库外时本就不在真实磁盘范围内，两种位置读到的都是空卷里
  // 不存在的文件
  const f = await i_openReqBoard(t, i_boardData({ pageClock: true }));
  const origin = new URL(f.page.url()).origin;
  liteFs.t_unmock();
  const f_REPOSITORY_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
  const f_REAL_DISK_ENTRIES = liteFs.readdirSync(f_REPOSITORY_ROOT, { withFileTypes: true })
    .filter((entry) => entry.name !== 'node_modules')
    .map((entry) => path.join(f_REPOSITORY_ROOT, entry.name));
  liteFs.t_mock({ exclude: f_REAL_DISK_ENTRIES });
  t.after(() => liteFs.t_unmock());
  // 预期 1：依赖缺失返回 500，文案按模块可定位且不泄露物理路径
  const missingClipboard = await f.page.request.get(`${origin}${f_CLIPBOARD_PATH}`);
  assert.equal(missingClipboard.status(), 500, '剪贴板模块缺失应明确返回服务错误');
  assert.equal(await missingClipboard.text(), 'browser clipboard unavailable', '剪贴板模块故障响应按模块给文案且不泄露磁盘路径');
  const missingEvents = await f.page.request.get(`${origin}${f_EVENTS_PATH}`);
  assert.equal(missingEvents.status(), 500, '事件观察模块缺失应明确返回服务错误');
  assert.equal(await missingEvents.text(), 'browser events unavailable', '事件观察模块故障响应按模块给文案且不泄露磁盘路径');
  // 预期 2：依赖恢复后返回原始字节
  liteFs.mkdirSync(path.dirname(f_CLIPBOARD_FILE), { recursive: true });
  liteFs.writeFileSync(f_CLIPBOARD_FILE, f_CLIPBOARD_SOURCE);
  const restored = await f.page.request.get(`${origin}${f_CLIPBOARD_PATH}`);
  assert.equal(restored.status(), 200, '依赖恢复后应可重试读取');
  assert.equal(await restored.text(), f_CLIPBOARD_SOURCE, '恢复后的模块内容必须完整');
});
