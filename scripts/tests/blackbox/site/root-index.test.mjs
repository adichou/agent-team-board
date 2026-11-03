// 仓库根 index.html 产品落地页浏览器功能用例：落地页是发布执行器识别的 webapp 静态入口，
// 发布回验会 GET 首页并检查 body 含版本号——这里用真实浏览器按 file:// 打开真实仓库根工件，
// 覆盖渲染结构、自包含零外链请求、版本号可见、双语区、四类文案、复制按钮交互；源码级自包含
// 与 package.json 静态形态以 node 断言随附（同单资产契约，不经页面）。用例注释格式：用例上方
// 一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard } from '../lite-board.mjs';

// 真实仓库根（blackbox/site/ 上溯四级）：落地页与 package.json 都是发布流水线识别的真实工件，
// 走真实盘（lite 卷排除真实仓库根），不做内存副本
const REPO_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const LANDING_FILE = path.join(REPO_ROOT, 'index.html');
const landingUrl = () => pathToFileURL(LANDING_FILE).href;
const landingSource = () => readFileSync(LANDING_FILE, 'utf8');

/** 场景：落地页真实渲染结构与自包含（T01/T02/T07 浏览器面）——标题与中文渲染正常、四区块可见、
 * 页面生命周期内零 http(s) 外链资源请求（发布形态为完全离线单文件）。内联脚本存在由 SC-SITE-09
 * 复制交互真实生效佐证。 单号 REQ-20260916-002（来源 root-index-webapp-entry-20260916-002.test.mjs）。 */
test('SC-SITE-13 落地页渲染结构与自包含', async t => {
  // 输入：真实浏览器打开仓库根落地页
  const f = await openBoard(t);
  await f.page.goto(landingUrl());
  // 预期 1：文档结构齐备——标题含产品名且中文不乱码（UTF-8 生效）、html lang 中文起始
  await expect(f.page).toHaveTitle(/Agent Team Board .+v1\.0\.0/);
  await expect(f.page.locator('html')).toHaveAttribute('lang', /^zh/);
  // 预期 2：四个内容区块真实渲染（产品介绍/核心能力/快速启动/Electron）
  await expect(f.page.locator('#intro h2')).toContainText('产品介绍');
  await expect(f.page.locator('#capabilities h2')).toContainText('核心能力');
  await expect(f.page.locator('#quickstart h2')).toContainText('快速启动');
  await expect(f.page.locator('#electron h2')).toContainText('Electron');
  // 预期 3：页面资源账本零 http(s) 外链请求（内联样式/脚本不产生资源项，出现即违约）
  const external = await f.page.evaluate(() => performance.getEntriesByType('resource')
    .map((entry) => entry.name).filter((name) => /^https?:/i.test(name)));
  assert.deepEqual(external, [], '落地页不得发起任何 http(s) 外链资源请求');
});

/** 场景：版本号可见与双语/内容完整性（T03/T04/T05 浏览器面）——发布回验 body.includes(版本号)
 * 口径的版本串在徽标与页脚可见；主体中文 + English Summary 英文摘要区；启动说明四类文案齐备。
 * 单号 REQ-20260916-002（来源 root-index-webapp-entry-20260916-002.test.mjs）。 */
test('SC-SITE-14 版本号与双语内容完整', async t => {
  // 输入：打开落地页
  const f = await openBoard(t);
  await f.page.goto(landingUrl());
  // 预期 1：版本号 v1.0.0 在顶部徽标与页脚可见（webapp-verify body.includes('1.0.0') 口径成立）
  await expect(f.page.locator('.version-badge')).toHaveText('v1.0.0');
  await expect(f.page.locator('footer')).toContainText('版本 1.0.0');
  // 预期 2：英文摘要区可见且标注 lang="en"，含 English Summary 标题
  const en = f.page.locator('#english-summary');
  await expect(en).toBeVisible();
  await expect(en).toHaveAttribute('lang', 'en');
  await expect(en.getByRole('heading')).toContainText('English Summary');
  // 预期 3：快速启动与 Electron 文案齐备（server.mjs、8888 端口、npm run app / npm run dist）
  const quickstart = f.page.locator('#quickstart');
  await expect(quickstart).toContainText('server.mjs');
  await expect(quickstart).toContainText('8888');
  await expect(f.page.locator('#electron')).toContainText('npm run app');
  await expect(f.page.locator('#electron')).toContainText('npm run dist');
});

