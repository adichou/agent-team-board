#!/usr/bin/env node
// BUG-20261014-001：项目面板 Windows 绝对路径被「以 / 开头」前端校验误拦（请求未到服务端）。
// V1：isLikelyAbsolutePath 三形态判定纯函数用例（POSIX / 盘符 C:\|C:/ / UNC \\server）；
// W1：submitProjForm 接线（不再 startsWith('/')，文案去除「以 / 开头」限定）；
// I1：i18n 静态键同步（新键进 EN 词典、旧键移除，BUG-20260912-001 双语铁律）。
// 用法：node scripts/tests/win-path-form-bug-20261014-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppActions } from '../web/actions/app.mjs';
import { isLikelyAbsolutePath } from '../web/actions/project.mjs';
import '../web/i18n.js';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const webRoot = path.join(pluginRoot, 'scripts', 'web');
const appMjs = fs.readFileSync(path.join(webRoot, 'actions', 'app.mjs'), 'utf8');
const projectMjs = fs.readFileSync(path.join(webRoot, 'actions', 'project.mjs'), 'utf8');
const I = globalThis.ATBI18N;

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

t('V1 绝对路径三形态判定：POSIX / 盘符（正反斜杠）/ UNC 放行', () => {
  const accepted = [
    '/Users/me/proj', '/tmp',
    'C:\\Users\\me\\proj', 'C:/Users/me/proj', 'D:\\MINI-CRM', 'D:/',
    '\\\\server\\share\\proj',
  ];
  for (const p of accepted) assert.equal(isLikelyAbsolutePath(p), true, `应放行：${p}`);
});

t('V1 相对路径与畸形输入仍拦截（空 / 相对 / 盘符缺分隔符 / 非字符串）', () => {
  const rejected = ['', 'relative/path', './x', '..', 'C:relative', 'D:', null, undefined, 42];
  for (const p of rejected) assert.equal(isLikelyAbsolutePath(p), false, `应拦截：${String(p)}`);
});

