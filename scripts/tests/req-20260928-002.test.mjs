#!/usr/bin/env node
// REQ-20260928-002 UI demo 拖拽修改能力 —— 演示页契约测试。
// 静态断言读真实条目演示 ui-demo.html 与 README（单文件约束 / 结构契约 / 链接接线）；
// 行为断言用 node:vm 提取演示页内 <script> 在假 DOM + 假 localStorage 沙箱执行
// （拖拽与钳制 / 保存成功与失败 / 刷新恢复 / 初始布局还原 / 场景切换），
// 分层口径参照 req-20260921-016.test.mjs。
// 用法：node scripts/tests/req-20260928-002.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const itemDir = path.join(pluginRoot, 'agent-team-board', 'data', 'requirements', 'REQ-20260928-002');
const demoPath = path.join(itemDir, 'ui-demo.html');
const demo = fs.readFileSync(demoPath, 'utf8');
const readme = fs.readFileSync(path.join(itemDir, 'README.md'), 'utf8');

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- S 静态契约 ---------- */

t('S1 单文件约束：无外链资源与外网引用，内联 style/script，浏览器直接打开', () => {
  assert.match(demo, /^<!doctype html>/i, 'doctype 开头');
  assert.ok(demo.includes('<style>') && demo.includes('<script>'), '内联 style 与 script');
  assert.ok(!/<script\s+src=/i.test(demo), '无 script src 外链');
  assert.ok(!/<link\b/i.test(demo), '无 link 外链样式');
  assert.ok(!/\ssrc=["']https?:/i.test(demo) && !/\shref=["']https?:/i.test(demo), '无外网资源引用');
  assert.ok(!/https?:\/\//.test(demo), '整文件无 http(s) URL（无外网依赖、无 CDN）');
  assert.ok(!/import\s|require\(/.test(demo), '无模块依赖与构建痕迹');
  assert.ok(demo.includes('REQ-20260928-002'), '含条目编号锚点');
});

t('S2 结构契约：编辑开关 / 四场景 / 模拟失败开关 / 保存与恢复按钮 / 徽标 / 画布 / 反馈区齐备', () => {
  for (const sel of ['#editMode', '#scenario', '#failSave', '#save', '#reset', '#modeBadge', '#dirtyBadge', '#canvas', '#feedback']) {
    assert.ok(demo.includes(sel), `演示含 ${sel}`);
  }
  assert.match(demo, /role="status"/, '反馈区 role=status');
  assert.match(demo, /class="primary" id="save"/, '保存布局为主按钮');
  for (const label of ['编辑模式（允许拖拽）', '模拟保存失败', '保存布局', '恢复初始布局', '浏览模式', '有未保存调整', '正常：画布有元素', '空态：画布无元素', '布局加载中', '布局加载失败', '重试', '模拟加载完成']) {
    assert.ok(demo.includes(label), `演示含文案「${label}」`);
  }
  assert.match(demo, /touch-action:\s*none/, '画布禁用浏览器手势（指针拖拽可靠）');
  assert.match(demo, /localStorage/, '保存走浏览器 localStorage');
});

t('S3 README 接线：界面展示章节链接 ./ui-demo.html 且演示文件在条目目录内', () => {
  assert.match(readme, /\[打开可交互界面演示\]\(\.\/ui-demo\.html\)/, 'README 相对链接演示');
  assert.ok(fs.existsSync(demoPath), '演示文件存在');
  const size = fs.statSync(demoPath).size;
  assert.ok(size > 1000 && size < 2 * 1024 * 1024, `演示文件大小合理（${size} 字节）`);
});

/* ---------- B 行为：vm 提取页内脚本 + 假 DOM / 假 localStorage ---------- */

const KEY = 'atb-req-20260928-002-layout';
const scriptSrc = demo.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(scriptSrc, '演示含页内 script');

function fakeStorage({ failAll = false } = {}) {
  const m = new Map();
  const st = {
    _m: m,
    failSet: false,
    getItem(k) { if (failAll) throw new Error('SecurityError: storage 不可用'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { if (failAll || st.failSet) throw new Error('QuotaExceededError: 模拟写失败'); m.set(String(k), String(v)); },
    removeItem(k) { if (failAll) throw new Error('SecurityError: storage 不可用'); m.delete(k); },
  };
  return st;
}

function makeEl(tag) {
  const el = {
    tagName: tag, id: '', textContent: '', hidden: false, disabled: false,
    checked: false, value: '', selectedIndex: 0, options: [],
    style: {}, dataset: {}, children: [], listeners: {},
    classList: null,
    clientWidth: 800, clientHeight: 360,
    appendChild(c) { el.children.push(c); },
    addEventListener(type, fn) { el.listeners[type] = fn; },
    querySelector() { return makeEl('div'); },
    setPointerCapture() { throw new Error('沙箱无指针捕获'); },
  };
  let inner = '';
  Object.defineProperty(el, 'innerHTML', {
    get: () => inner,
    set(v) { inner = v; el.children = []; },
  });
  const cls = new Set();
  Object.defineProperty(el, 'className', {
    get: () => [...cls].join(' '),
    set(v) { cls.clear(); for (const c of String(v).split(/\s+/)) if (c) cls.add(c); },
  });
  el.classList = {
    add: (v) => cls.add(v),
    remove: (v) => cls.delete(v),
    contains: (v) => cls.has(v),
  };
  return el;
}

const SCENARIO_OPTIONS = [
  { value: 'normal', text: '正常：画布有元素' },
  { value: 'empty', text: '空态：画布无元素' },
  { value: 'loading', text: '布局加载中' },
  { value: 'error', text: '布局加载失败' },
];

function makeSandbox({ storage } = {}) {
  const memo = new Map();
  for (const sel of ['#canvas', '#feedback', '#modeBadge', '#dirtyBadge', '#scenario', '#editMode', '#failSave', '#save', '#reset']) {
    memo.set(sel, makeEl('div'));
  }
  const scenario = memo.get('#scenario');
  scenario.value = 'normal';
  scenario.selectedIndex = 0;
  scenario.options = SCENARIO_OPTIONS;
  const doc = {
    querySelector: (sel) => { if (!memo.has(sel)) memo.set(sel, makeEl(sel)); return memo.get(sel); },
    createElement: (tag) => makeEl(tag),
  };
  const timers = [];
  const sandbox = {
    document: doc,
    console,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout() {},
    localStorage: storage || fakeStorage(),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(scriptSrc, sandbox, { filename: 'ui-demo.html' });
  const flush = () => { while (timers.length) timers.shift()(); };
  return {
    sandbox, flush,
    canvas: memo.get('#canvas'),
    fb: memo.get('#feedback'),
    modeBadge: memo.get('#modeBadge'),
    dirtyBadge: memo.get('#dirtyBadge'),
    scenario,
    editBox: memo.get('#editMode'),
    failSave: memo.get('#failSave'),
    saveBtn: memo.get('#save'),
    resetBtn: memo.get('#reset'),
    els: () => memo.get('#canvas').children,
    elById: (id) => memo.get('#canvas').children.find((c) => c.dataset.id === id),
    setEdit(on) { const e = memo.get('#editMode'); e.checked = on; e.onchange(); },
    setScenario(v) {
      const sc = memo.get('#scenario');
      sc.value = v;
      sc.selectedIndex = sc.options.findIndex((o) => o.value === v);
      sc.onchange();
    },
    fire(type, opts) {
      memo.get('#canvas').listeners[type]({ preventDefault() {}, pointerId: 1, ...opts });
    },
  };
}

t('B1 浏览模式只读：默认浏览徽标无 editing 态，元素不响应拖拽；开编辑 + 正常场景才可拖', () => {
  const h = makeSandbox();
  assert.equal(h.modeBadge.textContent, '浏览模式', '默认浏览模式');
  assert.equal(h.canvas.className, '', '画布无 editing 态');
  assert.equal(h.dirtyBadge.hidden, true, '无未保存标记');
  const el = h.elById('cardB');
  h.fire('pointerdown', { target: el, clientX: 100, clientY: 100 });
  h.fire('pointermove', { clientX: 300, clientY: 200 });
  h.fire('pointerup', {});
  assert.equal(el.style.left, '290px', '浏览模式拖拽被忽略（初始 x=290 不变）');
  assert.equal(el.style.top, '80px', '浏览模式拖拽被忽略（初始 y=80 不变）');
  assert.equal(h.dirtyBadge.hidden, true, '浏览模式不产生未保存标记');
  assert.equal(h.saveBtn.disabled, true, '保存禁用');

  h.setEdit(true);
  assert.match(h.modeBadge.textContent, /编辑模式/, '编辑徽标');
  assert.equal(h.canvas.className, 'editing', '画布进入 editing 态');
  h.fire('pointerdown', { target: el, clientX: 100, clientY: 100 });
  assert.ok(el.classList.contains('drag'), '拖拽中高亮（drag 类）');
  h.fire('pointerup', {});
  assert.ok(!el.classList.contains('drag'), '松手去除高亮');
});

t('B2 拖拽移动与钳制：pointermove 跟随指针，越界被钳制在画布内；松手记未保存调整', () => {
  const h = makeSandbox();
  h.setEdit(true);
  const el = h.elById('top'); // 初始 x=20,y=16,w=520,h=48；画布 800x360
  h.fire('pointerdown', { target: el, clientX: 100, clientY: 40 });
  h.fire('pointermove', { clientX: 300, clientY: 90 });
  assert.equal(el.style.left, '220px', '元素跟随指针（dx=80）');
  assert.equal(el.style.top, '66px', '元素跟随指针（dy=24）');
  h.fire('pointermove', { clientX: 99999, clientY: -999 });
  assert.equal(el.style.left, '278px', '右边界钳制（800-520-2）');
  assert.equal(el.style.top, '2px', '上边界钳制（≥2）');
  h.fire('pointermove', { clientX: -50, clientY: -50 });
  assert.equal(el.style.left, '2px', '左边界钳制（≥2）');
  h.fire('pointerup', {});
  assert.match(h.fb.textContent, /已移动/, '松手反馈拖拽结果');
  assert.match(h.fb.textContent, /保存布局/, '提示去保存');
  assert.equal(h.dirtyBadge.hidden, false, '显示「有未保存调整」');
  assert.equal(h.saveBtn.disabled, false, '保存可用');

  // pointercancel 同口径收尾
  h.fire('pointerdown', { target: el, clientX: 100, clientY: 40 });
  h.fire('pointercancel', {});
  assert.ok(!el.classList.contains('drag'), '取消后结束拖拽');
});

t('B3 保存成功：位置与时间写入 localStorage，dirty 清除并提示成功', () => {
  const h = makeSandbox();
  h.setEdit(true);
  const el = h.elById('cardB');
  h.fire('pointerdown', { target: el, clientX: 300, clientY: 90 });
  h.fire('pointermove', { clientX: 400, clientY: 120 });
  h.fire('pointerup', {});
  h.saveBtn.onclick();
  h.flush();
  const raw = h.sandbox.localStorage._m.get(KEY);
  assert.ok(raw, 'localStorage 已写入');
  const data = JSON.parse(raw);
  assert.equal(data.pos.cardB.x, 390, '新位置 x 已保存（290 + dx→390）');
  assert.equal(data.pos.cardB.y, 110, '新位置 y 已保存（80 + dy→110）');
  assert.ok(data.savedAt && !Number.isNaN(Date.parse(data.savedAt)), '记录保存时间');
  assert.equal(h.dirtyBadge.hidden, true, '保存后未保存标记清除');
  assert.match(h.fb.textContent, /已保存/, '反馈保存成功');
  assert.ok(!h.fb.className.includes('error'), '成功态非错误样式');
  assert.equal(h.saveBtn.disabled, true, '无改动时保存禁用');
});

t('B4 保存失败不谎报：模拟失败与真实存储异常都报错、不写存储、可重试', () => {
  // 模拟失败开关
  const h = makeSandbox();
  h.setEdit(true);
  h.fire('pointerdown', { target: h.elById('cardA'), clientX: 100, clientY: 100 });
  h.fire('pointermove', { clientX: 120, clientY: 120 });
  h.fire('pointerup', {});
  h.failSave.checked = true;
  h.saveBtn.onclick();
  h.flush();
  assert.match(h.fb.textContent, /保存失败/, '失败提示');
  assert.match(h.fb.className, /error/, '错误样式');
  assert.equal(h.sandbox.localStorage._m.has(KEY), false, '失败不写存储');
  assert.equal(h.saveBtn.disabled, false, '保存按钮恢复可重试');
  assert.equal(h.dirtyBadge.hidden, false, '改动仍在，未保存标记保持');
  // 重试路径：关掉模拟失败后保存成功
  h.failSave.checked = false;
  h.saveBtn.onclick();
  h.flush();
  assert.match(h.fb.textContent, /已保存/, '重试保存成功');
  // 真实存储异常（QuotaExceeded）：同口径报错，不显示成功
  const h2 = makeSandbox({ storage: fakeStorage() });
  h2.sandbox.localStorage.failSet = true;
  h2.setEdit(true);
  h2.fire('pointerdown', { target: h2.elById('note'), clientX: 300, clientY: 220 });
  h2.fire('pointermove', { clientX: 320, clientY: 240 });
  h2.fire('pointerup', {});
  h2.saveBtn.onclick();
  h2.flush();
  assert.match(h2.fb.textContent, /保存失败/, '真实异常如实报错');
  assert.match(h2.fb.className, /error/, '错误样式');
  assert.ok(!h2.fb.textContent.includes('已保存'), '不谎报成功');
  assert.equal(h2.saveBtn.disabled, false, '可重试');
});

t('B5 刷新恢复：启动从 localStorage 恢复已保存位置并提示；数据损坏按初始布局演示不崩', () => {
  const storage = fakeStorage();
  storage.setItem(KEY, JSON.stringify({ pos: { cardA: { x: 333, y: 44 } }, savedAt: '2026-09-30T12:00:00.000Z' }));
  const h = makeSandbox({ storage });
  const el = h.elById('cardA');
  assert.equal(el.style.left, '333px', '启动恢复已保存 x');
  assert.equal(el.style.top, '44px', '启动恢复已保存 y');
  assert.match(h.fb.textContent, /已恢复上次保存的布局/, '提示恢复来源');
  assert.match(h.fb.textContent, /2026-09-30/, '提示保存时间');
  // 损坏数据：忽略并按初始布局
  const bad = fakeStorage();
  bad.setItem(KEY, '{not-json');
  const h2 = makeSandbox({ storage: bad });
  assert.equal(h2.elById('cardA').style.left, '20px', '损坏数据按初始布局（cardA x=20）');
  assert.ok(h2.els().length === 5, '画布仍正常渲染五个元素');
});

t('B6 恢复初始布局：清空存储、还原初始位置、清除未保存标记', () => {
  const storage = fakeStorage();
  storage.setItem(KEY, JSON.stringify({ pos: { cardA: { x: 333, y: 44 } }, savedAt: '2026-09-30T12:00:00.000Z' }));
  const h = makeSandbox({ storage });
  h.setEdit(true);
  assert.equal(h.resetBtn.disabled, false, '正常场景恢复可用');
  h.resetBtn.onclick();
  assert.equal(h.sandbox.localStorage._m.has(KEY), false, '已保存数据清除');
  assert.equal(h.elById('cardA').style.left, '20px', '还原初始 x');
  assert.equal(h.elById('cardA').style.top, '80px', '还原初始 y');
  assert.equal(h.dirtyBadge.hidden, true, '未保存标记清除');
  assert.match(h.fb.textContent, /已恢复初始布局/, '反馈还原');
});

t('B7 场景状态切换：空态禁保存/拖拽；加载可完成；失败可重试；场景往返未保存标记不丢失', () => {
  const h = makeSandbox();
  h.setEdit(true);
  // 空态
  h.setScenario('empty');
  assert.equal(h.els().length, 0, '空态画布无元素');
  assert.match(h.canvas.innerHTML, /空态/, '空态提示');
  assert.equal(h.saveBtn.disabled, true, '空态保存禁用');
  assert.equal(h.canvas.className, '', '空态无 editing 态（不可拖拽）');
  // 加载 → 模拟完成
  h.setScenario('loading');
  assert.match(h.canvas.innerHTML, /布局加载中/, '加载提示');
  h.sandbox.document.querySelector('#loaded').onclick();
  assert.equal(h.scenario.value, 'normal', '模拟加载完成回到正常');
  assert.match(h.fb.textContent, /布局加载完成/, '反馈完成');
  assert.equal(h.els().length, 5, '正常场景元素恢复');
  // 失败 → 重试
  h.setScenario('error');
  assert.match(h.canvas.innerHTML, /布局加载失败/, '失败提示');
  h.sandbox.document.querySelector('#retry').onclick();
  h.flush();
  assert.equal(h.scenario.value, 'normal', '重试后回到正常');
  assert.match(h.fb.textContent, /重试成功/, '反馈重试成功');
  // 拖出未保存调整后场景往返：标记不丢失（不误清 dirty）
  h.fire('pointerdown', { target: h.elById('actions'), clientX: 100, clientY: 220 });
  h.fire('pointermove', { clientX: 140, clientY: 250 });
  h.fire('pointerup', {});
  assert.equal(h.dirtyBadge.hidden, false, '拖拽后显示未保存标记');
  h.setScenario('empty');
  h.setScenario('normal');
  assert.equal(h.dirtyBadge.hidden, false, '场景往返后「有未保存调整」仍提示（不误清）');
  assert.equal(h.saveBtn.disabled, false, '回到正常场景保存可用');
  h.saveBtn.onclick();
  h.flush();
  assert.match(h.fb.textContent, /已保存/, '往返后仍可保存');
});

t('B8 存储不可用降级：启动与恢复初始布局不因 localStorage 异常中断', () => {
  const h = makeSandbox({ storage: fakeStorage({ failAll: true }) });
  assert.equal(h.els().length, 5, '启动按初始布局渲染');
  assert.equal(h.elById('top').style.left, '20px', '初始位置不受影响');
  h.setEdit(true);
  h.resetBtn.onclick();
  assert.equal(h.elById('cardA').style.top, '80px', '存储异常时还原内存初始布局');
  assert.match(h.fb.textContent, /已恢复初始布局/, '反馈还原');
});

/* ---------- 运行 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log(`✓ ${name}`); }
  catch (e) { failed++; console.error(`✗ ${name}\n    ${String(e && e.message).split('\n')[0]}`); }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
