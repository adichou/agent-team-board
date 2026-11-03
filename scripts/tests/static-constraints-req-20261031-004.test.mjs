import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import * as environment from 'litenvi-node/environment.mjs';

/**
 * 场景：ATB 页面测试清理旧装配入口与失效的后端自证脚本。
 * 输入：本仓库测试目录中的旧入口文件路径。
 * 预期：业务断言承接后旧文件退出测试树，库测试与静态约束分别集中保留。
 * 单号：REQ-20261031-004。
 */
test('旧浏览器装配及专属覆盖率探针已退役', () => {
  for (const file of [
    'blackbox/utils.mjs', 'blackbox/baord-data.mjs',
    'lib/native-process-scenarios.mjs', 'native-process-req-20261022-001.test.mjs',
    'native-coverage-req-20261022-001.test.mjs',
    'lib/native-selfverify-hook.mjs', 'lib/native-selfverify-register.mjs', 'lib/native-selfverify-capture.cjs',
    'subcutaneous-data-req-20261021-003.test.mjs', 'subcutaneous-bridge-req-20261020-001.test.mjs',
    'subcutaneous-litenvi-req-20261021-004.test.mjs', 'subcutaneous-resources-req-20261021-005.test.mjs',
    'subcutaneous-environment-req-20261021-006.test.mjs',
    'blackbox-utils-req-20261021-010.test.mjs', 'blackbox-rename-req-20261021-007.test.mjs',
  ]) assert.equal(existsSync(new URL(file, import.meta.url)), false, `${file} 应由集中检查或当前黑盒场景承接`);
  assert.equal(existsSync(new URL('./to-do/library-capabilities-req-20261031-004.test.mjs', import.meta.url)), true,
    '库通用浏览器场景应集中保留');
});

/**
 * 场景：通用能力由库提供，浏览器依赖由调用方注入。
 * 输入：litenvi-node 的包依赖清单。
 * 预期：生产依赖不强制安装 Playwright；旧 ATB 入口的导入断言退役。
 * 单号：REQ-20261031-004；来源 SC-LITENVI-02 / REQ-20261021-004。
 */
test('SC-LITENVI-02 库核心无 Playwright 强制依赖', () => {
  const library = new URL('./', import.meta.resolve('litenvi-node/environment.mjs'));
  const pkg = JSON.parse(readFileSync(new URL('package.json', library), 'utf8'));
  assert.equal(pkg.dependencies.playwright, undefined, '浏览器由消费者注入');
  assert.equal(pkg.dependencies['@playwright/test'], undefined, '测试框架不得成为核心生产依赖');
});

/**
 * 场景：公开入口提供浏览器装配，内部资源和路由助手不公开。
 * 输入：库的统一 environment 入口。
 * 预期：装配入口可调用，内部助手不成为公共 API。
 * 单号：REQ-20261031-004；来源 SC-RESOURCES-01 / REQ-20261021-005。
 */
test('SC-RESOURCES-01 一个公开浏览器装配入口', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function', '库应提供浏览器装配');
  assert.equal(environment.copyDirectoryToMemory, undefined, '资源复制助手应保持内部实现');
  assert.equal(environment.createMemoryRoute, undefined, '路由助手应保持内部实现');
});

/**
 * 场景：统一环境入口保留既有公开能力与文件布局。
 * 输入：environment 模块导出和库目录。
 * 预期：公共能力存在，内部助手不公开，独立 files 文件不存在。
 * 单号：REQ-20261031-004；来源 SC-ENV-01 / REQ-20261021-006。
 */
test('SC-ENV-01 统一环境入口合同', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function', '应保留浏览器装配入口');
  assert.equal(typeof environment.buildMockEnvironment, 'function', '应保留内存环境装配');
  assert.equal(typeof environment.buildProcessEnvironment, 'function', '应保留库的进程环境装配');
  assert.equal(typeof environment.createElement, 'function', '应保留元素环境能力');
  assert.equal(typeof environment.setFileWriteError, 'function', '应保留写入失败注入能力');
  assert.equal(environment.copyDirectoryToMemory, undefined, '复制助手不公开');
  assert.equal(environment.createMemoryRoute, undefined, '路由助手不公开');
  assert.equal(existsSync(new URL('files.mjs', import.meta.resolve('litenvi-node/environment.mjs'))), false,
    '资源复制应继续由装配入口管理');
});

/**
 * 场景：需求与设置工具保留公开方法及单向依赖。
 * 输入：当前两个业务工具模块的导出与完整导入声明。
 * 预期：有效导出和业务模块边界检查保持，旧 common 专属断言退役。
 * 单号：REQ-20261031-004；来源 REQ-20261021-010。
 */