/** 场景：复制按钮内联脚本真实生效（T07 交互面）——点击命令卡复制按钮写入剪贴板并反馈「已复制」，
 * 约 1.5s 后自动还原；无任何网络请求参与（离线单文件交互自包含）。 单号 REQ-20260916-002（来源 root-index-webapp-entry-20260916-002.test.mjs）。 */
test('SC-SITE-15 复制按钮交互自包含', async t => {
  // 输入：打开落地页，点击第一个命令卡（atb init）的复制按钮
  const f = await openBoard(t);
  await f.page.goto(landingUrl());
  const card = f.page.locator('#quickstart .code-card').first();
  const btn = card.locator('.copy-btn');
  await btn.click();
  // 预期 1：按钮进入「已复制」完成态，剪贴板内容与命令文本一致（内联脚本经 navigator.clipboard 生效）
  await expect(btn).toHaveText('已复制');
  await expect(btn).toHaveClass(/done/);
  assert.equal(await clipboard(f), 'node <插件>/scripts/atb.mjs init', '剪贴板应为命令全文');
  // 预期 2：约 1.5s 后按钮自动还原（1500ms 定时器），完成态移除
  await expect.poll(() => btn.textContent(), { timeout: 3000 }).toBe('复制');
  await expect(btn).not.toHaveClass(/done/);
  // 预期 3：整个交互零网络请求（无 fetch/XHR 参与的离线交互）
  const external = await f.page.evaluate(() => performance.getEntriesByType('resource')
    .map((entry) => entry.name).filter((name) => /^https?:/i.test(name)));
  assert.deepEqual(external, [], '复制交互不得产生任何网络请求');
});

/** 场景：资产静态形态契约（T02/T06/T07 源码面，浏览器不可见部分）——落地页源码无外链资源与
 * 打包器痕迹、仅页内锚点、内联脚本存在且无网络 API；package.json 保持无 scripts.build 且版本
 * 0.1.0 不动（静态形态判定不被破坏）。 单号 REQ-20260916-002（来源 root-index-webapp-entry-20260916-002.test.mjs）。 */
test('SC-SITE-16 落地页与 package.json 静态形态', async t => {
  // 输入：读入真实落地页源码与 package.json
  const html = landingSource();
  // 预期 1：无任何外链资源（http src/href、外链脚本、link、@import），href 仅页内锚点
  assert.doesNotMatch(html, /\b(src|href|poster|data)\s*=\s*["']https?:\/\//i, '不得有 http(s) 外链资源');
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i, '不得有外链脚本');
  assert.doesNotMatch(html, /<link\b/i, '不得有 link 外链');
  assert.doesNotMatch(html, /@import\b/i, 'CSS 不得 @import 外链');
  for (const href of [...html.matchAll(/\bhref\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]))
    assert.ok(href.startsWith('#'), `href 只允许页内锚点，实际：${href}`);
  // 预期 2：无打包器产物痕迹（/assets/ 路径、.js 模块外链、构建工具标识）
  assert.doesNotMatch(html, /\/assets\//, '不得引用打包器产物路径');
  assert.doesNotMatch(html, /\bsrc\s*=\s*["'][^"']*\.js["']/i, '不得外链 .js 模块');
  assert.doesNotMatch(html, /\b(vite|astro|vue-cli|nuxt|react-scripts)\b/i, '不得出现打包器构建标识');
  // 预期 3：存在内联 <script> 块且无 fetch/XHR 网络 API（离线交互）
  assert.match(html, /<script(?![^>]*\bsrc\s*=)[^>]*>/i, '应存在内联脚本块');
  assert.doesNotMatch(html, /\bfetch\s*\(/, '不得使用 fetch');
  assert.doesNotMatch(html, /XMLHttpRequest/, '不得使用 XMLHttpRequest');
  // 预期 4：package.json 无 scripts.build（发布执行器不误走 package 形态），版本保持 0.1.0
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts?.build, undefined, 'package.json 不得添加 scripts.build');
  assert.equal(pkg.version, '0.1.0', 'package.json 版本号应保持 0.1.0 不动');
});