t('W1 submitProjForm 接线：isLikelyAbsolutePath 判定，文案不再限定「以 / 开头」', () => {
  assert.match(projectMjs, /export function isLikelyAbsolutePath/, 'project action 层应导出纯函数');
  assert.match(appMjs, /isLikelyAbsolutePath\(/, 'submitProjForm 应改用 action 层纯函数');
  assert.doesNotMatch(appMjs, /startsWith\('\/'\)/, '不应再以 POSIX startsWith 硬判定');
  assert.match(appMjs, /路径必须是绝对路径/, '就地提示文案');
  assert.doesNotMatch(appMjs, /以 \/ 开头/, '文案不应再限定 POSIX 前缀');
});

t('I1 i18n 静态键同步：新键进 EN 词典、旧键移除（BUG-20260912-001）', () => {
  assert.ok(I, 'i18n 应在 globalThis.ATBI18N 暴露');
  assert.equal(I._dict.EN['路径必须是绝对路径'], 'The path must be an absolute path');
  assert.ok(!('路径必须是绝对路径（以 / 开头）' in I._dict.EN), '旧键应移除');
});

// ---------- V2：createAppActions 行为矩阵（进程内直驱；project action 以桩注入，
// 其真实行为由 BUG-20261014-002 的 P2 用例与既有套件守护；Mock 口径见 AGENTS TDD 规则） ----------

function formFixture({ mode = 'init', busy = false } = {}) {
  const calls = { notice: [], toasts: [], targets: [], focus: 0, busy: 0, closed: 0, windows: [] };
  const projPanel = { busy, mode, preview: null, pendingRemove: null, scan: null, batchCandidates: null };
  const project = {
    isLikelyAbsolutePath, // 真实纯函数：门判定不走桩
    previewInit: async (_c, raw) => { calls.windows.push(['previewInit', raw]); return project.preview; },
    importProject: async (_c, raw) => { calls.windows.push(['importProject', raw]); return project.import; },
    initProject: async (_c, raw) => { calls.windows.push(['initProject', raw]); return project.init; },
    gitWorkflowReview: async () => { calls.windows.push(['gitWorkflowReview']); return project.review; },
  };
  const realWindow = globalThis.window;
  globalThis.window = { ATBActions: { project } };
  const components = {
    projPanel,
    projNotice: (text, isErr) => calls.notice.push({ text, isErr: !!isErr }),
    toast: (text) => calls.toasts.push(text),
    showProjTarget: (text) => calls.targets.push(text),
    focusProjPath: () => { calls.focus += 1; },
    setProjBusy: () => { calls.busy += 1; },
    projSetBusy: () => {},
    closeProjPanel: () => { calls.closed += 1; },
    shortProject: (p) => String(p).split(/[\\/]/).filter(Boolean).pop(),
    projectComponents: () => ({ state: { project: null } }),
  };
  const action = createAppActions(components);
  const restore = () => { globalThis.window = realWindow; };
  return { action, calls, projPanel, project, restore };
}

t('V2 submitProjForm：busy 早退 / 空路径 / 相对路径拦截（不发任何请求）', async () => {
  const f = formFixture({ busy: true });
  await f.action.submitProjForm('/x');
  assert.deepEqual(f.calls, { notice: [], toasts: [], targets: [], focus: 0, busy: 0, closed: 0, windows: [] }, 'busy 态应直接早退');
  f.restore();

  const f2 = formFixture();
  await f2.action.submitProjForm('');
  assert.equal(f2.calls.notice[0] && f2.calls.notice[0].text, '请输入项目根目录的绝对路径');
  assert.equal(f2.calls.focus, 1, '空路径应回焦输入框');
  await f2.action.submitProjForm('relative/path');
  assert.equal(f2.calls.notice[1] && f2.calls.notice[1].text, '路径必须是绝对路径');
  assert.equal(f2.calls.windows.length, 0, '拦截不得发出任何请求');
  f2.restore();
});

t('V2 Windows 盘符路径过门：进入预检失败反馈（真实接线 BUG-20261014-001 主场景）', async () => {
  const f = formFixture();
  f.project.preview = { ok: false, error: '项目目录不存在：D:\\MINI-CRM' };
  await f.action.submitProjForm('D:\\MINI-CRM');
  assert.deepEqual(f.calls.windows[0], ['previewInit', 'D:\\MINI-CRM'], '盘符路径应通过前置门直达预检');
  assert.equal(f.calls.notice[0] && f.calls.notice[0].text, '解析失败：项目目录不存在：D:\\MINI-CRM');
  f.restore();
});

t('V2 预检两态：已初始化改引导导入；未初始化存 preview 等确认', async () => {
  const f = formFixture();
  f.project.preview = { ok: true, initialized: true, root: '/x', dataDir: '/x/agent-team-board', wouldWrite: '/x/agent-team-board' };
  await f.action.submitProjForm('/x');
  assert.equal(f.calls.notice[0] && f.calls.notice[0].text, '该目录已初始化：请改用「导入项目」。');
  assert.equal(f.projPanel.preview, null, '已初始化不得进入确认态');
  f.restore();

  const f2 = formFixture();
  f2.project.preview = { ok: true, initialized: false, root: '/x', dataDir: null, wouldWrite: '/x/agent-team-board' };
  await f2.action.submitProjForm('/x');
  assert.match(f2.calls.targets.at(-1), /将写入：\/x\/agent-team-board/);
  assert.equal(f2.projPanel.preview && f2.projPanel.preview.input, '/x', '应存 preview 等待二次确认');
  f2.restore();
});

t('V2 二次确认执行初始化：git 未就绪警示（BUG-20261014-002 接线）与就绪成功 toast', async () => {
  const f = formFixture();
  f.project.preview = { ok: true, initialized: false, root: '/x', dataDir: null, wouldWrite: '/x/agent-team-board' };
  f.project.init = { ok: true, root: '/x', dataDir: '/x/agent-team-board' };
  f.project.review = { gitReady: false, gitDetail: '项目根不是 git 仓库；请检查目录写权限与杀毒/勒索防护拦截' };
  await f.action.submitProjForm('/x'); // 预检
  await f.action.submitProjForm('/x'); // 二次确认执行
  assert.ok(f.calls.windows.some(([n]) => n === 'initProject'), '应执行初始化');
  assert.equal(f.calls.closed, 1, '初始化成功应关闭面板');
  assert.equal(f.calls.toasts[0], '⚠ Git 工作流未就绪：项目根不是 git 仓库；请检查目录写权限与杀毒/勒索防护拦截');
  f.restore();

  const f2 = formFixture();
  f2.project.preview = { ok: true, initialized: false, root: '/x', dataDir: null, wouldWrite: '/x/agent-team-board' };
  f2.project.init = { ok: true, root: '/x', dataDir: '/x/agent-team-board' };
  f2.project.review = { gitReady: true, gitDetail: null };
  await f2.action.submitProjForm('/x');
  await f2.action.submitProjForm('/x');
  assert.equal(f2.calls.toasts[0], '✓ 已初始化并切换到 x（/x/agent-team-board）');
  f2.restore();
});

t('V2 初始化失败与导入模式：失败就地反馈；导入成功/失败各自呈现', async () => {
  const f = formFixture();
  f.project.preview = { ok: true, initialized: false, root: '/x', dataDir: null, wouldWrite: '/x/agent-team-board' };
  f.project.init = { ok: false, error: 'git init失败：Permission denied' };
  await f.action.submitProjForm('/x');
  await f.action.submitProjForm('/x');
  assert.equal(f.calls.notice.at(-1) && f.calls.notice.at(-1).text, '初始化失败：git init失败：Permission denied');
  assert.equal(f.calls.closed, 0, '初始化失败不得关闭面板');
  f.restore();

  const f2 = formFixture({ mode: 'import' });
  f2.project.import = { ok: true, root: '/y', dataDir: '/y/agent-team-board', existed: false };
  await f2.action.submitProjForm('C:/y');
  assert.deepEqual(f2.calls.windows[0], ['importProject', 'C:/y'], '导入模式应走导入 action（盘符路径过门）');
  assert.equal(f2.calls.toasts[0], '✓ 已导入并切换到 y（条目与状态保持原样）');
  f2.restore();

  const f3 = formFixture({ mode: 'import' });
  f3.project.import = { ok: false, error: '未找到 agent-team-board' };
  await f3.action.submitProjForm('/y');
  assert.equal(f3.calls.notice[0] && f3.calls.notice[0].text, '导入失败：未找到 agent-team-board');
  f3.restore();
});

for (const [name, fn] of cases) {
  await fn();
  console.log(`✓ ${name}`);
}
console.log(`\n全部 ${cases.length} 项通过（BUG-20261014-001）`);
