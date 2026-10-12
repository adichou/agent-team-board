#!/usr/bin/env node
// REQ-20260930-006 新建条目界面突出显示当前目标项目 —— TDD 分层测试。
// 需求：新建侧拉面板打开全程常驻醒目「目标项目」条，与顶栏选择器同源
//   （state.project / state.projectsState），所见即所提交；加载 / 失败边界如实
//   呈现并禁用提交，不显示猜测性项目名、不静默提交到过期项目值。
// —— 用例（vm 提取真实 app.js 函数 + 假 DOM；源码/样式/i18n 断言走真实文件）：
//   N1 正常态：短名 + 完整路径 + 「将创建到项目」，按钮可用，底栏常态注；
//   N2 加载中：loading 态占位，不出现项目名，按钮禁用，底栏禁用注；
//   N3 失败 / ok 但无当前项目：警示态 + 重试指引，按钮禁用；
//   N4 长名截断：短名 / 路径行 title 均为完整路径（截断由 CSS ellipsis 承担）；
//   N5 面板开着切换项目：即时刷新为新项目 + 「目标已切换」提示 + flash 高亮；
//   N6 面板关闭 no-op：不触碰项目条与按钮（随处可调不误伤）；
//   N7 提交守卫：目标未确认 submitNew 直接拒绝并 toast，不发创建请求；
//   N8 接线与语义：openModal 驱动项目条；switchProject / refreshHealth 委托 project action
//      （flash 与加载中/终态同步在 action 内）；newProjTargetConfirmed = ok 且有当前项目；
//   N9 样式：强调色左条 + loading / error 变体 + flash 动画 + ellipsis（路径 rtl）；
//   N10 i18n：新增文案中英词条齐备；
//   N11 静态结构：#newProjBanner 在头部与内容区之间；#fSubmitNote 在取消按钮之前；
//      openModal 既有「请先初始化看板」守卫不变。
// 用法：node scripts/tests/req-20260930-006.test.mjs

import { installViewActions } from './view-board-actions.mjs';
import { functionSource, viewAndActions } from './view-action-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import '../web/i18n.js';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const webDir = path.join(pluginRoot, 'scripts', 'web');
const appJsView = fs.readFileSync(path.join(webDir, 'app.js'), 'utf8');
const appJs = viewAndActions(appJsView, ['app']);
const indexHtml = fs.readFileSync(path.join(webDir, 'index.html'), 'utf8');
const styleCss = fs.readFileSync(path.join(webDir, 'style.css'), 'utf8');

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- vm 提取真实函数（顶函数体：列 0 起止） ---------- */

function extractFn(source, name) { return functionSource(appJsView, [], name, 'view'); }

const FNS = [
  extractFn(appJs, 'shortProject'),
  extractFn(appJs, 'esc'),
  extractFn(appJs, 'renderNewProjBanner'),
].join('\n');

/* ---------- 假 DOM：按 id 映射的最小元素 ---------- */

function makeEl() {
  const classes = new Set();
  return {
    innerHTML: '', title: '', disabled: false, textContent: '', offsetWidth: 10,
    classList: {
      add: (v) => classes.add(v),
      remove: (v) => classes.delete(v),
      contains: (v) => classes.has(v),
      toggle: (v, on) => (on ? classes.add(v) : classes.delete(v)),
    },
  };
}

function makeCtx({ open = true } = {}) {
  const els = {
    '#modalWrap': makeEl(),
    '#newProjBanner': makeEl(),
    '#fSubmit': makeEl(),
    '#fSubmitAccept': makeEl(),
    '#fSubmitNote': makeEl(),
  };
  if (!open) els['#modalWrap'].classList.add('hidden');
  const ctx = {
    state: { project: '/w/agent-team-board', projects: ['/w/agent-team-board', '/w/ios-notes'], projectsState: 'ok' },
    $: (sel) => els[sel] || null,
    window: {},
    toasts: [],
  };
  ctx.toast = (msg, isErr) => ctx.toasts.push({ msg, isErr });
  vm.createContext(ctx);
  installViewActions(ctx);
  vm.runInContext(FNS, ctx);
  ctx.els = els;
  return ctx;
}

/* ---------- N1 正常态 ---------- */