test('业务工具保留有效导出与依赖约束', async () => {
  const requirements = await import('./blackbox/requirements/req-util.mjs');
  const setting = await import('./blackbox/setting/setting_util.mjs');
  for (const name of ['itemDirectory', 'lane', 'row', 'readState', 'readItems', 'openItem']) {
    assert.equal(typeof requirements[name], 'function', `需求方法 ${name} 应由 req-util 提供`);
  }
  assert.equal(typeof setting.openHomepageSettings, 'function', '设置方法应由 setting_util 提供');
  for (const file of ['requirements/req-util.mjs', 'setting/setting_util.mjs']) {
    const ast = parse(readFileSync(new URL(`./blackbox/${file}`, import.meta.url), 'utf8'), { sourceType: 'module' });
    const dependencies = ast.program.body
      .filter(node => ['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type))
      .filter(node => node.source).map(node => node.source.value);
    assert.ok(dependencies.every(source => !/baord-data|board-fixture/.test(source)), `${file} 不应反向依赖公共数据`);
    assert.ok(dependencies.every(source => !/req-util|setting_util/.test(source)), `${file} 不应依赖其他业务工具模块`);
  }
});

/**
 * 场景：黑盒聚合入口保持当前目录布局。
 * 输入：测试目录中的聚合入口与历史目录路径。
 * 预期：新入口存在，旧入口和目录保持退役。
 * 单号：REQ-20261031-004；来源 BB-RENAME-01 / REQ-20261021-007。
 */
test('BB-RENAME-01 黑盒聚合入口布局', () => {
  assert.equal(existsSync(new URL('./blackbox.test.mjs', import.meta.url)), true, '聚合入口应可发现');
  assert.equal(existsSync(new URL('./subcutaneous/', import.meta.url)), false, '旧目录已退役');
  assert.equal(existsSync(new URL('./subcutaneous.test.mjs', import.meta.url)), false, '旧入口已退役');
});

/**
 * 场景：web-actions 迁移后的页面与契约职责明确。
 * 输入：逐文件迁移台账与当前测试目录。
 * 预期：保留用例按 contract- 命名，三份页面集成旧文件已退役，遗漏的循环注册用例已登记。
 * 单号：REQ-20261031-004。
 */
test('web-actions 页面迁移分类完整', () => {
  const ledger = JSON.parse(readFileSync(new URL('./lib/blackbox-migration-ledger.json', import.meta.url), 'utf8'));
  assert.equal(ledger.files.flatMap(file => file.cases).length, 379, '原 377 项加上漏记的循环注册两项');
  for (const file of ledger.files.filter(file => !file.removed)) {
    assert.match(file.retainedFile, /^contract-/, `${file.source} 剩余非页面契约应有文件名标记`);
  }
  for (const source of ['build-edit-migration.mjs', 'build-publish-migration.mjs', 'build-workflows-migration.mjs']) {
    assert.equal(existsSync(new URL(`./web-actions/${source}`, import.meta.url)), false, `${source} 页面集成入口应完成替换`);
  }
  const editing = ledger.files.find(file => file.source === 'build-edit-migration.mjs');
  assert.equal(editing.cases.filter(entry => entry.disposition === 'contract').length, 0, '编辑器相关场景已迁入正式页面');
  assert.equal(editing.removed, true, '编辑器旧文件应完成退役');
});

/**
 * 场景：隐藏页面用例通过文件名标识，混合文件不能整体排除可见场景。
 * 输入：迁移台账及仍保留的测试文件。
 * 预期：纯隐藏与混合文件采用不同名称，每条剩余用例都有明确整改范围。
 * 单号：REQ-20261031-004。
 */
test('隐藏页面与混合用例文件明确标识整改范围', () => {
  const ledger = JSON.parse(readFileSync(new URL('./lib/blackbox-migration-ledger.json', import.meta.url), 'utf8'));
  for (const file of ledger.files.filter(file => !file.removed)) {
    assert.ok(['p', 'hidden', 'mixed'].includes(file.migrationScope), `${file.source} 必须声明整改范围`);
    const prefix = file.migrationScope === 'hidden' ? 'contract-hidden-' : file.migrationScope === 'mixed' ? 'contract-mixed-hidden-' : 'contract-';
    assert.ok(file.retainedFile.startsWith(prefix), `${file.source} 文件名必须标识其整改范围`);
    for (const entry of file.cases.filter(entry => entry.disposition === 'contract')) {
      assert.ok(['p', 'hidden', 'mixed'].includes(entry.migrationScope), `${entry.name} 必须区分正式页面与隐藏分支`);
      if (file.migrationScope === 'hidden') assert.equal(entry.migrationScope, 'hidden', `${entry.name} 纯隐藏文件不得夹带当前页面用例`);
    }
  }
});

/**
 * 场景：Blackbox 的业务动作由正式页面发起。
 * 输入：Blackbox 中全部测试文件的完整源码。
 * 预期：测试不直接请求业务 API，不用内部 action 或测试宿主页代替正式产品操作。
 * 单号：REQ-20261031-004。
 */
test('Blackbox 统一由正式页面触发业务动作', () => {
  const directory = new URL('./blackbox/', import.meta.url);
  for (const file of fs.readdirSync(directory, { recursive: true }).filter(file => file.endsWith('.test.mjs'))) {
    const source = readFileSync(new URL(file, directory), 'utf8');
    assert.doesNotMatch(source, /\.environment\.http\.request\s*\(/, `${file} 不得绕过页面直接调用业务 API`);
    assert.doesNotMatch(source, /module-host|component-host|protocol-host/, `${file} 不得用测试宿主页替代正式页面`);
  }
});

/**
 * 场景：应用边界旧用例完成正式页面承接后退役。
 * 输入：迁移台账和旧用例路径。
 * 预期：原文件不存在，全部历史场景登记为页面承接，最后一例同时关联时间线与执行记录页面。
 * 单号：REQ-20261031-004。
 */
test('应用边界用例全部迁入正式页面后删除旧文件', () => {
  const ledger = JSON.parse(readFileSync(new URL('./lib/blackbox-migration-ledger.json', import.meta.url), 'utf8'));
  const file = ledger.files.find(file => file.source === 'app-boundary-completion.mjs');
  assert.equal(existsSync(new URL('./web-actions/contract-app-boundary-completion.mjs', import.meta.url)), false, '旧应用边界文件应实际删除');
  assert.equal(file.removed, true, '整份应用边界用例应完成页面替换');
  assert.ok(file.cases.every(entry => entry.disposition === 'blackbox'), '全部历史场景都应有正式页面承接');
  const remaining = file.cases.find(entry => entry.name === 'timelineAndAttemptRulesPreserveInputs');
  assert.deepEqual(remaining.targets, ['requirements/requirements-holds.test.mjs#SC-REQ-HOLD-09', 'tasks/tasks.test.mjs#SC-TASK-15'], '时间线和执行记录的页面承接必须同时登记');
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeScanner, extractFragments } from './lib/js-string-scanner.mjs';
import '../web/i18n.js';

// diff-view-rules.mjs：保留原静态断言正文，仅调整测试注册与文件上下文。
{
const webRoot = fileURLToPath(new URL('../web/', import.meta.url));
const diffViewSrc = fs.readFileSync(path.join(webRoot, 'diff-view.js'), 'utf8');
const appJs = fs.readFileSync(path.join(webRoot, 'app.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
const styleCss = fs.readFileSync(path.join(webRoot, 'style.css'), 'utf8');
const serverJs = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const { EN, EN_DYNAMIC } = globalThis.ATBI18N._dict;


test("WA-STATIC diff-view-rules.mjs T8 i18n：新增文案中英文同步、无键值冲突；diff-view.js 中文片段全覆盖；现有键沿用", () => {
  const need = {
    统一: 'Unified',
    并排: 'Side-by-side',
    '（新文件，未纳入版本控制）': '(new file, not tracked in Git)',
  };
  for (const [k, v] of Object.entries(need)) {
    assert.ok(k in EN, `EN 缺键：${k}`);
    assert.equal(EN[k], v, `EN 键值应为 ${v}`);
    assert.ok(!/[\u4e00-\u9fff]/.test(EN[k]), 'EN 值不得含中文');
  }
  const dyn = { '⋯ 展开 ◇ 行未变更上下文 ⋯': '⋯ Expand $1 unchanged lines ⋯' };
  for (const [k, v] of Object.entries(dyn)) {
    assert.ok(k in EN_DYNAMIC, `EN_DYNAMIC 缺键：${k}`);
    assert.equal(EN_DYNAMIC[k], v);
    assert.equal((k.match(/◇/g) || []).length, (v.match(/\$(\d)/g) || []).length, '占位与捕获组一致');
  }
  // 现有差异相关键沿用不改
  for (const k of ['查看差异', '（与 HEAD 一致：无差异——可能已补交入库）', '正在读取差异…']) {
    assert.ok(k in EN, `现有键沿用：${k}`);
  }
  assert.ok('◇（工作区 vs Git 基线）' in EN_DYNAMIC && '差异读取失败：◇（读取失败不冒充无差异）' in EN_DYNAMIC, '现有动态键沿用');

  // diff-view.js 全部中文片段被词典覆盖（与 i18n-coverage 同口径）
  const { texts, attrs } = extractFragments(makeScanner().run(diffViewSrc));
  const missing = [...new Set([...texts, ...attrs])].filter((s) => !(s in EN) && !(s in EN_DYNAMIC));
  assert.deepEqual(missing, [], `diff-view.js 中文片段缺词典：${missing.join('、')}`);
});

test("WA-STATIC diff-view-rules.mjs T9 接线：index.html 先于 app.js 加载 diff-view.js；app.js 成功路径挂载 ATBDiffView（缺库回退）；服务端无行为变更", () => {
  const dvIdx = indexHtml.indexOf('<script src="/diff-view.js"></script>');
  const appIdx = indexHtml.indexOf('<script src="/app.js"></script>');
  assert.ok(dvIdx > 0, 'index.html 应引入 diff-view.js');
  assert.ok(appIdx > dvIdx, 'diff-view.js 须在 app.js 之前加载');

  const fn = appJs.match(/async function loadConfirmDiff\([\s\S]*?\n\}/);
  assert.ok(fn, 'app.js 应保留 loadConfirmDiff');
  assert.ok(fn[0].includes('ATBDiffView.mount'), '成功路径应挂载语义渲染');
  assert.ok(fn[0].includes('<pre>'), '渲染层缺失时应回退纯文本 <pre>（优雅降级）');
  assert.ok(fn[0].includes('正在读取差异…'), '加载中文案保持');
  assert.ok(fn[0].includes('差异读取失败：') && fn[0].includes('（读取失败不冒充无差异）'), '失败语义文案保持');
  assert.ok(/confirmDiffRetry[\s\S]{0,200}重试/.test(fn[0]) || fn[0].includes('confirmDiffRetry'), '重试入口保持');

  // 服务端口径不变：仍走 fileDiffText 且错误语义原文保留
  assert.ok(serverJs.includes('gitFlow.fileDiffText'), '服务端仍走 fileDiffText');
  assert.ok(serverJs.includes('差异读取失败：无法读取'), '服务端读取失败错误文案保持');
});

test("WA-STATIC diff-view-rules.mjs T10 深浅色两套 dv-* 配色；长行横向滚动不换行", () => {
  const light = styleCss.slice(0, styleCss.indexOf('@media (prefers-color-scheme: dark)'));
  const dark = styleCss.slice(styleCss.indexOf('@media (prefers-color-scheme: dark)'));
  for (const token of ['--dv-add-bg', '--dv-del-bg', '--dv-add-ch', '--dv-del-ch', '--dv-hunk-bg']) {
    assert.ok(styleCss.includes(token), `应定义 ${token}`);
    assert.ok(light.includes(token) && dark.includes(token), `${token} 深浅色均应定义`);
  }
  assert.ok(styleCss.includes('white-space: pre'), '长行不换行（white-space: pre）');
  assert.ok(/dv-body[^}]*overflow[^}]*auto/.test(styleCss) || styleCss.includes('.dv-scroll'), '差异内容区横向滚动');
});
}

// md-rich-rules.mjs：保留原静态断言正文，仅调整测试注册与文件上下文。
{
const webUrl = new URL('../web/', import.meta.url);
const BUILD = fs.readFileSync(new URL('build.js', webUrl), 'utf8');
const APP = fs.readFileSync(new URL('app.js', webUrl), 'utf8');
const REQDISC = fs.readFileSync(new URL('req-disc.js', webUrl), 'utf8');
const ONCALL = fs.readFileSync(new URL('oncall.js', webUrl), 'utf8');
const CSS = fs.readFileSync(new URL('style.css', webUrl), 'utf8');
const INDEX = fs.readFileSync(new URL('index.html', webUrl), 'utf8');
const MD_RICH_SRC = fs.readFileSync(new URL('md-rich.js', webUrl), 'utf8');
const ITEM_DIR = new URL('../../agent-team-board/data/bugs/BUG-20260923-002/', import.meta.url);


test("WA-STATIC md-rich-rules.mjs L1-1 mermaid vendor 产物：官方 IIFE 构建（全局暴露 + 版本串），licenses.md 记录 11.17.2 / MIT", () => {
  const buf = fs.readFileSync(new URL('mermaid.min.js', webUrl));
  assert.ok(buf.length > 1_000_000, `应为完整 bundle（>1MB），实际 ${buf.length} 字节`);
  const src = buf.toString('utf8');
  assert.match(src, /globalThis\["mermaid"\]/, '官方 IIFE 尾部全局暴露标记');
  assert.match(src, /version:"11\.17\.2"/, '版本串 11.17.2');
  const licenses = fs.readFileSync(new URL('licenses.md', ITEM_DIR), 'utf8');
  assert.match(licenses, /\|\s*mermaid\s*\|\s*11\.17\.2\s*\|/, 'licenses.md 含 mermaid 11.17.2 行');
  assert.match(licenses, /MIT/, 'License 记录为 MIT（白名单）');
});

test("WA-STATIC md-rich-rules.mjs L1-2 懒加载而非静态引入：index.html 引 /md-rich.js 且不新增 mermaid 静态 script；md-rich 动态注入 /mermaid.min.js", () => {
  assert.match(INDEX, /<script src="\/md-rich\.js"><\/script>/, 'index.html 引入 md-rich.js（宿主脚本之前）');
  assert.ok(!/src="\/mermaid\.min\.js"/.test(INDEX), 'mermaid 不得静态引入（懒加载，常规加载零成本）');
  assert.match(MD_RICH_SRC, /\/mermaid\.min\.js/, 'md-rich 以 /mermaid.min.js 为库地址');
  assert.match(MD_RICH_SRC, /createElement\(['"]script['"]\)/, '动态注入 script 标签');
});

test("WA-STATIC md-rich-rules.mjs L4-1 build.js 审查对话框：同步滚动绑定后增强 .bld-review-preview，图片锚点 /api/fs/raw?path=…&project=当前项目", () => {
  assert.match(BUILD, /bindReviewSyncScroll\(reviewWrap\)/, '绑定调用点保留');
  assert.match(BUILD, /reviewWrap\.querySelectorAll\('\.bld-review-preview\.md'\)/, '审查预览容器纳入增强');
  assert.match(BUILD, /window\.ATBMdRich\?\.enhance\(el, \{ imgBase:/, '可选链调用（模块缺失静默跳过）');
  assert.match(BUILD, /\/api\/fs\/raw\?path=\$\{encodeURIComponent\(raw\)\}&project=\$\{encodeURIComponent\(state\.project\)\}/, '发布文档按被管理项目根解析');
});

test("WA-STATIC md-rich-rules.mjs L4-2 app.js File Board：md 渲染视图增强，图片按 md 文件所在目录解析（relFrom）", () => {
  assert.match(APP, /ATBMdRich\?\.enhance\(div, \{ imgBase:/, 'openFile 渲染视图增强（globalThis：vm 测试无 window 亦可静默跳过）');
  assert.match(APP, /ATBMdRich\.relFrom\(/, '锚点 = md 文件目录拼接');
  assert.match(APP, /\/api\/fs\/raw\?path=\$\{encodeURIComponent\(/, '走白名单图片端点');
});

test("WA-STATIC md-rich-rules.mjs L4-3 app.js 条目文档：loadDoc 与页签缓存回填两处增强；attachments 仍走 items action linkupDocImages（灯箱保留）", () => {
  assert.ok((APP.match(/ATBMdRich\?\.enhance\(view\)/g) || []).length >= 2, 'loadDoc + 缓存回填两处');
  assert.match(APP, /linkupDocImages\(\{ state \}, view, state\.drawer\.id\)/, 'attachments 接管保留（经桥委托 items action）');
});

test("WA-STATIC md-rich-rules.mjs L4-4 req-disc.js / oncall.js：渲染后增强（图表 + 失败占位，无图片锚点改写）", () => {
  assert.ok((REQDISC.match(/ATBMdRich\?\.enhance\(/g) || []).length >= 2, '阅读器富文本块 + 纪要两处');
  assert.match(ONCALL, /linkupDiscImages\(wrap, d\.id\);[\s\S]{0,300}ATBMdRich\?\.enhance\(wrap\)/, '讨论详情渲染后增强');
});

test("WA-STATIC md-rich-rules.mjs L4-5 renderMd 零改动：四处逐字同口径（消毒 / 回退契约不变）", () => {
  const total = [BUILD, APP, REQDISC, ONCALL]
    .map((s) => (s.match(/function renderMd\(md\) \{/g) || []).length)
    .reduce((a, b) => a + b, 0);
  assert.equal(total, 4, '四处 renderMd(md) 签名保持');
  for (const [name, s] of [['build.js', BUILD], ['app.js', APP], ['req-disc.js', REQDISC], ['oncall.js', ONCALL]]) {
    assert.match(s, /return sanitizeHtml\(window\.marked\.parse\(md \|\| ''\)\);/, `${name} 渲染实现不变`);
    assert.match(s, /\.replace\(\/<script\[\\s\\S\]\*\?<\\\/script>\/gi, ''\)/, `${name} 消毒口径不变`);
  }
});

test("WA-STATIC md-rich-rules.mjs L5-1 图片宽度约束：.md / .rd-rich / .bld-review-preview 的 img max-width:100%", () => {
  assert.match(CSS, /\.md img, \.rd-rich img, \.bld-review-preview img \{\s*max-width: 100%;/, '宽度约束（.file-md img 先例口径）');
});

test("WA-STATIC md-rich-rules.mjs L5-2 图表容器样式：.md-mermaid（SVG 收敛 / 横向滚动）与回退块样式存在", () => {
  assert.match(CSS, /\.md-mermaid \{/, '图表容器');
  assert.match(CSS, /\.md-mermaid svg \{\s*max-width: 100%;/, 'SVG 宽度收敛');
  assert.match(CSS, /\.md-diagram-fallback/, '回退块样式');
});

test("WA-STATIC md-rich-rules.mjs L6-1 新增文案中英齐备：静态词条精确、◇ 动态插值命中并可回译", () => {
  const I = globalThis.ATBI18N;
  const { EN, EN_DYNAMIC } = I._dict;
  assert.equal(EN['正在渲染 Mermaid 图表…'], 'Rendering Mermaid diagram…');
  assert.equal(EN['⚠ Mermaid 渲染库加载失败（/mermaid.min.js）：已回退为源码展示'], '⚠ Failed to load the Mermaid renderer (/mermaid.min.js): fallen back to source below');
  assert.match(EN['PlantUML 图表暂不支持本地渲染：为保持「本地优先 · 无外部依赖」未接入在线渲染服务，以下为源码'], /^PlantUML diagrams cannot be rendered locally/);
  assert.ok('⚠ Mermaid 图表渲染失败（◇）：已回退为源码展示' in EN_DYNAMIC, '渲染失败动态词条');
  assert.ok('图片 ◇ 无法加载（不存在、越出项目根或超过 8MB 上限）' in EN_DYNAMIC, '改写型图片占位动态词条');
  assert.ok('图片 ◇ 加载失败（外链不可达、路径不存在或格式不受支持）' in EN_DYNAMIC, '外链图片占位动态词条');

  I.setLang('en');
  assert.equal(I.t('图片 a.png 无法加载（不存在、越出项目根或超过 8MB 上限）'), 'Image a.png failed to load (missing, outside the project root, or over the 8MB limit)');
  assert.equal(I.t('⚠ Mermaid 图表渲染失败（Parse boom）：已回退为源码展示'), '⚠ Mermaid diagram rendering failed (Parse boom): fallen back to source below');
  const en = I.t('图片 https://e/x.png 加载失败（外链不可达、路径不存在或格式不受支持）');
  I.setLang('zh');
  assert.equal(I.t(en), '图片 https://e/x.png 加载失败（外链不可达、路径不存在或格式不受支持）', '中英往返不变形');
});
}

// splitter-rules.mjs：保留原静态断言正文，仅调整测试注册与文件上下文。
{
const webRoot = fileURLToPath(new URL('../web/', import.meta.url));
const css = fs.readFileSync(path.join(webRoot, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(webRoot, 'app.js'), 'utf8');
const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function rule(sel) {
  const m = flat.match(new RegExp(`(?:^|[{}])\\s*${escapeRe(sel)}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `缺少规则 ${sel}`);
  return m[1];
}

test("WA-STATIC splitter-rules.mjs S5 退役守卫（REQ-20260906-007）：index.html 不再含树/分隔条结构，不再加载 splitter.js", () => {
  assert.doesNotMatch(html, /id="fileTree"/, '旧文件树容器应已移除');
  assert.doesNotMatch(html, /id="fileSplitter"/, '分隔条应已移除');
  assert.doesNotMatch(html, /\/splitter\.js/, '页面不应再加载 splitter.js（模块文件保留待人工清理）');
});

test("WA-STATIC splitter-rules.mjs S6 退役守卫（REQ-20260906-007）：style.css 不再保留树/分隔条两栏样式", () => {
  const flatRetired = flat;
  assert.doesNotMatch(flatRetired, /\.file-tree\s*\{/, '.file-tree 样式应已移除');
  assert.doesNotMatch(flatRetired, /\.file-splitter\s*\{/, '.file-splitter 样式应已移除');
  assert.doesNotMatch(flatRetired, /body\.splitting\s*\{/, '拖拽期间的全局 body 样式应已移除');
  assert.match(rule('.file-view'), /flex-direction:\s*column/, '文件视图应为横幅纵向布局（REQ-20260906-007）');
});

test("WA-STATIC splitter-rules.mjs S7 退役守卫（REQ-20260906-007）：app.js 不再接线分隔条与树宽记忆", () => {
  assert.doesNotMatch(js, /initFileSplitter/, '不应再初始化分隔条');
  assert.doesNotMatch(js, /ATBSplitter/, '不应再引用 ATBSplitter');
  assert.doesNotMatch(js, /atb\.fileTreeWidth/, '不应再读写树宽记忆键');
  assert.doesNotMatch(js, /reclampTreeWidth/, '不应再有树宽重夹取');
});
}

// ---------- legacy 顶层测试收编（REQ-20261031-004 第三批；台账 lib/retired-legacy-top-tests-req-20261031-004.json） ----------

/**
 * 场景：legacy 顶层测试收编退役核对——12 个页面可达旧文件删除后由 blackbox SC 承接，
 * 3 个 CLI/基建旧文件原样挪 to-do/ 挂起；台账 targets（文件#SC）逐条真实存在。
 * 输入：本批退役台账 JSON。
 * 预期：旧文件不在顶层（删除者不存在于全测试树，挪移者存在于 to-do/）；承接文件与场景齐备。
 * 单号：REQ-20261031-004。
 */
test('legacy 收编：退役挪移与承接目标核对', () => {
  const ledger = JSON.parse(readFileSync(new URL('./lib/retired-legacy-top-tests-req-20261031-004.json', import.meta.url), 'utf8'));
  for (const entry of ledger.files) {
    const top = new URL(`./${entry.name}.test.mjs`, import.meta.url);
    assert.equal(existsSync(top), false, `${entry.name}.test.mjs 应已离开顶层`);
    if (entry.movedTo) {
      assert.equal(existsSync(new URL(`./${entry.movedTo}`, import.meta.url)), true, `${entry.movedTo} 应保留于 to-do/`);
    }
    for (const target of entry.targets || []) {
      const at = target.indexOf('#');
      const file = target.slice(0, at), sc = target.slice(at + 1);
      const p = new URL(`./${file}`, import.meta.url);
      assert.equal(existsSync(p), true, `承接文件应存在：${file}`);
      assert.ok(readFileSync(p, 'utf8').includes(sc), `承接场景应存在：${target}`);
    }
  }
});

/**
 * 场景：legacy 收编源码级静态契约集中核验——原各单残留清零/负向契约（无法或不宜页面化的
 * 源码级断言）集中保留：禁用态上下文 CSS、commit 面板回退、icon-check 残留、ZCode 会话
 * 排他文案、旧模型配置行、010 回退标识、词典防线、发布模块导入边界。
 * 输入：scripts/web 与 scripts/lib 生产源码、i18n 词典运行时。
 * 预期：逐项静态契约成立。
 * 单号：REQ-20261031-004；来源 BUG-20260911-009 / BUG-20260910-017 / BUG-20260922-001 /
 * BUG-20260909-017 / BUG-20260914-014 / BUG-20260912-004 / BUG-20260916-001 退役静态段。 */
test('legacy 收编：源码级静态契约集中核验', async () => {
  const web = (f) => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
  const libFile = (f) => readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8');
  // 1) BUG-20260911-009：通用与上下文禁用样式不回退；commit 面板回退负向
  const css = web('style.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
  assert.match(css, /\.btn:disabled\s*\{[^}]*cursor:\s*not-allowed/, '通用禁用态 not-allowed 光标应保留');
  for (const sel of ['.card-accept-btn:disabled', '.shot-x:disabled', '.refine-badge:disabled', '.sel-group .btn:disabled']) {
    assert.ok(css.includes(sel), `${sel} 上下文禁用样式应保留`);
  }
  const app = web('app.js');
  for (const id of ['renderCommitPanel', 'commitCreate', 'commitNext']) {
    assert.ok(!app.includes(id), `${id} 应随批量 Commit 面板回退移除`);
  }
  // 2) BUG-20260910-017：icon-check 残留负向与按钮文字回写负向
  assert.ok(!/\.icon-check\b/.test(css), '样式表不应残留 icon-check 降字号修补规则');
  assert.doesNotMatch(app, /\$\('#selectOperable'\)[^;\n]*\.textContent\s*=/, '不得向全选按钮写回文字');
  assert.doesNotMatch(app, /\$\('#selectNone'\)[^;\n]*\.textContent\s*=/, '不得向全不选按钮写回文字');
  // 3) BUG-20260922-001：ZCode 会话排他文案零残留，通用指引词条保留
  const build = web('build.js');
  const i18n = web('i18n.js');
  for (const [name, src] of [['app.js', app], ['build.js', build], ['i18n.js', i18n]]) {
    assert.ok(!src.includes('ZCode 会话'), `${name} 不得出现「ZCode 会话」排他指引`);
  }
  assert.ok(i18n.includes('或直接打开您使用的 Agent 客户端手动新建会话并粘贴提示词'), '通用手动打开指引词条应保留');
  assert.ok(!i18n.includes('或在 ZCode 会话运行'), '旧 notice 词典键应随中文原文移除');
  // 4) BUG-20260909-017：前端不得残留旧模型配置行文案
  assert.ok(!app.includes('子代理模型配置') && !app.includes('设置「批量任务」'), '前端不得残留旧模型配置行');
  // 5) BUG-20260914-014：010 回退标识残留清零（拼接构造避免自命中）与历史文档保留
  const marks = [['pending', 'ManualRuns'], ['pending', 'Commits'], ['BUG-', '20260914-010'], ['bug-held-notice-', '20260914-010']];
  for (const rel of ['batch.mjs', 'git-flow.mjs']) {
    const src = libFile(rel);
    for (const [a, b] of marks) assert.ok(!src.includes(a + b), `${rel} 不应残留 010 独有标识 ${a + b}`);
  }
  for (const f of ['app.js', 'i18n.js', 'style.css']) {
    assert.ok(!web(f).includes(['待人工', '提交'].join('')), `${f} 不应残留「待人工提交」分组文案`);
  }
  assert.equal(existsSync(new URL('../../agent-team-board/data/bugs/BUG-20260914-010/README.md', import.meta.url)), true, '010 条目文档应保留（历史原样）');
  // 6) BUG-20260912-004：动态词条英文模板必须含 ASCII 锚点（反向词典不自匹配中文）
  await import('../web/i18n.js');
  const I = globalThis.ATBI18N;
  assert.ok(I, 'i18n.js 应在 globalThis.ATBI18N 暴露接口');
  const anchorless = Object.entries(I._dict.EN_DYNAMIC).filter(([, v]) => !/[A-Za-z]/.test(String(v)));
  assert.deepEqual(anchorless.map(([k]) => k), [], `无英文锚点词条会自馈叠字：${anchorless.map(([k]) => k).join('、')}`);
  // 7) BUG-20260916-001：发布新模块不导入旧发布 API / 执行器 / 存储
  for (const file of ['build-publish.mjs', 'build-publish-store.mjs', 'build-publish-api.mjs']) {
    assert.doesNotMatch(libFile(file), /from ['"].*(?:product-release|release-store|release-git|webapp-profile|site-materials)/, `${file} 不得导入旧发布模块`);
  }
  assert.doesNotMatch(web('build.js'), /\/api\/product-release/, '发布前端不得调用旧产品发布接口');
});

// 原顶栏静态约束集中保留；页面实际布局由 SC-SITE-01 覆盖。
{
const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const css = fs.readFileSync(path.join(webRoot, 'style.css'), 'utf8');
const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

// 本测试断言的是「基础规则」契约。早期 helper 盲取首个同名规则即成立，
// REQ-20260903-002 v3 在 ≤640 断点内新增了 .view-tabs/.top-actions 覆盖规则，
// 会按文件顺序遮蔽后面的基础规则——故先剥掉所有 @media 块再查找。
function stripMediaBlocks(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const m = src.indexOf('@media', i);
    if (m === -1) {
      out += src.slice(i);
      break;
    }
    out += src.slice(i, m);
    let j = src.indexOf('{', m) + 1;
    let depth = 1;
    while (j < src.length && depth > 0) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    i = j;
  }
  return out;
}
const baseCss = stripMediaBlocks(flat);

function rule(sel) {
  const i = baseCss.indexOf(sel + ' {');
  assert.ok(i >= 0, `未找到基础规则 ${sel}`);
  const end = baseCss.indexOf('}', i);
  return baseCss.slice(i, end);
}


test('STATIC-TOPBAR-#1 .brand-text 可收缩（min-width: 0），路径省略号能生效', () => {
  assert.match(rule('.brand-text'), /min-width:\s*0/);
});
test('STATIC-TOPBAR-#2 .path 不再用 vw 硬上限，改为 100% + 省略号', () => {
  assert.ok(!/\.path \{[^}]*max-width:\s*46vw/.test(flat), '仍存在 max-width: 46vw');
  assert.match(rule('.path'), /max-width:\s*100%/);
  assert.match(rule('.path'), /text-overflow:\s*ellipsis/);
});
test('STATIC-TOPBAR-#3 模块导航行不被压缩且可横滑（REQ-20260907-004 第二行；顶栏已无视图切换）', () => {
  assert.match(rule('.module-nav'), /flex:\s*none/);
  assert.match(rule('.module-nav'), /overflow-x:\s*auto/, '导航项多时横滑不溢出');
  assert.match(rule('.module-nav .view-tab'), /white-space:\s*nowrap/, '导航项文字不换行');
});
test('STATIC-TOPBAR-#4 .top-actions 不被压缩（flex: none）', () => {
  assert.match(rule('.top-actions'), /flex:\s*none/);
});
test('STATIC-TOPBAR-#5 ≤640px 顶栏允许换行降级（聚合所有同名断点块：紧凑化规则在文件末尾独立块中）', () => {
  const re = /@media \(max-width: 640px\) \{/g;
  let all = '';
  let m;
  let found = false;
  while ((m = re.exec(flat)) !== null) {
    found = true;
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < flat.length && depth > 0) {
      if (flat[i] === '{') depth++;
      else if (flat[i] === '}') depth--;
      i++;
    }
    all += flat.slice(m.index + m[0].length, i - 1) + ' ';
  }
  assert.ok(found, '缺少 640px 断点');
  assert.match(all, /\.topbar \{[^}]*flex-wrap:\s*wrap/);
});

}

// 原 Bug 归因命令与文档静态约束集中保留。
{
const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...seg) => fs.readFileSync(path.join(pluginRoot, ...seg), 'utf8');

const bugCmd = read('commands', 'bug.md');
const devCmd = read('commands', 'dev.md');
const skill = read('skills', 'agent-team-board', 'SKILL.md');
const reqCmd = read('commands', 'req.md');
const boardCmd = read('commands', 'board.md');

// 样例：BUG-20260830-001 的 README（独立 bug 目录）
const dataRoot = path.join(pluginRoot, 'agent-team-board');
const bugDirs = [
  path.join(dataRoot, 'data', 'bugs'),
  ...fs.readdirSync(path.join(dataRoot, 'data', 'requirements'))
    .map((r) => path.join(dataRoot, 'data', 'requirements', r, 'bugs')),
];
let exemplar = null;
for (const d of bugDirs) {
  const f = path.join(d, 'BUG-20260830-001', 'README.md');
  if (fs.existsSync(f)) { exemplar = fs.readFileSync(f, 'utf8'); break; }
}
// 正例（REQ-20260908-012）：BUG-20260907-017 README 头部元信息区含引入来源行
let headOriginExemplar = null;
for (const d of bugDirs) {
  const f = path.join(d, 'BUG-20260907-017', 'README.md');
  if (fs.existsSync(f)) { headOriginExemplar = fs.readFileSync(f, 'utf8'); break; }
}


test('STATIC-TRACE-R1 /bug 登记阶段不要求引入来源（归因留待修复阶段）', () => {
  assert.match(bugCmd, /不在登记阶段|登记.*不.*填写|修复阶段/, '须说明引入来源不在登记时填写');
  assert.doesNotMatch(bugCmd, /引入来源（必填/, '登记阶段不得要求必填引入来源');
  assert.doesNotMatch(bugCmd, /三选一/, '登记阶段不得要求三选一');
});

test('STATIC-TRACE-R2 /dev 修复 Bug 归因必填：三选一 + atb 核验 + 写入 design「引入来源（源单）」节 + README 开头头部行', () => {
  assert.match(devCmd, /引入来源/, '修复 Bug 需引入来源归因');
  assert.match(devCmd, /atb(\.mjs)? (list|show)/, '须用 atb list/show 核验来源 ID 存在');
  assert.match(devCmd, /YYYYMMDD-NNN|REQ-\/BUG-编号/, '须给出 ID 格式');
  // REQ-20260908-009：归因详述落点为 design.md「引入来源（源单）」节
  assert.match(devCmd, /引入来源（源单）/, '须写入 design.md「引入来源（源单）」节');
  // REQ-20260908-012：README 开头头部 `- 引入来源：` 行速览（第一屏可见）
  assert.match(devCmd, /README 开头头部/, '须要求在 Bug README 开头头部补写 `- 引入来源：` 行');
  assert.doesNotMatch(devCmd, /末尾[^。\n]*关联（引入来源）|关联（引入来源）[^。\n]*末尾/,
    '不得再要求写入 README 末尾「关联（引入来源）」节');
  assert.match(devCmd, /未定位/, '须有「未定位」规则');
  assert.match(devCmd, /排查过程/, '未定位须附排查过程');
  assert.match(devCmd, /编造|猜测/, '须明确禁止猜测编造');
});

test('STATIC-TRACE-R3 /dev 修复 Bug 时根因分析与 test-report 写明来源', () => {
  assert.match(devCmd, /引入来源/, '需含引入来源要求');
  assert.match(devCmd, /test-report/, 'test-report 须包含来源');
  assert.match(devCmd, /根因|design\.md/, '根因分析（design.md 或 README）须包含来源');
  assert.match(devCmd, /未定位/, '未定位情形须有规则');
});

test('STATIC-TRACE-R4 SKILL.md 数据规范与 TDD 流程含归因标准（修复阶段）', () => {
  // REQ-20260908-009：归因详述落点为 design.md「引入来源（源单）」节
  assert.match(skill, /引入来源（源单）/, '数据规范需说明 Bug design.md「引入来源（源单）」节');
  // REQ-20260908-012：README 开头头部 `- 引入来源：` 行速览口径 + 防旧口径回潮
  assert.match(skill, /README 开头头部/, '数据规范须要求来源行写入 Bug README 开头头部');
  assert.doesNotMatch(skill, /末尾[^。\n]*关联（引入来源）|关联（引入来源）[^。\n]*末尾/,
    '不得再表述为写入 README 末尾「关联（引入来源）」节');
  assert.match(skill, /修复阶段|修复时/, '归因须发生在修复阶段');
  assert.match(skill, /登记.*不|不在登记|登记时可暂空/, '须写明登记阶段不要求引入来源');
  assert.match(skill, /未定位/);
  assert.match(skill, /排查过程|编造/, 'SKILL 同样要求排查说明或禁止编造');
});

test('STATIC-TRACE-R5 样例 BUG-20260830-001 README 含来源链', () => {
  assert.ok(exemplar, '找不到 BUG-20260830-001 的 README');
  assert.match(exemplar, /## 关联/, '样例需有「关联」节');
  assert.match(exemplar, /REQ-20260830-002/, '样例来源链需指向 REQ-20260830-002');
});

test('STATIC-TRACE-R5b 正例 BUG-20260907-017 README 开头头部含引入来源行（REQ-20260908-012）', () => {
  assert.ok(headOriginExemplar, '找不到 BUG-20260907-017 的 README');
  assert.match(headOriginExemplar, /^- 引入来源：REQ-20260907-003/m, '头部须含来源行');
  const lines = headOriginExemplar.split('\n');
  const originIdx = lines.findIndex((l) => l.startsWith('- 引入来源：'));
  const reqIdx = lines.findIndex((l) => l.startsWith('- 归属需求：'));
  const createdIdx = lines.findIndex((l) => l.startsWith('- 创建：'));
  assert.ok(originIdx > 0, '来源行须位于头部元信息区');
  if (reqIdx >= 0) assert.ok(originIdx > reqIdx, '来源行须在「归属需求」行之后');
  assert.ok(createdIdx > originIdx, '来源行须在「创建」行之前');
});

test('STATIC-TRACE-R6 未泄漏到 /req、/board，且核心步骤保留', () => {
  assert.doesNotMatch(reqCmd, /引入来源/, '/req 不应包含引入来源要求');
  assert.doesNotMatch(boardCmd, /引入来源/, '/board 不应包含引入来源要求');
  assert.match(reqCmd, /标题/, '/req 核心步骤（提炼标题）保留');
  assert.match(boardCmd, /api\/health|8888/, '/board 核心步骤（探测服务）保留');
});

}

// 原视图接线静态约束集中保留，用户可见行为由页面测试覆盖。
test('STATIC-VIEW-GLUE 视图接线约束', () => {
const ts = createRequire(import.meta.url)('typescript');
const view = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const source = ts.createSourceFile('app.js', view, ts.ScriptTarget.Latest, true);
const unnecessary = ['appActions', 'boardInteractionActions', 'itemInteractionActions', 'confirmInteractionActions', 'taskInteractionActions', 'fileInteractionActions', 'settingsInteractionActions', 'setView', 'poll', 'visibleItems', 'plannedQueue', 'submitEditPanel', 'deleteItem', 'gotoRuns', 'createBatchAndCopy', 'refreshRefine', 'refreshSummary', 'refreshTranslate'];
const names = source.statements.filter(ts.isFunctionDeclaration).map(n => n.name?.text);
assert.deepEqual(names.filter(name => unnecessary.includes(name)), [], 'View 不保留工厂装配与纯业务转发薄壳');
const events = [];
const selectors = new Map();
function scan(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /querySelector\(/.test(node.initializer.getText(source))) selectors.set(node.name.text, node.initializer.getText(source));
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'addEventListener') events.push(node.getText(source) + (ts.isIdentifier(node.expression.expression) ? selectors.get(node.expression.expression.text) || '' : ''));
  ts.forEachChild(node, scan);
}
scan(source);
for (const id of ['#filterBar', '#editRetry', '#selectOperable', '#refineCreate', '#cxResumeItem']) {
  assert.ok(events.some(text => text.includes(id) && text.includes('applicationActions()')), `${id} 事件直接触发 application action`);
}
});