t('N1 正常态：短名 + 完整路径 +「将创建到项目」，按钮可用，底栏常态注', () => {
  const ctx = makeCtx();
  vm.runInContext('renderNewProjBanner();', ctx);
  const html = ctx.els['#newProjBanner'].innerHTML;
  assert.match(html, /将创建到项目/, '项目条应有「将创建到项目」说明');
  assert.match(html, /agent-team-board/, '显示项目短名');
  assert.match(html, /\/w\/agent-team-board/, '显示完整路径');
  assert.equal(ctx.els['#newProjBanner'].classList.contains('loading'), false);
  assert.equal(ctx.els['#newProjBanner'].classList.contains('error'), false);
  assert.equal(ctx.els['#fSubmit'].disabled, false, '目标已确认：创建可用');
  assert.equal(ctx.els['#fSubmitAccept'].disabled, false, '目标已确认：创建并接受可用');
  assert.equal(ctx.els['#fSubmitNote'].textContent, '提交目标以上方项目条为准');
});

/* ---------- N2 加载中 ---------- */

t('N2 加载中：loading 态占位、不出现项目名、按钮禁用、底栏禁用注', () => {
  const ctx = makeCtx();
  vm.runInContext('state.projectsState = "loading"; renderNewProjBanner();', ctx);
  const b = ctx.els['#newProjBanner'];
  assert.equal(b.classList.contains('loading'), true, '转 loading 态');
  assert.match(b.innerHTML, /正在确认目标项目…/, '加载占位文案');
  assert.doesNotMatch(b.innerHTML, /agent-team-board/, '不显示猜测性项目名');
  assert.equal(ctx.els['#fSubmit'].disabled, true, '加载中禁用创建');
  assert.equal(ctx.els['#fSubmitAccept'].disabled, true, '加载中禁用创建并接受');
  assert.equal(ctx.els['#fSubmitNote'].textContent, '目标项目未确认，提交已禁用');
});

/* ---------- N3 失败 / 无法确定 ---------- */

t('N3 失败态：警示样式 + 重试指引，按钮禁用', () => {
  const ctx = makeCtx();
  vm.runInContext('state.projectsState = "error"; renderNewProjBanner();', ctx);
  const b = ctx.els['#newProjBanner'];
  assert.equal(b.classList.contains('error'), true, '转警示态');
  assert.match(b.innerHTML, /无法确认目标项目（项目列表加载失败）/, '失败态如实呈现');
  assert.match(b.innerHTML, /重试/, '给出重试指引');
  assert.equal(ctx.els['#fSubmit'].disabled, true, '失败态禁用提交');
  assert.equal(ctx.els['#fSubmitAccept'].disabled, true, '失败态禁用创建并接受');
});

t('N3b ok 但无当前项目：同无法确定口径（不冒充可提交）', () => {
  const ctx = makeCtx();
  vm.runInContext('state.project = null; renderNewProjBanner();', ctx);
  assert.equal(ctx.els['#newProjBanner'].classList.contains('error'), true);
  assert.equal(ctx.els['#fSubmit'].disabled, true);
  assert.equal(vm.runInContext('newProjTargetConfirmed();', ctx), false);
});

/* ---------- N4 长名截断（title = 完整路径） ---------- */

t('N4 长名截断：短名 / 路径行 title 均为完整路径（截断由 CSS ellipsis 承担）', () => {
  const ctx = makeCtx();
  const LONG = '/Volumes/Work/very-long-organization-directory/some-extremely-long-project-name-ai-platform';
  vm.runInContext(`state.project = ${JSON.stringify(LONG)}; state.projects = [${JSON.stringify(LONG)}]; renderNewProjBanner();`, ctx);
  const html = ctx.els['#newProjBanner'].innerHTML;
  assert.match(html, /title="[^"]*some-extremely-long-project-name-ai-platform"/, '悬浮可达完整路径');
  assert.doesNotMatch(html, /<div class="proj-banner-name"(?![^>]*title=)/, '短名行须带 title');
});

/* ---------- N5 切换同步 ---------- */

t('N5 面板开着切换项目：即时刷新为新项目 +「目标已切换」提示 + flash 高亮', () => {
  const ctx = makeCtx();
  vm.runInContext('renderNewProjBanner();', ctx);
  vm.runInContext('state.project = "/w/ios-notes"; renderNewProjBanner({ flash: true });', ctx);
  const html = ctx.els['#newProjBanner'].innerHTML;
  assert.match(html, /ios-notes/, '目标条即时刷新为新项目短名');
  assert.match(html, /\/w\/ios-notes/, '新项目完整路径');
  assert.match(html, /目标已切换（已填内容保留）/, '轻量变化提示');
  assert.equal(ctx.els['#newProjBanner'].classList.contains('flash'), true, 'flash 高亮');
  assert.doesNotMatch(html, /agent-team-board</, '不再显示旧项目短名');
});

/* ---------- N6 面板关闭 no-op ---------- */

t('N6 面板关闭：项目条与按钮不被触碰（随处可调不误伤）', () => {
  const ctx = makeCtx({ open: false });
  vm.runInContext('state.projectsState = "loading"; renderNewProjBanner();', ctx);
  assert.equal(ctx.els['#newProjBanner'].innerHTML, '', '面板关闭不渲染项目条');
  assert.equal(ctx.els['#fSubmit'].disabled, false, '面板关闭不禁用按钮');
  assert.equal(ctx.els['#fSubmitNote'].textContent, '', '面板关闭不改底栏注');
});

/* ---------- N7 提交守卫 ---------- */

t('N7 提交守卫：目标未确认 submitNew 直接拒绝并 toast，不发创建请求', async () => {
  const submitNew = extractFn(appJs, 'submitNew');
  const els = {
    '#fSubmit': makeEl(), '#fSubmitAccept': makeEl(),
    '#fType': { value: 'req' }, '#fTitle': { value: '标题' }, '#fDesc': { value: '' },
  };
  const ctx = {
    state: { project: '/w/a', projects: [], projectsState: 'error' },
    $: (sel) => els[sel] || null,
    window: {},
    toasts: [], requests: [],

  };
  ctx.toast = (msg, isErr) => ctx.toasts.push({ msg, isErr });
  ctx.api = async (url, opts) => { ctx.requests.push({ url, opts }); return { id: 'REQ-20990101-001' }; };
  Object.assign(ctx, { window: {}, closeModal() {}, setView() {}, poll() {}, setNewFormBusy() {} });
  ctx.fetch = async (url, opts) => { ctx.requests.push({ url, opts }); throw new Error('目标未确认时不得请求'); };
  vm.createContext(ctx);
  installViewActions(ctx);
  vm.runInContext(FNS, ctx);
  vm.runInContext(submitNew, ctx);
  await vm.runInContext('submitNew({ preventDefault() {} });', ctx);
  assert.equal(ctx.toasts.length, 1, '应恰好一次拒绝提示');
  assert.equal(ctx.toasts[0].msg, '目标项目未确认，无法创建');
  assert.equal(ctx.toasts[0].isErr, true);
  assert.deepEqual(ctx.requests, [], '不得发出创建请求');
  assert.equal(els['#fSubmit'].textContent, '', '未进入在途态（创建中…）');
});

/* ---------- N8 接线与语义（源码断言） ---------- */

t('N8 接线：openModal / switchProject / refreshHealth 委托 action 驱动项目条；确认语义', () => {
  const openModal = extractFn(appJs, 'openModal') + functionSource(appJs, 'app', 'canOpenNewForm');
  assert.match(openModal, /renderNewProjBanner\(\)/, 'openModal 打开即渲染项目条');

  // View–Action 迁移（REQ-20261007-001）：切换/重拉的编排移入 actions/project.mjs——
  // 「赋值后即时 flash」「加载中与终态各同步一次目标条」由 action 驱动，行为断言见
  // web-actions/project-manage.mjs（switchProjectIsolationAndCallbacks /
  // refreshProjectRegistryStateTransitions / applyProjectListConvergence）；此处锚定委托接线。
  const switchProject = functionSource(appJsView, 'application', 'switchProject', 'createApplicationActions');
  assert.match(switchProject, /window\.ATBActions\.project/, 'switchProject 应委托 project action（flash 同步在 action 内）');
  assert.doesNotMatch(switchProject, /state\.project\s*=/, 'View 层 switchProject 不得自行改动注册表/项目状态');

  const refreshHealth = functionSource(appJsView, 'project', 'refreshProjectRegistry');
  assert.match(refreshHealth, /refreshProjectRegistry/, 'refreshHealth 应委托 action 注册表重拉（目标条加载中/终态同步在 action 内）');

  const submitNew = extractFn(appJs, 'submitNew');
  assert.match(submitNew, /applicationActions\(\)\.app\.submitNew\(/, 'View 只采集输入并委托创建');
  assert.match(functionSource(appJsView, ['app'], 'submitNew', 'createAppActions'), /targetConfirmed: newProjTargetConfirmed\(\)/, '目标项目确认口径由 action 持有');
  const submit = functionSource(appJs, ['items'], 'submit');
  assert.ok(submit.indexOf('if (!targetConfirmed)') < submit.indexOf('if (!title)'), 'Action 先校验目标，再校验表单');

  const ctx = makeCtx();
  assert.equal(vm.runInContext('newProjTargetConfirmed();', ctx), true, 'ok + 有项目 = 已确认');
  vm.runInContext('state.projectsState = "loading";', ctx);
  assert.equal(vm.runInContext('newProjTargetConfirmed();', ctx), false, '加载中 = 未确认');
});

/* ---------- N9 样式 ---------- */

t('N9 样式：强调色左条常驻醒目 + loading / error 变体 + flash 动画 + ellipsis（路径 rtl）', () => {
  const base = styleCss.match(/\.proj-banner \{[\s\S]*?\n\}/);
  assert.ok(base, '.proj-banner 基础规则应存在');
  assert.match(base[0], /border-left:\s*4px solid/, '粗左条：视觉强度明显高于普通说明文字');
  assert.match(base[0], /border-radius/, '圆角卡片形态');
  assert.ok(styleCss.match(/\.proj-banner\.loading \{/), 'loading 变体样式');
  assert.ok(styleCss.match(/\.proj-banner\.error \{/), 'error 变体样式');
  assert.match(styleCss, /@keyframes proj-banner-flash/, 'flash 高亮动画');
  const name = styleCss.match(/\.proj-banner-name \{[\s\S]*?\n\}/);
  assert.ok(name, '短名行样式应存在');
  assert.match(name[0], /text-overflow:\s*ellipsis/, '长名截断');
  const p = styleCss.match(/\.proj-banner-path \{[\s\S]*?\n\}/);
  assert.ok(p, '路径行样式应存在');
  assert.match(p[0], /text-overflow:\s*ellipsis/, '长路径截断');
  assert.match(p[0], /direction:\s*rtl/, '路径行 rtl：截断保尾部（项目名一段）可见');
});

/* ---------- N10 i18n 词条 ---------- */

t('N10 i18n：新增文案中英词条齐备', () => {
  const { EN } = globalThis.ATBI18N._dict;
  const keys = [
    '将创建到项目', '正在确认目标项目…', '项目列表加载中，暂不显示猜测性项目名',
    '无法确认目标项目（项目列表加载失败）', '请在顶栏项目选择器重试后继续；提交已暂停，不会静默创建到旧项目',
    '目标已切换（已填内容保留）', '提交目标以上方项目条为准', '目标项目未确认，提交已禁用',
    '目标项目未确认，无法创建',
  ];
  for (const k of keys) {
    assert.ok(typeof EN[k] === 'string' && EN[k].length > 0, `静态词条缺 EN：${k}`);
  }
});

/* ---------- N11 静态结构 ---------- */

t('N11 静态结构：#newProjBanner 位于头部与内容区之间；#fSubmitNote 在取消按钮之前；既有守卫不变', () => {
  const wrap = indexHtml.match(/<div id="modalWrap"[\s\S]*?<div class="side-panel-body">/);
  assert.ok(wrap, '应有 #modalWrap 面板');
  const seg = wrap[0];
  const headEnd = seg.indexOf('</header>');
  const bannerIdx = seg.indexOf('id="newProjBanner"');
  const bodyIdx = seg.indexOf('side-panel-body');
  assert.ok(bannerIdx > headEnd && bannerIdx < bodyIdx, '项目条位于面板头部之后、内容区之前（头部下方常驻）');
  assert.match(seg.slice(bannerIdx - 200, bannerIdx + 100), /role="status"/, 'role=status 供读屏播报');

  const noteIdx = indexHtml.indexOf('id="fSubmitNote"');
  const cancelIdx = indexHtml.indexOf('id="modalCancel"');
  assert.ok(noteIdx > 0 && cancelIdx > noteIdx, '底栏注应在取消按钮之前（左侧常驻说明）');

  const openModal = extractFn(appJs, 'openModal') + functionSource(appJs, 'app', 'canOpenNewForm');
  assert.match(openModal, /请先初始化看板/, 'openModal 既有未初始化守卫不变');
});

/* ---------- 汇总 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✗ ${name}\n  ${e.message}`);
  }
}
if (failed) {
  console.error(`\n${failed}/${cases.length} 用例失败`);
  process.exit(1);
}
console.log(`\n全部通过：${cases.length} 用例`);
